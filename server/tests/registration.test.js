const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const path = require('node:path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.SMTP_HOST = 'test.invalid';
process.env.SMTP_FROM = 'test@example.test';
let token, mailFails = false;
require('nodemailer').createTransport = () => ({ sendMail: async mail => {
    if (mailFails) throw new Error('sensitive-provider-details');
    token = /#token=([a-f0-9]{64})/.exec(mail.text)[1];
} });
const { createApp } = require('../app');
const User = require('../models/User');
const AuthSession = require('../models/AuthSession');
const { hash } = require('../utils/emailVerification');
let db, app, cookie, id, legacy, legacyCookie;
const signup = { name: 'New User', email: 'new@example.test', contactNumber: '+91 98765 43210', password: 'long-test-password', confirmPassword: 'long-test-password' };
function call(method, route, body, session) {
    const req = request(app)[method](`/api/auth${route}`).set('Origin', process.env.CLIENT_URL);
    if (session) req.set('Cookie', session);
    if (method !== 'get') req.set('X-PIKO-CSRF', '1').send(body || {});
    return req;
}
before(async () => {
    const name = `piko_registration_test_${randomBytes(8).toString('hex')}`;
    db = await MongoMemoryServer.create({ binary: { downloadDir: path.join(__dirname, '../node_modules/.cache/mongodb-binaries') }, instance: { dbName: name, ip: '127.0.0.1' } });
    await mongoose.connect(db.getUri(name));
    assert.match(mongoose.connection.name, /^piko_registration_test_/);
    await User.init(); app = createApp();
    legacy = await User.create({ name: 'Legacy', email: 'legacy@example.test', passwordHash: await bcrypt.hash('old', 10) });
    legacyCookie = (await call('post', '/login', { email: legacy.email, password: 'old' }).expect(200)).headers['set-cookie'][0].split(';')[0];
});
after(async () => { await mongoose.disconnect(); if (db) await db.stop(); });

test('mandatory signup fields, invalid email/phone, password confirmation', async () => {
    for (const key of ['name', 'email', 'contactNumber', 'password', 'confirmPassword']) {
        const body = { ...signup }; delete body[key];
        assert.ok([400, 422].includes((await call('post', '/signup', body)).status));
    }
    await call('post', '/signup', { ...signup, email: 'bad' }).expect(422);
    await call('post', '/signup', { ...signup, contactNumber: '123' }).expect(422);
    await call('post', '/signup', { ...signup, confirmPassword: 'different' }).expect(400);
});
test('registration stores hashed password and token, blocks login and forged-session bypass before verification', async () => {
    const response = await call('post', '/signup', signup).expect(201);
    assert.equal(response.body.verificationRequired, true);
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(JSON.stringify(response.body).includes(token), false);
    const user = await User.findOne({ email: signup.email }).select('+passwordHash +emailVerificationHash'); id = user._id;
    assert.equal(user.contactNumber, '+919876543210');
    assert.equal(user.emailVerificationHash, hash(token));
    assert.equal(await bcrypt.compare(signup.password, user.passwordHash), true);
    await call('post', '/signup', signup).expect(409);
    await call('post', '/login', signup).expect(403);
    const session = await AuthSession.create({ userId: id, expiresAt: new Date(Date.now() + 60000) });
    const jwt = require('jsonwebtoken');
    const forged = jwt.sign({ sid: String(session._id) }, process.env.JWT_SECRET, { subject: String(id), issuer: 'piko-api', audience: 'piko-web', expiresIn: 60 });
    await call('get', '/me', null, `piko_session=${forged}`).expect(401);
});
test('email links expire, resends invalidate old links, verification is single-use and login succeeds', async () => {
    const old = token;
    await User.updateOne({ _id: id }, { emailVerificationExpiresAt: new Date(0) });
    await call('post', '/verify-email', { token: old }).expect(400);
    await call('post', '/resend-verification', { email: signup.email }).expect(200);
    await call('post', '/verify-email', { token: old }).expect(400);
    const current = token;
    await call('post', '/verify-email', { token: current }).expect(200);
    await call('post', '/verify-email', { token: current }).expect(400);
    const login = await call('post', '/login', signup).expect(200);
    cookie = login.headers['set-cookie'][0].split(';')[0];
    assert.equal(login.body.user.emailVerified, true);
    assert.equal(login.body.user.phoneVerified, false);
    assert.equal(await AuthSession.countDocuments({ userId: id, revokedAt: null }) > 0, true);
});
test('optional profile fields persist, own-profile filtering and sensitive-field allowlist', async () => {
    const fields = { name: signup.name, email: signup.email, country: 'India', city: 'Kolkata', dateOfBirth: '2000-01-02', occupation: 'Designer', userCategory: 'Freelancer', interests: ['Learning new skills'], aboutMe: 'A personal workspace', userId: String(legacy._id), emailVerifiedAt: null, passwordHash: 'hijack' };
    const saved = await call('put', '/me', fields, cookie).expect(200);
    assert.equal(saved.body.user.city, 'Kolkata');
    const restored = await call('get', `/me?userId=${legacy._id}`, null, cookie).expect(200);
    assert.equal(restored.body.user.id, String(id));
    assert.equal(restored.body.user.dateOfBirth, '2000-01-02');
    for (const key of ['passwordHash', 'emailVerificationHash', 'emailVerificationTarget', 'emailVerificationExpiresAt']) assert.equal(key in restored.body.user, false);
    assert.equal((await User.findById(legacy._id)).city, '');
    await call('put', '/me', fields).expect(401);
    for (const bad of [{ interests: ['fake'] }, { dateOfBirth: '2099-01-01' }, { aboutMe: '<script>bad</script>' }, { profilePicture: 'https://example.test/image.svg' }, { occupation: { $ne: null } }]) {
        await call('put', '/me', { ...fields, ...bad }, cookie).expect(422);
    }
    await call('post', '/logout', {}, cookie).expect(200);
    await call('get', '/me', null, cookie).expect(401);
    const login = await call('post', '/login', signup).expect(200);
    cookie = login.headers['set-cookie'][0].split(';')[0];
    assert.equal(login.body.user.city, 'Kolkata');
});
test('legacy accounts without phone retain access, can add unverified phone, and incomplete profiles work', async () => {
    const me = await call('get', '/me', null, legacyCookie).expect(200);
    assert.equal(me.body.user.legacyAccount, true);
    assert.equal(me.body.user.emailVerified, false);
    assert.equal(me.body.user.contactNumber, '');
    const saved = await call('put', '/me', { name: legacy.name, email: legacy.email, contactNumber: '+442079460123' }, legacyCookie).expect(200);
    assert.equal(saved.body.user.phoneVerified, false);
    await request(app).get('/api/tasks').set('Cookie', legacyCookie).expect(200);
    await request(app).get('/api/tasks').set('Cookie', cookie).expect(200);
});
test('email changes require verification while old email remains active', async () => {
    const saved = await call('put', '/me', { name: signup.name, email: 'changed@example.test' }, cookie).expect(200);
    assert.equal(saved.body.user.email, signup.email);
    assert.equal(saved.body.user.pendingEmail, 'changed@example.test');
    await call('post', '/verify-email', { token }).expect(200);
    assert.equal((await call('get', '/me', null, cookie)).body.user.email, 'changed@example.test');
});
test('delivery failures are safe and missing configuration prevents new registration', async () => {
    mailFails = true;
    const failed = await call('post', '/request-email-verification', {}, legacyCookie).expect(503);
    assert.equal(JSON.stringify(failed.body).includes('sensitive-provider-details'), false);
    delete process.env.SMTP_HOST;
    await call('post', '/signup', { ...signup, email: 'unconfigured@example.test' }).expect(503);
    assert.equal(await User.exists({ email: 'unconfigured@example.test' }), null);
});
