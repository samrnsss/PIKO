const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server-core');

// Never load .env, server.js, MONGO_URI or any externally supplied test database.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SESSION_SECONDS = '28800';
process.env.SMTP_HOST = 'test.invalid';
process.env.SMTP_FROM = 'test@example.test';
let verificationToken;
require('nodemailer').createTransport = () => ({ sendMail: async mail => {
    verificationToken = /#token=([a-f0-9]{64})/.exec(mail.text)[1];
} });
const { createApp } = require('../app');
const { getAuthConfig } = require('../config/auth');
const User = require('../models/User');
const AuthSession = require('../models/AuthSession');
const models = {
    tasks: require('../models/Task'), goals: require('../models/Goal'),
    habits: require('../models/Habit'), topics: require('../models/Topic'),
    projects: require('../models/Project'), notes: require('../models/Note'),
};
const examples = {
    tasks: { text: 'Test task', priority: 'High', dueDate: '2026-12-01' },
    goals: { text: 'Test goal', dueDate: '2026-12-01' },
    habits: { name: 'Test habit' }, topics: { name: 'Test topic' },
    projects: { name: 'Test project', description: 'Details', dueDate: '', status: 'Not Started', completed: false },
    notes: { title: 'Test note', content: 'Details' },
};
const singular = { tasks: 'task', goals: 'goal', habits: 'habit', topics: 'topic' };
const origin = process.env.CLIENT_URL;
let database, app, alice, bob, aliceCookie, bobCookie, legacyId;

function call(method, url, cookie, body) {
    const req = request(app)[method](url).set('Origin', origin);
    if (cookie) req.set('Cookie', cookie);
    if (!['get', 'head', 'options'].includes(method)) {
        req.set('X-PIKO-CSRF', '1').set('Content-Type', 'application/json').send(body || {});
    }
    return req;
}
function cookieOf(res) { return res.headers['set-cookie'][0].split(';')[0]; }
function record(resource, res) { return singular[resource] ? res.body[singular[resource]] : res.body; }

before(async () => {
    const dbName = `piko_auth_test_${randomBytes(8).toString('hex')}`;
    database = await MongoMemoryServer.create({
        binary: { downloadDir: path.join(__dirname, '../node_modules/.cache/mongodb-binaries') },
        instance: { dbName, ip: '127.0.0.1' },
    });
    await mongoose.connect(database.getUri(dbName));
    assert.match(mongoose.connection.name, /^piko_auth_test_/);
    await User.init();
    app = createApp();
    // Simulate a pre-upgrade user and records without changing real user data.
    alice = await User.create({ name: 'Alice', email: 'alice@example.test', passwordHash: await bcrypt.hash('old', 10) });
    legacyId = (await models.tasks.create({ text: 'Existing task', userId: alice._id }))._id;
    const login = await call('post', '/api/auth/login', null, { email: ' ALICE@example.test ', password: 'old' }).expect(200);
    aliceCookie = cookieOf(login);
    const signup = await call('post', '/api/auth/signup', null, {
        name: 'Bob', email: 'bob@example.test', password: 'a-long-test-password',
        confirmPassword: 'a-long-test-password', contactNumber: '+919876543210',
    }).expect(201);
    assert.equal(signup.body.verificationRequired, true);
    await call('post', '/api/auth/verify-email', null, { token: verificationToken }).expect(200);
    const bobLogin = await call('post', '/api/auth/login', null, { email: 'bob@example.test', password: 'a-long-test-password' }).expect(200);
    bob = bobLogin.body.user;
    bobCookie = cookieOf(bobLogin);
}, { timeout: 900000 });

after(async () => {
    await mongoose.disconnect();
    if (database) await database.stop();
});

test('existing users and resource ownership survive; cookie and /me restore identity', async () => {
    const me = await call('get', '/api/auth/me', aliceCookie).expect(200);
    assert.equal(me.body.user.id, String(alice._id));
    assert.equal(me.body.user.contactNumber, '');
    assert.equal(me.body.user.emailVerified, false);
    assert.equal('passwordHash' in me.body.user, false);
    assert.equal(me.headers['cache-control'], 'no-store');
    const rows = await call('get', '/api/tasks', aliceCookie).expect(200);
    assert.equal(rows.body[0]._id, String(legacyId));
    assert.equal(rows.body[0].userId, String(alice._id));
    assert.equal((await User.findById(alice._id)).passwordHash, undefined);
    const stored = await User.findById(bob.id).select('+passwordHash');
    assert.notEqual(stored.passwordHash, 'a-long-test-password');
    assert.equal(await bcrypt.compare('a-long-test-password', stored.passwordHash), true);
});

