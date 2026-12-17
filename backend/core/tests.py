import json
import os
import subprocess
import sys
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

BACKEND_DIR = Path(__file__).resolve().parent.parent


class HealthCheckTests(APITestCase):
    def test_health_check_returns_service_status(self):
        response = self.client.get(reverse('health-check'))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {
            'status': 'ok',
            'service': 'lock-ad-v3-api',
        })


class ProductionSettingsRegressionTests(SimpleTestCase):
    def _eval_settings(self, extra_env):
        env = {
            **os.environ,
            'DJANGO_DEBUG': 'False',
            'DJANGO_SECRET_KEY': 'unit-test-unique-secret-key-value',
            'REDIS_HOST': 'redis',
            'REDIS_PASSWORD': '',
            'POSTGRES_PASSWORD': 'unit-test-db-password',
            'GEMINI_API_ENABLED': 'False',
            'GEMINI_INCIDENT_IMAGE_ANALYSIS_ENABLED': 'False',
            **extra_env,
        }
        for key in ('DJANGO_SECURE_COOKIES', 'DJANGO_TRUST_X_FORWARDED_PROTO', 'CELERY_BROKER_URL'):
            if key not in extra_env:
                env.pop(key, None)

        script = (
            'import json, dotenv; '
            'dotenv.load_dotenv = lambda *args, **kwargs: False; '
            'import backend.settings as s; '
            'print(json.dumps({'
            '"storages_staticfiles": s.STORAGES["staticfiles"]["BACKEND"], '
            '"session_cookie_secure": s.SESSION_COOKIE_SECURE, '
            '"csrf_cookie_secure": s.CSRF_COOKIE_SECURE, '
            '"channel_hosts": s.CHANNEL_LAYERS["default"]["CONFIG"]["hosts"], '
            '"cache_password": s.CACHES["default"]["OPTIONS"].get("PASSWORD"), '
            '"celery_broker_url": s.CELERY_BROKER_URL'
            '}))'
        )
        return subprocess.run(
            [sys.executable, '-c', script],
            cwd=str(BACKEND_DIR),
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )

    def test_django6_storages_configures_whitenoise_manifest(self):
        self.assertEqual(
            settings.STORAGES['staticfiles']['BACKEND'],
            'whitenoise.storage.CompressedManifestStaticFilesStorage',
        )

    def test_production_defaults_enable_secure_cookies_and_redis_auth(self):
        result = self._eval_settings({
            'REDIS_PASSWORD': 'p@ss:word/123',
        })
        self.assertEqual(result.returncode, 0, msg=result.stderr)
        data = json.loads(result.stdout)

        self.assertEqual(
            data['storages_staticfiles'],
            'whitenoise.storage.CompressedManifestStaticFilesStorage',
        )
        self.assertTrue(data['session_cookie_secure'])
        self.assertTrue(data['csrf_cookie_secure'])
        self.assertEqual(
            data['channel_hosts'],
            ['redis://:p%40ss%3Aword%2F123@redis:6379/0'],
        )
        self.assertEqual(data['cache_password'], 'p@ss:word/123')
        self.assertEqual(
            data['celery_broker_url'],
            'redis://:p%40ss%3Aword%2F123@redis:6379/2',
        )

    def test_placeholder_redis_password_rejected_when_debug_false(self):
        result = self._eval_settings({
            'REDIS_PASSWORD': 'replace-with-a-long-random-password',
        })
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('REDIS_PASSWORD', result.stderr)

    def test_invalid_secure_cookie_boolean_rejected(self):
        result = self._eval_settings({
            'DJANGO_SECURE_COOKIES': 'yes',
        })
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('DJANGO_SECURE_COOKIES', result.stderr)

    def test_empty_postgres_password_rejected_when_debug_false(self):
        result = self._eval_settings({
            'POSTGRES_PASSWORD': '',
        })
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('POSTGRES_PASSWORD', result.stderr)