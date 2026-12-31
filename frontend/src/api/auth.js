import { client } from './client';

const AUTH_URL = '/api/auth/';
let cachedCsrfToken = null;

function readCsrfCookie() {
    if (typeof document === 'undefined' || !document.cookie) {
        return null;
    }
    const match = document.cookie
        .split(';')
        .map(part => part.trim())
        .find(part => part.startsWith('csrftoken='));
    return match ? decodeURIComponent(match.slice('csrftoken='.length)) : null;
}

export async function getCsrfToken({ forceRefresh = false } = {}) {
    if (!forceRefresh) {
        const cookieToken = readCsrfCookie();
        if (cookieToken) {
            cachedCsrfToken = cookieToken;
            return cookieToken;
        }
        if (cachedCsrfToken) {
            return cachedCsrfToken;
        }
    }

    const data = await client(`${AUTH_URL}csrf/`);
    cachedCsrfToken = data.csrfToken;
    return cachedCsrfToken;
}

async function csrfPost(path, body) {
    const csrfToken = await getCsrfToken();

    try {
        return await client(path, {
            method: 'POST',
            headers: {
                'X-CSRFToken': csrfToken,
            },
            body,
        });
    } finally {
        // Login/logout rotate the session CSRF token; let the next call re-read the cookie.
        if (path.endsWith('login/') || path.endsWith('logout/')) {
            cachedCsrfToken = null;
        }
    }
}

export function registerUser(userData) {
    return csrfPost(`${AUTH_URL}register/`, userData);
}

export function loginUser(credentials) {
    return csrfPost(`${AUTH_URL}login/`, credentials);
}

export function getCurrentUser() {
    return client(`${AUTH_URL}me/`);
}

export function logoutUser() {
    return csrfPost(`${AUTH_URL}logout/`);
}
