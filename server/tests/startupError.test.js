const { test } = require('node:test');
const assert = require('node:assert/strict');
const { formatStartupError } = require('../utils/startupError');

test('development startup errors retain the original message and stack', () => {
    const error = new Error('Set JWT_SECRET to a random secret of at least 32 bytes.');
    const output = formatStartupError(error, {});
    assert.equal(output, error.stack);
    assert.match(output, /startupError.test.js/);
});

test('startup logs redact database URIs, quoted credentials and JWT secrets', () => {
    const env = {
        MONGO_URI: 'mongodb+srv://test-user:test%40password@example.test/piko',
        JWT_SECRET: 'test-only-secret-that-must-not-appear',
    };
    const error = new Error(`${env.MONGO_URI} test-user test@password test%40password ${env.JWT_SECRET}`);
    const output = formatStartupError(error, env);
    for (const value of [env.MONGO_URI, env.JWT_SECRET, 'test-user', 'test@password', 'test%40password']) {
        assert.equal(output.includes(value), false);
    }
    assert.match(output, /REDACTED/);
    assert.match(output, /startupError.test.js/);
});

test('production omits the stack and unknown MongoDB URLs are redacted', () => {
    const error = new Error('Cannot connect to mongodb://other:credential@host.test/db');
    const output = formatStartupError(error, { NODE_ENV: 'production' });
    assert.equal(output, 'Error: Cannot connect to [REDACTED_MONGO_URI]');
    assert.equal(output.includes('startupError.test.js'), false);
});
