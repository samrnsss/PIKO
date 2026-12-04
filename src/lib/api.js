export const API_URL = (import.meta.env?.VITE_API_URL ||
    (import.meta.env?.DEV ? 'http://localhost:5000/api' : '/api')).replace(/\/$/, '');

let generation = 0;
const pending = new Set();
const expiredListeners = new Set();

export function resetApiSession() {
    generation += 1;
    for (const controller of pending) controller.abort();
    pending.clear();
}

export function onSessionExpired(listener) {
    expiredListeners.add(listener);
    return () => expiredListeners.delete(listener);
}

export class ApiError extends Error {
    constructor(message, status) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

// Keep the response interface used by existing CRUD code; never replay mutations.
export async function apiFetch(url, options = {}) {
    const { protectedRequest = true, signal, ...init } = options;
    const controller = new AbortController();
    const requestGeneration = generation;
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    pending.add(controller);
    const method = (init.method || 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    if (!['GET', 'HEAD'].includes(method)) {
        headers.set('Content-Type', 'application/json');
        headers.set('X-PIKO-CSRF', '1');
        init.body ??= '{}';
    }
    try {
        const response = await fetch(url, {
            ...init, method, headers, credentials: 'include', signal: controller.signal,
        });
        const result = await response.json().catch(() => ({ message: 'Unexpected server response.' }));
        if (requestGeneration !== generation || controller.signal.aborted) {
            throw new DOMException('Request belongs to an old session.', 'AbortError');
        }
        if (!response.ok) {
            if (response.status === 401 && protectedRequest) {
                for (const listener of expiredListeners) listener();
            }
            throw new ApiError(result.message || 'Request failed.', response.status);
        }
        return { ok: true, status: response.status, json: async () => {
            if (requestGeneration !== generation || controller.signal.aborted) {
                throw new DOMException('Request belongs to an old session.', 'AbortError');
            }
            return result;
        } };
    } catch (error) {
        if (error.name === 'AbortError' || error instanceof ApiError) throw error;
        throw new ApiError('Unable to connect to the server. Please try again.', 0);
    } finally {
        pending.delete(controller);
        signal?.removeEventListener('abort', abort);
    }
}
