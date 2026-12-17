import { client, csrfClient, getAllPages } from './client';

export async function fetchSafetySignals({ min_lat, max_lat, min_lng, max_lng }) {
    const params = new URLSearchParams({
        min_lat,
        max_lat,
        min_lng,
        max_lng,
    });
    return getAllPages(`/api/safety/signals/?${params.toString()}`);
}

export async function fetchIncidents({ min_lat, max_lat, min_lng, max_lng }) {
    const params = new URLSearchParams({
        min_lat,
        max_lat,
        min_lng,
        max_lng,
    });
    return getAllPages(`/api/safety/incidents/?${params.toString()}`);
}

export async function getAllIncidentReports() {
    return getAllPages('/api/safety/incidents/');
}

export async function createIncident(data) {
    return csrfClient('/api/safety/incidents/', {
        method: 'POST',
        body: data,
    });
}

export async function updateIncidentReport(id, data) {
    return csrfClient(`/api/safety/incidents/${id}/`, {
        method: 'PATCH',
        body: data,
    });
}

export const getWeather = async (lat, lng) => {
    const params = new URLSearchParams({
        lat: String(lat),
        lng: String(lng),
    });
    return client(`/api/safety/weather/?${params.toString()}`);
};

export const getAiAdvisory = async (routeData, weatherData) => {
    if (
        routeData?.distance_meters == null ||
        routeData?.duration_seconds == null ||
        weatherData?.weather_code == null ||
        weatherData?.temperature == null
    ) {
        throw new Error('Route and current weather data are required for an advisory.');
    }

    return csrfClient('/api/safety/advisory/', {
        method: 'POST',
        body: {
            distance: routeData.distance_meters,
            duration: routeData.duration_seconds,
            weather_code: weatherData.weather_code,
            temperature: weatherData.temperature,
        },
    });
};