test('signup validation, duplicate email and invalid login responses', async () => {
    await call('post', '/api/auth/signup', null, { name: 'x', email: 'bad', password: 'short' }).expect(422);
    await call('post', '/api/auth/signup', null, { name: 'x', email: 'bob@example.test', password: 'a-long-test-password', confirmPassword: 'a-long-test-password', contactNumber: '+919876543210' }).expect(409);
    await call('post', '/api/auth/login', null, { email: { $ne: null }, password: 'x' }).expect(400);
    await call('post', '/api/auth/login', null, { email: 'bob@example.test', password: 'wrong' }).expect(401);
    await call('post', '/api/auth/login', null, { email: 'missing@example.test', password: 'wrong' }).expect(401);
});

for (const [resource, payload] of Object.entries(examples)) {
    test(`${resource}: all handlers reject anonymous calls; CRUD, ownership spoofing and persistence`, async () => {
        const base = `/api/${resource}`;
        const fakeId = new mongoose.Types.ObjectId();
        const methods = [['get', base], ['post', base], ['put', `${base}/${fakeId}`], ['delete', `${base}/${fakeId}`]];
        if (singular[resource]) methods.push(['patch', `${base}/${fakeId}/toggle`]);
        for (const [method, url] of methods) await call(method, url, null, payload).expect(401);

        const created = await call('post', base, aliceCookie, { ...payload, userId: bob.id }).expect(201);
        const item = record(resource, created);
        assert.equal(item.userId, String(alice._id));
        const id = item._id;
        const bobList = await call('get', `${base}?userId=${alice._id}`, bobCookie).expect(200);
        assert.equal(bobList.body.some(row => row._id === id), false);
        await call('put', `${base}/${id}`, bobCookie, { ...payload, userId: String(alice._id) }).expect(404);
        await call('delete', `${base}/${id}?userId=${alice._id}`, bobCookie, { userId: String(alice._id) }).expect(404);
        if (singular[resource]) await call('patch', `${base}/${id}/toggle`, bobCookie, { userId: String(alice._id) }).expect(404);

        const field = resource === 'notes' ? 'title' : ['tasks', 'goals'].includes(resource) ? 'text' : 'name';
        const changed = { ...payload, [field]: 'Updated record', userId: bob.id };
        const updated = await call('put', `${base}/${id}`, aliceCookie, changed).expect(200);
        assert.equal(record(resource, updated)[field], 'Updated record');
        assert.equal(record(resource, updated).userId, String(alice._id));
        const fetched = await call('get', base, aliceCookie).expect(200);
        assert.equal(fetched.body.find(row => row._id === id)[field], 'Updated record');
        if (singular[resource]) {
            const toggled = await call('patch', `${base}/${id}/toggle`, aliceCookie).expect(200);
            assert.equal(record(resource, toggled).completed, true);
            assert.equal((await models[resource].findById(id)).completed, true);
        }
        if (resource === 'projects') {
            const status = await call('put', `${base}/${id}`, aliceCookie, { status: 'Completed', completed: true }).expect(200);
            assert.equal(status.body.status, 'Completed');
            assert.equal(status.body.completed, true);
        }
        await call('put', `${base}/${id}`, aliceCookie, { [field]: { $ne: null } }).expect(400);
        await call('put', `${base}/invalid`, aliceCookie, payload).expect(400);
        await call('delete', `${base}/invalid`, aliceCookie).expect(400);
        await call('delete', `${base}/${id}`, aliceCookie).expect(200);
        assert.equal(await models[resource].findById(id), null);
        const afterDelete = await call('get', base, aliceCookie).expect(200);
        assert.equal(afterDelete.body.some(row => row._id === id), false);
    });
}

test('CSRF header, origin, JSON and exact credentialed CORS enforced', async () => {
    await request(app).post('/api/auth/login').set('Origin', origin).send({}).expect(403);
    await request(app).post('/api/auth/logout').set('Cookie', aliceCookie).set('X-PIKO-CSRF', '1').send({}).expect(403);
    await request(app).post('/api/tasks').set('Origin', 'https://hostile.example').set('Cookie', aliceCookie)
        .set('X-PIKO-CSRF', '1').send(examples.tasks).expect(403);
    await request(app).post('/api/tasks').set('Origin', origin).set('Cookie', aliceCookie)
        .set('X-PIKO-CSRF', '1').type('form').send({ text: 'x' }).expect(415);
    await request(app).post('/api/tasks').set('Origin', origin).set('Cookie', aliceCookie)
        .set('X-PIKO-CSRF', '1').set('Content-Type', 'application/json').send('{').expect(400);
    const preflight = await request(app).options('/api/tasks').set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'content-type,x-piko-csrf').expect(204);
    assert.equal(preflight.headers['access-control-allow-origin'], origin);
    assert.equal(preflight.headers['access-control-allow-credentials'], 'true');
    await request(app).options('/api/tasks').set('Origin', `${origin}.evil.example`).expect(403);
});

