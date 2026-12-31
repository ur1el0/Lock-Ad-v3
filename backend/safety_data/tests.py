from io import BytesIO
from tempfile import TemporaryDirectory
from unittest.mock import patch

from PIL import Image
from rest_framework import status
from django.test import TestCase, override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from decimal import Decimal
from django.contrib.auth.models import User
from django.utils import timezone
from safety_data.models import IncidentReport, SafetySignal
from rest_framework.test import APIClient
from django.urls import reverse

# Create your tests here.

class SafetyModelTests(TestCase):
    def setUp(self):
        # Create a user to associate with tests
        self.user = User.objects.create_user(
            username='testuser',
            password='password123'
        )

    def test_incident_report_creation(self):
        report = IncidentReport.objects.create(
            user=self.user,
            latitude=Decimal('13.938100000'),
            longitude=Decimal('121.611700000'),
        )
        self.assertEqual(report.user, self.user)
        self.assertEqual(report.status, 'PENDING')
        self.assertEqual(report.confidence_score, 1)
        self.assertLessEqual(report.reported_at, timezone.now())
        self.assertLessEqual(report.occurred_at, timezone.now())
    
    def test_safety_incident_report(self):
        report = IncidentReport.objects.create(
            user=None,
            latitude=Decimal('13.938100000'),
            longitude=Decimal('121.611700000'),
        )
        self.assertEqual(report.user, None)
        
    def test_safety_signal_creation(self):
        signal = SafetySignal.objects.create(
            source='OSM',
            signal_type='LIGHT',
            latitude=Decimal('13.938100000'),
            longitude=Decimal('121.611700000'),
            tags={
                "lit": "yes",
                "height": "8m"
            }
        )
        self.assertEqual(signal.source, 'OSM')
        self.assertEqual(signal.signal_type, 'LIGHT')
        self.assertEqual(signal.latitude, Decimal('13.938100000'))
        self.assertEqual(signal.longitude, Decimal('121.611700000'))
        self.assertEqual(signal.tags, {"lit": "yes", "height": "8m"})

class SafetyAPITestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username='tester', password='password123')
        
        # A signal in Manila
        self.signal = SafetySignal.objects.create(
            signal_type='LIGHT',
            source='OSM',
            name='Test Light',
            latitude='14.5995',
            longitude='120.9842'
        )

    def test_unauthenticated_cannot_create_incident(self):
        url = reverse('incident-list')
        data = {'incident_type': 'HAZARD', 'latitude': '14.6', 'longitude': '121.0'}
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_authenticated_can_create_incident(self):
        self.client.force_authenticate(user=self.user)
        url = reverse('incident-list')
        data = {'incident_type': 'HAZARD', 'latitude': '14.6', 'longitude': '121.0'}
        response = self.client.post(url, data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(IncidentReport.objects.first().user, self.user)
        self.assertEqual(IncidentReport.objects.first().analysis_status, 'NOT_REQUESTED')

    def test_custom_throttle_scopes_have_configured_rates(self):
        from django.conf import settings

        rates = settings.REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']
        self.assertEqual(rates['incident_image_upload'], '10/day')
        self.assertEqual(rates['gemini_advisory_anon'], '20/hour')
        self.assertEqual(rates['gemini_advisory_user'], '100/day')

    def test_uncomputed_incident_confidence_is_not_exposed_by_the_api(self):
        report = IncidentReport.objects.create(
            user=self.user,
            incident_type='HAZARD',
            latitude='14.6',
            longitude='121.0',
        )
        self.client.force_authenticate(user=self.user)

        response = self.client.get(reverse('incident-detail', args=[report.pk]))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn('confidence_score', response.data)

    @patch('safety_data.views.get_travel_advisory', return_value='Take care in wet weather.')
    def test_advisory_is_available_to_anonymous_and_authenticated_callers(self, _advisory):
        url = reverse('generate_advisory')
        payload = {
            'distance': 1200,
            'duration': 900,
            'weather_code': 61,
            'temperature': 29,
        }

        anonymous_response = self.client.post(url, payload, format='json')
        self.assertEqual(anonymous_response.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.user)
        user_response = self.client.post(url, payload, format='json')
        self.assertEqual(user_response.status_code, status.HTTP_200_OK)

    def test_photo_report_is_queued_after_commit(self):
        image_bytes = BytesIO()
        Image.new('RGB', (2, 2), color='red').save(image_bytes, format='PNG')
        upload = SimpleUploadedFile(
            'evidence.png',
            image_bytes.getvalue(),
            content_type='image/png',
        )
        self.client.force_authenticate(user=self.user)
        payload = {
            'incident_type': 'HAZARD',
            'description': 'A damaged sidewalk',
            'latitude': '14.6',
            'longitude': '121.0',
            'image': upload,
        }

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                with patch('safety_data.views.analyze_incident_image_task.delay') as enqueue:
                    with self.captureOnCommitCallbacks(execute=True):
                        response = self.client.post(
                            reverse('incident-list'),
                            payload,
                            format='multipart',
                        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        report = IncidentReport.objects.get()
        self.assertEqual(report.analysis_status, 'PENDING')
        enqueue.assert_called_once_with(report.pk)
        self.assertNotIn('analysis_status', response.data)

    def test_photo_report_is_kept_for_manual_review_if_queue_is_unavailable(self):
        image_bytes = BytesIO()
        Image.new('RGB', (2, 2), color='red').save(image_bytes, format='PNG')
        upload = SimpleUploadedFile(
            'evidence.png',
            image_bytes.getvalue(),
            content_type='image/png',
        )
        self.client.force_authenticate(user=self.user)
        payload = {
            'incident_type': 'HAZARD',
            'latitude': '14.6',
            'longitude': '121.0',
            'image': upload,
        }

        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                with patch(
                    'safety_data.views.analyze_incident_image_task.delay',
                    side_effect=ConnectionError('Redis unavailable'),
                ):
                    with self.captureOnCommitCallbacks(execute=True):
                        response = self.client.post(
                            reverse('incident-list'),
                            payload,
                            format='multipart',
                        )

        report = IncidentReport.objects.get()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(report.analysis_status, 'FAILED')
        self.assertIn('Manual review required', report.ai_analysis)

    def test_incident_photo_is_staff_only(self):
        image_bytes = BytesIO()
        Image.new('RGB', (2, 2), color='blue').save(image_bytes, format='PNG')
        with TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                report = IncidentReport.objects.create(
                    user=self.user,
                    incident_type='HAZARD',
                    latitude='14.6',
                    longitude='121.0',
                    image=SimpleUploadedFile(
                        'evidence.png',
                        image_bytes.getvalue(),
                        content_type='image/png',
                    ),
                )
                url = reverse('incident-image', kwargs={'pk': report.pk})

                self.client.force_authenticate(user=self.user)
                self.assertEqual(
                    self.client.get(url).status_code,
                    status.HTTP_403_FORBIDDEN,
                )

                staff = User.objects.create_user(
                    username='moderator',
                    password='password123',
                    is_staff=True,
                )
                self.client.force_authenticate(user=staff)
                response = self.client.get(url)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response['Content-Type'], 'image/png')

    def test_bounding_box_filtering(self):
        self.client.force_authenticate(user=self.user)
        url = reverse('signal-list')
        # Bounding box containing the signal (14.5995, 120.9842)
        response = self.client.get(url, {
            'min_lat': '14.0', 'max_lat': '15.0',
            'min_lng': '120.0', 'max_lng': '121.0'
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        items = response.data['results'] if isinstance(response.data, dict) else response.data
        self.assertEqual(len(items), 1)

        # Bounding box NOT containing the signal
        response_empty = self.client.get(url, {
            'min_lat': '15.0', 'max_lat': '16.0',
            'min_lng': '120.0', 'max_lng': '121.0'
        })
        self.assertEqual(response_empty.status_code, status.HTTP_200_OK)
        empty_items = response_empty.data['results'] if isinstance(response_empty.data, dict) else response_empty.data
        self.assertEqual(len(empty_items), 0)

    def test_invalid_bounding_box_returns_400_instead_of_500(self):
        self.client.force_authenticate(user=self.user)
        for endpoint in ('signal-list', 'incident-list'):
            url = reverse(endpoint)
            malformed = self.client.get(url, {
                'min_lat': 'not-a-number', 'max_lat': '15.0',
                'min_lng': '120.0', 'max_lng': '121.0',
            })
            self.assertEqual(malformed.status_code, status.HTTP_400_BAD_REQUEST)

            partial = self.client.get(url, {'min_lat': '14.0'})
            self.assertEqual(partial.status_code, status.HTTP_400_BAD_REQUEST)

            inverted = self.client.get(url, {
                'min_lat': '15.0', 'max_lat': '14.0',
                'min_lng': '120.0', 'max_lng': '121.0',
            })
            self.assertEqual(inverted.status_code, status.HTTP_400_BAD_REQUEST)

            out_of_bounds = self.client.get(url, {
                'min_lat': '-95.0', 'max_lat': '15.0',
                'min_lng': '120.0', 'max_lng': '121.0',
            })
            self.assertEqual(out_of_bounds.status_code, status.HTTP_400_BAD_REQUEST)

            non_finite = self.client.get(url, {
                'min_lat': 'NaN', 'max_lat': '15.0',
                'min_lng': '120.0', 'max_lng': '121.0',
            })
            self.assertEqual(non_finite.status_code, status.HTTP_400_BAD_REQUEST)

    def test_marker_endpoint_supports_page_size_up_to_500(self):
        SafetySignal.objects.bulk_create([
            SafetySignal(
                source='OSM',
                signal_type='LIGHT',
                name=f'Lamp {idx}',
                latitude='13.9414',
                longitude='121.6236',
            )
            for idx in range(60)
        ])
        self.client.force_authenticate(user=self.user)
        url = reverse('signal-list')
        response = self.client.get(url, {
            'min_lat': '13.9', 'max_lat': '14.0',
            'min_lng': '121.6', 'max_lng': '121.7',
            'page_size': '500',
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['results']), 60)
