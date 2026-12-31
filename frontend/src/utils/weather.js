/**
 * Map WMO / Open-Meteo current_weather.weathercode integers to concise human text.
 */
const WEATHER_CODE_LABELS = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing rime fog',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    56: 'Light freezing drizzle',
    57: 'Dense freezing drizzle',
    61: 'Light rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Heavy freezing rain',
    71: 'Light snow',
    73: 'Moderate snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Light rain showers',
    81: 'Moderate rain showers',
    82: 'Heavy rain showers',
    85: 'Light snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Severe thunderstorm',
};

export function describeWeatherCode(code) {
    if (code === null || code === undefined || Number.isNaN(Number(code))) {
        return 'Conditions unavailable';
    }
    const numeric = Number(code);
    if (WEATHER_CODE_LABELS[numeric]) {
        return WEATHER_CODE_LABELS[numeric];
    }
    if (numeric <= 3) return 'Partly cloudy';
    if (numeric <= 48) return 'Reduced visibility';
    if (numeric <= 67) return 'Rain';
    if (numeric <= 86) return 'Showers';
    if (numeric >= 95) return 'Thunderstorm';
    return 'Mixed conditions';
}
