import logging
import warnings

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from PIL import Image, UnidentifiedImageError
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from safety_data.ai_service import get_travel_advisory
from safety_data.models import IncidentReport, SafetySignal
from safety_data.serializers import (
    BoundingBoxQuerySerializer,
    IncidentReportSerializer,
    SafetySignalSerializer,
    TravelAdvisoryRequestSerializer,
    WeatherRequestSerializer,
)
from safety_data.tasks import MANUAL_REVIEW_MESSAGE, analyze_incident_image_task
from safety_data.weather_service import WeatherProviderError, fetch_current_weather


logger = logging.getLogger(__name__)


def filter_by_bounding_box(queryset, query_params):
    serializer = BoundingBoxQuerySerializer(data=query_params)
    serializer.is_valid(raise_exception=True)
    bounds = serializer.validated_data
    if not bounds:
        return queryset

    return queryset.filter(
        latitude__gte=bounds['min_lat'],
        latitude__lte=bounds['max_lat'],
        longitude__gte=bounds['min_lng'],
        longitude__lte=bounds['max_lng'],
    )


def enqueue_incident_image_analysis(report_id):
    try:
        analyze_incident_image_task.delay(report_id)
    except Exception as error:
        logger.warning(
            'Incident image analysis could not be queued (%s).',
            type(error).__name__,
        )
        try:
            IncidentReport.objects.filter(
                pk=report_id,
                analysis_status='PENDING',
            ).update(
                analysis_status='FAILED',
                analysis_started_at=None,
                ai_analysis=MANUAL_REVIEW_MESSAGE,
            )
        except Exception as state_error:
            logger.warning(
                'Incident analysis failure state could not be saved (%s).',
                type(state_error).__name__,
            )


class IncidentImageUploadThrottle(UserRateThrottle):
    scope = 'incident_image_upload'

    def allow_request(self, request, view):
        if request.method != 'POST' or not request.data.get('image'):
            return True
        return super().allow_request(request, view)


class GeminiAdvisoryUserThrottle(UserRateThrottle):
    scope = 'gemini_advisory_user'


class IncidentImageView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request, pk):
        try:
            report = IncidentReport.objects.get(pk=pk)
        except IncidentReport.DoesNotExist:
            raise Http404('Image not found.')

        if not report.image:
            raise Http404('Image not found.')

        stored_image = None
        try:
            stored_image = report.image.open('rb')
            with warnings.catch_warnings():
                warnings.simplefilter('error', Image.DecompressionBombWarning)
                with Image.open(stored_image) as image:
                    content_type = Image.MIME.get(image.format)
            if content_type not in {'image/jpeg', 'image/png', 'image/webp'}:
                raise ValueError('Unsupported stored image format.')
            stored_image.seek(0)
        except (
            Image.DecompressionBombError,
            Image.DecompressionBombWarning,
            OSError,
            SyntaxError,
            UnidentifiedImageError,
            ValueError,
        ):
            if stored_image is not None:
                stored_image.close()
            raise Http404('Image not found.')

        response = FileResponse(stored_image, content_type=content_type)
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        return response


class SafetySignalViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SafetySignalSerializer
    
    def get_queryset(self):
        queryset = SafetySignal.objects.all().order_by('created_at', 'pk')
        return filter_by_bounding_box(queryset, self.request.query_params)

class IncidentReportViewSet(viewsets.ModelViewSet):
    serializer_class = IncidentReportSerializer

    def get_throttles(self):
        throttles = super().get_throttles()
        if self.action == 'create':
            throttles.append(IncidentImageUploadThrottle())
        return throttles
    
    def get_permissions(self):
        """
        Require IsAdminUser for destructive actions.
        Standard users can only list, retrieve, or create.
        """
        if self.action in ['update', 'partial_update', 'destroy']:
            permission_classes = [permissions.IsAdminUser]
        else: 
            permission_classes = [permissions.IsAuthenticated]
        return [permission() for permission in permission_classes]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff:
            queryset = IncidentReport.objects.all().order_by('-reported_at')
        else:
            queryset = IncidentReport.objects.filter(
                Q(user=user) | Q(status='APPROVED')
            ).order_by('-reported_at')

        return filter_by_bounding_box(queryset, self.request.query_params)

    def perform_create(self, serializer):
        # Explicitly override client payload to force safe default states
        should_analyze_image = (
            bool(serializer.validated_data.get('image'))
            and settings.GEMINI_API_ENABLED
            and settings.GEMINI_INCIDENT_IMAGE_ANALYSIS_ENABLED
        )
        report = serializer.save(
            user=self.request.user,
            status='PENDING',
            analysis_status='PENDING' if should_analyze_image else 'NOT_REQUESTED',
        )
        if should_analyze_image and report.image:
            transaction.on_commit(
                lambda report_id=report.pk: enqueue_incident_image_analysis(report_id)
            )
            report.refresh_from_db(fields=['analysis_status', 'ai_analysis'])

@api_view(['GET'])
@permission_classes([AllowAny])
def get_weather(request):
    serializer = WeatherRequestSerializer(data=request.query_params)
    serializer.is_valid(raise_exception=True)
    latitude = serializer.validated_data['lat']
    longitude = serializer.validated_data['lng']

    try:
        weather_payload = fetch_current_weather(latitude, longitude)
    except WeatherProviderError as error:
        return Response(
            {'error': str(error)},
            status=status.HTTP_502_BAD_GATEWAY,
        )

    return Response(weather_payload)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([GeminiAdvisoryUserThrottle])
def generate_advisory(request):
    serializer = TravelAdvisoryRequestSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data

    advisory = get_travel_advisory(
        data['distance'],
        data['duration'],
        data['weather_code'],
        data['temperature'],
    )

    return Response({'advisory': advisory})
