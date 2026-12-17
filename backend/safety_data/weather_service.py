import math
import requests

from django.core.cache import cache

OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast'
WEATHER_CACHE_TTL_SECONDS = 300


class WeatherProviderError(Exception):
    """Raised when the upstream weather provider fails or returns invalid data."""


def weather_condition_from_code(weather_code):
    if weather_code == 0:
        return 'Clear sky'
    if 1 <= weather_code <= 3:
        return 'Cloudy'
    if weather_code in (45, 48):
        return 'Fog'
    if 51 <= weather_code <= 67:
        return 'Rain'
    if 71 <= weather_code <= 77 or weather_code in (85, 86):
        return 'Snow'
    if 80 <= weather_code <= 82:
        return 'Rain showers'
    if 95 <= weather_code <= 99:
        return 'Thunderstorm'
    return 'Unknown'


def fetch_current_weather(latitude, longitude):
    cache_key = f'weather:v1:{round(latitude, 2):.2f}:{round(longitude, 2):.2f}'
    cached_weather = cache.get(cache_key)
    if cached_weather is not None:
        return cached_weather

    try:
        response = requests.get(
            OPEN_METEO_URL,
            params={
                'latitude': latitude,
                'longitude': longitude,
                'current_weather': 'true',
            },
            timeout=5,
        )
        response.raise_for_status()
        data = response.json()
    except (requests.RequestException, ValueError) as error:
        raise WeatherProviderError('Failed to fetch weather data.') from error

    if not isinstance(data, dict):
        raise WeatherProviderError('Weather provider returned invalid data.')

    current_weather = data.get('current_weather')
    if not isinstance(current_weather, dict):
        raise WeatherProviderError('Weather provider returned invalid data.')

    raw_temperature = current_weather.get('temperature')
    weather_code = current_weather.get('weathercode')
    try:
        temperature = float(raw_temperature)
    except (TypeError, ValueError) as error:
        raise WeatherProviderError('Weather provider returned invalid data.') from error

    if (
        not math.isfinite(temperature)
        or isinstance(weather_code, bool)
        or not isinstance(weather_code, int)
        or not 0 <= weather_code <= 99
    ):
        raise WeatherProviderError('Weather provider returned invalid data.')

    weather_payload = {
        'temperature': temperature,
        'weather_code': weather_code,
        'condition': weather_condition_from_code(weather_code),
    }
    cache.set(cache_key, weather_payload, timeout=WEATHER_CACHE_TTL_SECONDS)
    return weather_payload
