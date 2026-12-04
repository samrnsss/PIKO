const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { getAuthConfig } = require('../config/auth');

test('configuration rejects missing/placeholder secrets, unsafe production origins and invalid lifetimes', () => {
    const original = { ...process.env };
    try {
        process.env.NODE_ENV = 'test';
        process.env.CLIENT_URL = 'http://localhost:5173';
        delete process.env.JWT_SECRET;
        assert.throws(getAuthConfig, /JWT_SECRET/);
        process.env.JWT_SECRET = 'replace-with-a-cryptographically-random-secret-at-least-32-bytes';
        assert.throws(getAuthConfig, /JWT_SECRET/);
        process.env.JWT_SECRET = randomBytes(48).toString('hex');
        process.env.JWT_SESSION_SECONDS = '0';
        assert.throws(getAuthConfig, /JWT_SESSION_SECONDS/);
        process.env.JWT_SESSION_SECONDS = '28800';
        process.env.CLIENT_URL = 'http://localhost:5173/path';
        assert.throws(getAuthConfig, /CLIENT_URL/);
        process.env.NODE_ENV = 'production';
        process.env.CLIENT_URL = 'http://piko.example';
        assert.throws(getAuthConfig, /HTTPS/);
        process.env.CLIENT_URL = 'https://piko.example';
        const config = getAuthConfig();
        assert.equal(config.cookieOptions.httpOnly, true);
        assert.equal(config.cookieOptions.secure, true);
        assert.equal(config.cookieOptions.sameSite, 'lax');
        assert.equal(config.cookieOptions.domain, undefined);
        assert.equal(config.cookieName, '__Host-piko_session');
    } finally {
        for (const key of ['NODE_ENV', 'CLIENT_URL', 'JWT_SECRET', 'JWT_SESSION_SECONDS']) {
            if (original[key] === undefined) delete process.env[key];
            else process.env[key] = original[key];
        }
    }
});