test('profile update uses verified identity, persists and rejects duplicate email', async () => {
    await call('put', '/api/auth/me', aliceCookie, { name: 'Alice Updated', email: 'alice2@example.test', userId: bob.id }).expect(200);
    await call('post', '/api/auth/verify-email', null, { token: verificationToken }).expect(200);
    const me = await call('get', '/api/auth/me', aliceCookie).expect(200);
    assert.equal(me.body.user.name, 'Alice Updated');
    assert.equal((await User.findById(bob.id)).name, 'Bob');
    await call('put', '/api/auth/me', aliceCookie, { name: 'Alice', email: 'bob@example.test' }).expect(409);
    await call('put', '/api/auth/me', null, { name: 'Alice', email: 'x@example.test' }).expect(401);
});

test('tampered, expired, wrong-algorithm/issuer/audience and missing-session tokens fail', async () => {
    const claims = jwt.decode(aliceCookie.split('=')[1]);
    const config = getAuthConfig();
    const sign = (payload, options = {}) => 'piko_session=' + jwt.sign(payload, config.secret, {
        algorithm: 'HS256', issuer: config.issuer, audience: config.audience, ...options,
    });
    const payload = { sub: claims.sub, sid: claims.sid, exp: claims.exp };
    const tokens = [
        aliceCookie + 'tampered',
        sign({ ...payload, exp: Math.floor(Date.now() / 1000) - 10 }),
        sign(payload, { algorithm: 'HS384' }), sign(payload, { issuer: 'wrong' }), sign(payload, { audience: 'wrong' }),
        sign({ ...payload, sid: String(new mongoose.Types.ObjectId()) }),
        sign({ ...payload, sub: bob.id }), sign({ sub: claims.sub, sid: claims.sid }),
    ];
    for (const token of tokens) await call('get', '/api/auth/me', token).expect(401);
    await AuthSession.updateOne({ _id: claims.sid }, { expiresAt: new Date(Date.now() - 1000) });
    await call('get', '/api/auth/me', aliceCookie).expect(401);
});

test('login rotation and logout revoke copied tokens, cookie flags and other sessions', async () => {
    const login = () => call('post', '/api/auth/login', null, { email: 'bob@example.test', password: 'a-long-test-password' });
    const second = await login().expect(200);
    const secondCookie = cookieOf(second);
    assert.match(second.headers['set-cookie'][0], /HttpOnly/);
    assert.match(second.headers['set-cookie'][0], /SameSite=Lax/);
    assert.match(second.headers['set-cookie'][0], /Path=\//);
    assert.equal('token' in second.body, false);
    const rotated = await call('post', '/api/auth/login', secondCookie, { email: 'bob@example.test', password: 'a-long-test-password' }).expect(200);
    await call('get', '/api/auth/me', secondCookie).expect(401);
    const current = cookieOf(rotated);
    const logout = await call('post', '/api/auth/logout', current).expect(200);
    assert.match(logout.headers['set-cookie'][0], /Expires=Thu, 01 Jan 1970/);
    await call('get', '/api/auth/me', current).expect(401);
    await call('get', '/api/auth/me', bobCookie).expect(200);
    const config = getAuthConfig();
    process.env.NODE_ENV = 'production';
    process.env.CLIENT_URL = 'https://piko.example';
    assert.equal(getAuthConfig().cookieOptions.secure, true);
    assert.equal(getAuthConfig().cookieName, '__Host-piko_session');
    process.env.NODE_ENV = 'test';
    process.env.CLIENT_URL = config.origin;
});

test('deleted users cannot use existing sessions', async () => {
    await User.deleteOne({ _id: bob.id });
    await call('get', '/api/auth/me', bobCookie).expect(401);
});

test('auth rate limiter returns JSON 429', async () => {
    let res;
    for (let i = 0; i < 21; i++) {
        res = await call('post', '/api/auth/login', null, {});
        if (res.status === 429) break;
    }
    assert.equal(res.status, 429);
    assert.match(res.body.message, /Too many/);
});
