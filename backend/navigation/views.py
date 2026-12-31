import hashlib
import logging
import requests

from django.core.cache import cache
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from navigation.serializers import RoutePreviewRequestSerializer
from navigation.services import get_route_preview, RoutingConfigurationError, RoutingProviderError
from .models import SavedRoute
from .serializers import SavedRouteSerializer

logger = logging.getLogger(__name__)
NOMINATIM_USER_AGENT = 'LockAd/1.0 (Philippine Cautious Route & Safety Map)'
NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org'


class GeocodeThrottle(UserRateThrottle):
    scope = 'nominatim_geocode'


def _parse_bounded_coord(raw_value, min_val, max_val, label):
    try:
        value = float(raw_value)
    except (TypeError, ValueError):
        return None, f'{label} must be a valid number.'
    if not (min_val <= value <= max_val):
        return None, f'{label} must be between {min_val} and {max_val}.'
    return value, None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([GeocodeThrottle])
def geocode_view(request):
    query = (request.query_params.get('q') or '').strip()
    if len(query) < 2 or len(query) > 200:
        return Response(
            {'detail': 'Query parameter q must be between 2 and 200 characters.', 'results': []},
            status=status.HTTP_400_BAD_REQUEST,
        )

    cache_key = f"geocode:ph:{hashlib.sha256(query.lower().encode('utf-8')).hexdigest()[:32]}"
    cached = cache.get(cache_key)
    if cached is not None:
        return Response(cached)

    try:
        response = requests.get(
            f'{NOMINATIM_BASE_URL}/search',
            params={
                'q': query,
                'format': 'jsonv2',
                'limit': 5,
                'countrycodes': 'ph',
                'addressdetails': 1,
            },
            headers={'User-Agent': NOMINATIM_USER_AGENT, 'Accept': 'application/json'},
            timeout=5,
        )
        response.raise_for_status()
        raw_results = response.json()
        if not isinstance(raw_results, list):
            raise ValueError('Invalid Nominatim response.')
        results = [
            {
                'display_name': item.get('display_name', ''),
                'lat': float(item['lat']),
                'lng': float(item['lon']),
                'type': item.get('type', ''),
            }
            for item in raw_results
            if isinstance(item, dict) and 'lat' in item and 'lon' in item
        ]
        payload = {'results': results, 'degraded': False}
        cache.set(cache_key, payload, timeout=3600)
        return Response(payload)
    except (requests.RequestException, ValueError, KeyError) as error:
        logger.warning('Forward geocode request failed (%s).', type(error).__name__)
        return Response(
            {
                'detail': 'Address search is temporarily unavailable. You can still place a pin on the map.',
                'results': [],
                'degraded': True,
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
@throttle_classes([GeocodeThrottle])
def reverse_geocode_view(request):
    lat, lat_err = _parse_bounded_coord(request.query_params.get('lat'), -90, 90, 'lat')
    if lat_err:
        return Response({'detail': lat_err, 'display_name': None}, status=status.HTTP_400_BAD_REQUEST)

    lng, lng_err = _parse_bounded_coord(request.query_params.get('lng'), -180, 180, 'lng')
    if lng_err:
        return Response({'detail': lng_err, 'display_name': None}, status=status.HTTP_400_BAD_REQUEST)

    cache_key = f'reverse:{lat:.5f}:{lng:.5f}'
    cached = cache.get(cache_key)
    if cached is not None:
        return Response(cached)

    try:
        response = requests.get(
            f'{NOMINATIM_BASE_URL}/reverse',
            params={
                'lat': f'{lat:.6f}',
                'lon': f'{lng:.6f}',
                'format': 'jsonv2',
                'zoom': 18,
                'addressdetails': 1,
            },
            headers={'User-Agent': NOMINATIM_USER_AGENT, 'Accept': 'application/json'},
            timeout=5,
        )
        response.raise_for_status()
        raw = response.json()
        if not isinstance(raw, dict):
            raise ValueError('Invalid Nominatim reverse response.')
        address = raw.get('address') if isinstance(raw.get('address'), dict) else {}
        short_parts = [
            address.get('road') or address.get('pedestrian') or address.get('neighbourhood'),
            address.get('suburb') or address.get('quarter') or address.get('village'),
            address.get('city') or address.get('town') or address.get('municipality'),
        ]
        short_name = ', '.join(part for part in short_parts if part)
        payload = {
            'display_name': short_name or raw.get('display_name') or None,
            'full_address': raw.get('display_name') or None,
            'lat': lat,
            'lng': lng,
            'degraded': False,
        }
        cache.set(cache_key, payload, timeout=86400)
        return Response(payload)
    except (requests.RequestException, ValueError) as error:
        logger.warning('Reverse geocode request failed (%s).', type(error).__name__)
        return Response(
            {
                'detail': 'Street lookup is temporarily unavailable.',
                'display_name': None,
                'lat': lat,
                'lng': lng,
                'degraded': True,
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def route_preview_view(request):
    serializer = RoutePreviewRequestSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    validated_data = serializer.validated_data
    origin = validated_data['origin']
    destination = validated_data['destination']
    profile = validated_data['profile']

    try:
        result = get_route_preview(origin, destination, profile)
        return Response(result, status=status.HTTP_200_OK)
    except RoutingConfigurationError as e:
        return Response(
            {'detail': str(e)},
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )
    except RoutingProviderError as e:
        return Response(
            {'detail': str(e)},
            status=status.HTTP_502_BAD_GATEWAY
        )


class SavedRouteViewSet(viewsets.ModelViewSet):
    serializer_class = SavedRouteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        """
        QuerySet Isolation:
        Moderators see all routes. Users can only view, update, or delete their own.
        """
        user = self.request.user
        if user.is_staff:
            return SavedRoute.objects.all().order_by('-created_at')
        return SavedRoute.objects.filter(user=user).order_by('-created_at')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)