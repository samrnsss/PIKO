import { test, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { apiFetch, onSessionExpired, resetApiSession } from './api.js';

afterEach(() => { mock.restoreAll(); resetApiSession(); });

test('CRUD methods include cookies; mutations include JSON and CSRF header', async () => {
    const calls = [];
    mock.method(globalThis, 'fetch', async (url, options) => {
        calls.push({ url, ...options });
        return Response.json({ saved: true });
    });
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
        const res = await apiFetch('/api/tasks', { method });
        assert.deepEqual(await res.json(), { saved: true });
    }
    for (const call of calls) {
        assert.equal(call.credentials, 'include');
        assert.equal(call.headers.has('Authorization'), false);
        if (call.method !== 'GET') {
            assert.equal(call.headers.get('X-PIKO-CSRF'), '1');
            assert.equal(call.headers.get('Content-Type'), 'application/json');
            assert.equal(call.body, '{}');
        }
    }
});

test('401 expires protected sessions, but failed login does not', async () => {
    let expired = 0;
    const unsubscribe = onSessionExpired(() => expired++);
    try {
        mock.method(globalThis, 'fetch', async () => Response.json({ message: 'Please sign in' }, { status: 401 }));
        await assert.rejects(apiFetch('/api/tasks'), error => error.status === 401);
        assert.equal(expired, 1);
        await assert.rejects(apiFetch('/api/auth/login', { method: 'POST', protectedRequest: false }), error => error.status === 401);
        assert.equal(expired, 1);
    } finally { unsubscribe(); }
});

test('network and server errors are retryable errors, never session expiry or mutation retries', async () => {
    let expired = 0;
    let calls = 0;
    const unsubscribe = onSessionExpired(() => expired++);
    try {
        mock.method(globalThis, 'fetch', async () => {
            calls++;
            throw new TypeError('network failed');
        });
        await assert.rejects(apiFetch('/api/tasks/id/toggle', { method: 'PATCH' }), error => error.status === 0);
        assert.equal(calls, 1);
        assert.equal(expired, 0);
    } finally { unsubscribe(); }
});

test('logout/account changes abort pending responses and prevent stale data consumption', async () => {
    let resolve;
    let requestSignal;
    mock.method(globalThis, 'fetch', (url, options) => {
        requestSignal = options.signal;
        return new Promise(done => { resolve = done; });
    });
    const pending = apiFetch('/api/tasks');
    resetApiSession();
    assert.equal(requestSignal.aborted, true);
    resolve(Response.json([{ text: 'old account' }]));
    await assert.rejects(pending, { name: 'AbortError' });
});

test('provider cleanup cancels requests and a later reset invalidates parsed responses', async () => {
    mock.method(globalThis, 'fetch', async () => Response.json([]));
    const controller = new AbortController();
    const response = await apiFetch('/api/tasks', { signal: controller.signal });
    controller.abort();
    // Already parsed responses are also guarded across authentication generations.
    resetApiSession();
    await assert.rejects(response.json(), { name: 'AbortError' });
});
