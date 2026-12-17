import { csrfClient, getAllPages } from './client';

export async function getRoutePreview(origin, destination, profile = 'foot-walking') {
    return csrfClient('/api/navigation/routes/preview/', {
        method: 'POST',
        body: { origin, destination, profile },
    });
}

export async function getSavedRoutes() {
    return getAllPages('/api/navigation/saved-routes/');
}

export async function createSavedRoute(data) {
    return csrfClient('/api/navigation/saved-routes/', {
        method: 'POST',
        body: data,
    });
}
