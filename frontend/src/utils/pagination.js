/**
 * Safely unwrap Django REST Framework paginated ({ count, next, previous, results })
 * or unpaginated array responses into a guaranteed array.
 */
export function unwrapList(payload) {
    if (Array.isArray(payload)) {
        return payload;
    }
    if (payload && Array.isArray(payload.results)) {
        return payload.results;
    }
    return [];
}
