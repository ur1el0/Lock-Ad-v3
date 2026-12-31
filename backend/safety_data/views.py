from decimal import Decimal, InvalidOperation
import logging
import requests

from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from PIL import Image, UnidentifiedImageError
from rest_framework import permissions, viewsets
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework.views import APIView

from safety_data.ai_service import get_travel_advisory
from safety_data.models import IncidentReport, SafetySignal
from safety_data.serializers import (
    IncidentReportSerializer,
    SafetySignalSerializer,
    TravelAdvisoryRequestSerializer,
    WeatherRequestSerializer,
)
from safety_data.tasks import analyze_incident_image_task


logger = logging.getLogger(__name__)
MANUAL_REVIEW_MESSAGE = (
    'Automated vision analysis unavailable. Manual review required.'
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


class GeminiAdvisoryAnonThrottle(AnonRateThrottle):
    scope = 'gemini_advisory_anon'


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
            with Image.open(stored_image) as image:
                content_type = Image.MIME.get(image.format)
            if content_type not in {'image/jpeg', 'image/png', 'image/webp'}:
                raise ValueError('Unsupported stored image format.')
            stored_image.seek(0)
        except (
            Image.DecompressionBombError,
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


class MarkerPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 500


def _apply_bbox_filter(queryset, query_params):
    bbox_keys = ('min_lat', 'max_lat', 'min_lng', 'max_lng')
    raw = {key: query_params.get(key) for key in bbox_keys}
    provided = [key for key, value in raw.items() if value not in (None, '')]
    if not provided:
        return queryset
    if len(provided) != 4:
        raise ValidationError({
            'bbox': 'Provide all four bounding-box parameters: min_lat, max_lat, min_lng, and max_lng.'
        })

    parsed = {}
    for key in bbox_keys:
        try:
            value = Decimal(raw[key])
        except (InvalidOperation, TypeError, ValueError):
            raise ValidationError({key: f'{key} must be a valid decimal coordinate.'})
        if not value.is_finite():
            raise ValidationError({key: f'{key} must be a finite coordinate.'})
        parsed[key] = value

    if not (-90 <= parsed['min_lat'] <= 90 and -90 <= parsed['max_lat'] <= 90):
        raise ValidationError({'bbox': 'Latitude values must be between -90 and 90.'})
    if not (-180 <= parsed['min_lng'] <= 180 and -180 <= parsed['max_lng'] <= 180):
        raise ValidationError({'bbox': 'Longitude values must be between -180 and 180.'})
    if parsed['min_lat'] > parsed['max_lat']:
        raise ValidationError({'bbox': 'min_lat cannot be greater than max_lat.'})
    if parsed['min_lng'] > parsed['max_lng']:
        raise ValidationError({'bbox': 'min_lng cannot be greater than max_lng.'})

    return queryset.filter(
        latitude__gte=parsed['min_lat'],
        latitude__lte=parsed['max_lat'],
        longitude__gte=parsed['min_lng'],
        longitude__lte=parsed['max_lng'],
    )


class SafetySignalViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SafetySignalSerializer
    pagination_class = MarkerPagination

    def get_queryset(self):
        return _apply_bbox_filter(SafetySignal.objects.all().order_by('id'), self.request.query_params)


class IncidentReportViewSet(viewsets.ModelViewSet):
    serializer_class = IncidentReportSerializer
    pagination_class = MarkerPagination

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

        return _apply_bbox_filter(queryset, self.request.query_params)

    def perform_create(self, serializer):
        # Explicitly override client payload to force safe default states
        report = serializer.save(
            user=self.request.user,
            status='PENDING',
            analysis_status=(
                'PENDING' if serializer.validated_data.get('image') else 'NOT_REQUESTED'
            ),
        )
        if report.image:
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

    # Call the Open-Meteo API
    url = 'https://api.open-meteo.com/v1/forecast'

    try: 
        response = requests.get(
            url,
            params={
                'latitude': latitude,
                'longitude': longitude,
                'current_weather': 'true',
            },
            timeout=5,
        )
        response.raise_for_status()
        data = response.json()
        return Response(data.get('current_weather', {}))
    except requests.RequestException:
        return Response({'error': 'Failed to fetch weather data' }, status=500)

@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([GeminiAdvisoryAnonThrottle, GeminiAdvisoryUserThrottle])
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
