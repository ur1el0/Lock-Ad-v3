from unittest.mock import patch
from django.urls import reverse
from django.contrib.auth.models import User
from rest_framework import status
from rest_framework.test import APITestCase
from navigation.services import RoutingConfigurationError, RoutingProviderError
from .models import SavedRoute


class RoutePreviewTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='testuser', password='password123')
        self.url = reverse('route-preview')
        self.valid_payload = {
            "origin": {"lat": 13.9414, "lng": 121.6236},
            "destination": {"lat": 13.9442, "lng": 121.6179},
            "profile": "foot-walking",
        }
    
    def test_unauthenticated_request_blocked(self):
        """Guests should not be allowed to fetch route previews."""
        response = self.client.post(self.url, self.valid_payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    @patch('navigation.views.get_route_preview')
    def test_successful_route_preview(self, mock_get_route):
        """Valid authenticated requests should yield a normalized route response."""
        self.client.force_login(self.user)
        mock_get_route.return_value = {
            "distance_meters": 1200,
            "duration_seconds": 900,
            "geometry": {"type": "LineString", "coordinates": []},
            "provider": "openrouteservice",
            "profile": "foot-walking",
        }

        response = self.client.post(self.url, self.valid_payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['distance_meters'], 1200)
        self.assertEqual(response.data['provider'], 'openrouteservice')

    def test_identical_coordinates_fails(self):
        """Providing identical origin and destination coordinates should fail validation."""
        self.client.force_login(self.user)
        payload = {
            "origin": {"lat": 13.9414, "lng": 121.6236},
            "destination": {"lat": 13.9414, "lng": 121.6236},
            "profile": "foot-walking"
        }
        response = self.client.post(self.url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @patch('navigation.views.get_route_preview')
    def test_missing_api_key_returns_503(self, mock_get_route):
        """If the service layer has no api key configured, view should return 503"""
        self.client.force_login(self.user)
        mock_get_route.side_effect = RoutingConfigurationError("OpenRouteService API key is  not configured")
        response = self.client.post(self.url, self.valid_payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    @patch('navigation.views.get_route_preview')
    def test_provider_error_returns_502(self, mock_get_route):
        """If the provider API fails, view should return a 502 Bad Gateway."""
        self.client.force_login(self.user)
        mock_get_route.side_effect = RoutingProviderError("Routing provider error: connection failed")
        response = self.client.post(self.url, self.valid_payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
        
class SavedRouteSecurityTests(APITestCase):
    def setUp(self):
        # 1. Create standard users and a moderator
        self.user_a = User.objects.create_user(username='usera', password='password123')
        self.user_b = User.objects.create_user(username='userb', password='password123')
        self.admin = User.objects.create_superuser(username='admin', password='password123')
        
        # 2. Create a route owned exclusively by User A
        self.route_a = SavedRoute.objects.create(
            user=self.user_a,
            name="Work Commute",
            origin_lat=14.5995, origin_lng=120.9842,
            dest_lat=14.6091, dest_lng=121.0223
        )
        
        # Assuming your router registers this under 'saved-routes'
        self.url = '/api/navigation/saved-routes/'
    
    def test_queryset_isolation_prevents_data_leakage(self):
        """Test ADR-002: Users should only see their own routes."""
        self.client.force_authenticate(user=self.user_b)
        response = self.client.get(self.url)
        
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # We check both standard response and paginated response formats
        data = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
        
        # User B has no routes, so the list should be strictly empty (0)
        self.assertEqual(len(data), 0) 
        
        self.client.force_authenticate(user=self.user_a)
        response_a = self.client.get(self.url)
        data_a = response_a.data.get('results', response_a.data) if isinstance(response_a.data, dict) else response_a.data
        
        # User A should successfully see their 1 route
        self.assertEqual(len(data_a), 1)

    def test_owner_and_admin_can_delete_route_but_other_users_cannot(self):
        """Owners manage their own saved routes; other users are isolated."""
        detail_url = f"{self.url}{self.route_a.id}/"

        # User B cannot delete User A's route (hidden by queryset isolation)
        self.client.force_authenticate(user=self.user_b)
        other_response = self.client.delete(detail_url)
        self.assertEqual(other_response.status_code, status.HTTP_404_NOT_FOUND)

        # User A can delete their OWN route
        self.client.force_authenticate(user=self.user_a)
        owner_response = self.client.delete(detail_url)
        self.assertEqual(owner_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(SavedRoute.objects.filter(pk=self.route_a.id).exists())

        # Admin can also delete another user's route
        route_admin_test = SavedRoute.objects.create(
            user=self.user_a,
            name="Market Run",
            origin_lat=13.9414, origin_lng=121.6236,
            dest_lat=13.9442, dest_lng=121.6179,
        )
        self.client.force_authenticate(user=self.admin)
        admin_response = self.client.delete(f"{self.url}{route_admin_test.id}/")
        self.assertEqual(admin_response.status_code, status.HTTP_204_NO_CONTENT)


class AvoidanceAndGeocodeTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='geo_user', password='password123')
        self.client.force_authenticate(user=self.user)

    def test_avoidance_buffer_matches_scoring_penalty_zone(self):
        from navigation.scoring import INCIDENT_ROUTE_DISTANCE_METERS
        from navigation.services import INCIDENT_AVOIDANCE_BUFFER_DEGREES

        approx_buffer_meters = INCIDENT_AVOIDANCE_BUFFER_DEGREES * 111_320
        self.assertGreaterEqual(approx_buffer_meters, INCIDENT_ROUTE_DISTANCE_METERS)

    def test_geocode_validates_query_length(self):
        response = self.client.get(reverse('navigation-geocode'), {'q': 'a'})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reverse_geocode_validates_coordinates(self):
        bad_lat = self.client.get(reverse('navigation-reverse-geocode'), {'lat': 'abc', 'lng': '121.62'})
        self.assertEqual(bad_lat.status_code, status.HTTP_400_BAD_REQUEST)

        out_of_range = self.client.get(reverse('navigation-reverse-geocode'), {'lat': '95', 'lng': '121.62'})
        self.assertEqual(out_of_range.status_code, status.HTTP_400_BAD_REQUEST)

    @patch('navigation.views.requests.get')
    def test_geocode_returns_ph_biased_results_and_caches(self, mock_get):
        from django.core.cache import cache
        cache.clear()
        mock_get.return_value.json.return_value = [
            {
                'display_name': 'Quezon Avenue, Lucena City, Philippines',
                'lat': '13.9414',
                'lon': '121.6236',
                'type': 'primary',
            }
        ]
        mock_get.return_value.raise_for_status.return_value = None

        url = reverse('navigation-geocode')
        resp1 = self.client.get(url, {'q': 'Lucena Quezon Ave'})
        resp2 = self.client.get(url, {'q': 'Lucena Quezon Ave'})

        self.assertEqual(resp1.status_code, status.HTTP_200_OK)
        self.assertEqual(resp2.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp1.data['results']), 1)
        self.assertEqual(mock_get.call_count, 1)
        self.assertEqual(mock_get.call_args.kwargs['params']['countrycodes'], 'ph')

    @patch('navigation.views.requests.get')
    def test_reverse_geocode_returns_short_street_and_handles_offline(self, mock_get):
        from django.core.cache import cache
        import requests
        cache.clear()

        mock_get.return_value.json.return_value = {
            'display_name': 'Quezon Avenue, Barangay 1, Lucena City, Quezon, Philippines',
            'address': {
                'road': 'Quezon Avenue',
                'suburb': 'Barangay 1',
                'city': 'Lucena City',
            },
        }
        mock_get.return_value.raise_for_status.return_value = None

        url = reverse('navigation-reverse-geocode')
        resp = self.client.get(url, {'lat': '13.9414', 'lng': '121.6236'})
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['display_name'], 'Quezon Avenue, Barangay 1, Lucena City')

        mock_get.side_effect = requests.ConnectionError('offline')
        offline = self.client.get(url, {'lat': '14.5995', 'lng': '120.9842'})
        self.assertEqual(offline.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertTrue(offline.data['degraded'])