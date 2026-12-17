import { client, csrfClient } from './client';

const AUTH_URL = '/api/auth/';

export async function getCsrfToken() {
    const data = await client(`${AUTH_URL}csrf/`);
    return data.csrfToken;
}

export function registerUser(userData) {
    return csrfClient(`${AUTH_URL}register/`, { method: 'POST', body: userData });
}

export function loginUser(credentials) {
    return csrfClient(`${AUTH_URL}login/`, { method: 'POST', body: credentials });
}

export function getCurrentUser() {
    return client(`${AUTH_URL}me/`);
}

export function logoutUser() {
    return csrfClient(`${AUTH_URL}logout/`, { method: 'POST' });
}
