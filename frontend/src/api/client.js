export class APIError extends Error {
    constructor(message, status, data, fieldErrors = {}) {
        super(message);
        this.name = 'APIError';
        this.status = status;
        this.data = data;
        this.fieldErrors = fieldErrors;
    }
}

const HTTP_ERROR_MESSAGES = {
    403: 'This request was blocked. Refresh the page and try again.',
    404: 'We couldn’t find that item. Refresh the page and try again.',
    408: 'This request took too long. Try again.',
    429: 'Too many requests. Wait a moment before trying again.',
};

const VALIDATION_MESSAGES = {
    'An account with this username already exists.': 'That username is already taken. Choose a different username.',
    'Passwords do not match.': 'Passwords don’t match. Enter the same password in both fields.',
    'Username and password are required.': 'Enter your username and password, then try again.',
    'Image must be 5 MB or smaller.': 'Choose an image no larger than 5 MB.',
    'Image dimensions are too large to process.': 'Choose an image with smaller dimensions.',
    'Upload a valid image file.': 'This file isn’t a valid image. Choose a JPEG, PNG, or WebP image.',
    'Origin and destination cannot be the same point.': 'Choose different starting and destination coordinates.',
};

function translateMessage(value) {
    const trimmed = value.trim();
    return VALIDATION_MESSAGES[trimmed] ?? trimmed;
}

function formatFieldName(fieldKey) {
    const label = fieldKey.replaceAll(/[._]/g, ' ').trim();
    if (label === 'password confirm') return 'Confirm password';
    if (label === 'non field errors' || label === 'detail') return '';
    return label.replace(/\b\w/g, character => character.toUpperCase());
}

/**
 * Parse DRF validation payloads ({ field: [msg, ...], non_field_errors: [...] })
 * into a flat per-field map so forms can render inline errors next to inputs.
 */
export function extractFieldErrors(data) {
    const fieldErrors = {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return fieldErrors;
    }

    const walk = (value, path = []) => {
        if (Array.isArray(value)) {
            const messages = value
                .filter(item => typeof item === 'string' && item.trim())
                .map(translateMessage);
            if (messages.length && path.length) {
                const key = path.join('.');
                fieldErrors[key] = fieldErrors[key]
                    ? [...fieldErrors[key], ...messages]
                    : messages;
            }
            value
                .filter(item => item && typeof item === 'object' && !Array.isArray(item))
                .forEach(item => walk(item, path));
            return;
        }

        if (value && typeof value === 'object') {
            for (const [key, nested] of Object.entries(value)) {
                walk(nested, [...path, key]);
            }
            return;
        }

        if (typeof value === 'string' && value.trim() && path.length) {
            const key = path.join('.');
            const msg = translateMessage(value);
            fieldErrors[key] = fieldErrors[key]
                ? [...fieldErrors[key], msg]
                : [msg];
        }
    };

    walk(data);
    return fieldErrors;
}

export function getErrorDetails(status, path, data) {
    if (status === 401) {
        return {
            message: path.includes('/auth/login/')
                ? 'Incorrect username or password.'
                : 'Sign in to continue, then try again.',
            fieldErrors: {},
        };
    }

    if (HTTP_ERROR_MESSAGES[status]) {
        return { message: HTTP_ERROR_MESSAGES[status], fieldErrors: {} };
    }

    if (status >= 500) {
        return {
            message: typeof data?.detail === 'string' && data.detail.trim() && status === 503
                ? data.detail.trim()
                : 'We couldn’t complete this request. Try again in a moment.',
            fieldErrors: {},
        };
    }

    if (status === 400) {
        const fieldErrors = extractFieldErrors(data);
        if (typeof data?.detail === 'string' && data.detail.trim()) {
            return {
                message: translateMessage(data.detail),
                fieldErrors,
            };
        }

        const nonField = fieldErrors.non_field_errors;
        if (nonField?.length) {
            return {
                message: nonField[0],
                fieldErrors,
            };
        }

        const entries = Object.entries(fieldErrors);
        if (entries.length === 1) {
            const [key, msgs] = entries[0];
            const label = formatFieldName(key);
            return {
                message: label ? `${label}: ${msgs[0]}` : msgs[0],
                fieldErrors,
            };
        }

        if (entries.length > 1) {
            return {
                message: 'Please fix the highlighted fields below.',
                fieldErrors,
            };
        }

        return {
            message: 'Check the information you entered and try again.',
            fieldErrors: {},
        };
    }

    if (typeof data?.detail === 'string' && data.detail.trim()) {
        return { message: data.detail.trim(), fieldErrors: {} };
    }

    return {
        message: 'We couldn’t complete this request. Refresh the page and try again.',
        fieldErrors: {},
    };
}

export async function client(path, options = {}) {
    const { body, headers = {}, ...rest } = options;

    const config = {
        ...rest,
        credentials: 'include',
        headers: {
            ...headers,
        },
    };

    if (body !== undefined && body !== null) {
        const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
        if (isFormData) {
            config.body = body;
            for (const headerName of Object.keys(config.headers)) {
                if (headerName.toLowerCase() === 'content-type') {
                    delete config.headers[headerName];
                }
            }
        } else {
            config.headers['Content-Type'] = 'application/json';
            config.body = typeof body === 'object' ? JSON.stringify(body) : body;
        }
    }

    const response = await fetch(path, config);

    if (response.status === 204) {
        return null;
    }

    const contentType = response.headers.get('content-type');
    const isJson = contentType && contentType.includes('application/json');
    const data = isJson ? await response.json() : null;

    if (!response.ok) {
        const { message, fieldErrors } = getErrorDetails(response.status, path, data);
        throw new APIError(message, response.status, data, fieldErrors);
    }
    return data;
}
