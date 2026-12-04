// Real Express + disposable MongoDB, captured email transport, isolated Edge contexts.
// Never loads .env or connects to the development database. Start Vite first.
const assert = require('node:assert/strict');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const mongoose = require('../server/node_modules/mongoose');
const { MongoMemoryServer } = require('../server/node_modules/mongodb-memory-server-core');
const { chromium } = require('../node_modules/.cache/piko-browser/node_modules/playwright');
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.SMTP_HOST = 'test.invalid';
process.env.SMTP_FROM = 'test@example.test';
const mailbox = new Map();
require('../server/node_modules/nodemailer').createTransport = () => ({ sendMail: async mail => {
    mailbox.set(mail.to, /#token=([a-f0-9]{64})/.exec(mail.text)[1]);
} });
const { createApp } = require('../server/app');
const User = require('../server/models/User');
(async () => {
    let db, server, browser;
    try {
        const dbName = `piko_profile_browser_test_${randomBytes(8).toString('hex')}`;
        db = await MongoMemoryServer.create({ binary: { downloadDir: path.resolve(__dirname, '../server/node_modules/.cache/mongodb-binaries') }, instance: { dbName, ip: '127.0.0.1' } });
        await mongoose.connect(db.getUri(dbName));
        assert.match(mongoose.connection.name, /^piko_profile_browser_test_/);
        await User.init();
        server = createApp().listen(0, '127.0.0.1');
        await new Promise(resolve => server.once('listening', resolve));
        const api = `http://127.0.0.1:${server.address().port}`;
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        for (const width of [1440, 390]) for (const theme of ['light', 'dark']) {
            const context = await browser.newContext({ viewport: { width, height: 1000 } });
            try {
                const page = await context.newPage();
                const email = `profile-${width}-${theme}@example.test`;
                let cookie = '', failSave = false;
                const errors = [];
                page.on('pageerror', error => errors.push(error.message));
                await page.addInitScript(value => {
                    localStorage.setItem('theme', value);
                }, theme);
                await page.route('**/api/**', async route => {
                    const req = route.request();
                    const pathname = new URL(req.url()).pathname;
                    if (failSave && req.method() === 'PUT') return route.fulfill({ status: 503, json: { message: 'Test save failure' } });
                    const response = await fetch(`${api}${pathname}`, {
                        method: req.method(), headers: { Origin: process.env.CLIENT_URL, Cookie: cookie, 'Content-Type': 'application/json', 'X-PIKO-CSRF': '1' },
                        body: req.method() === 'GET' ? undefined : req.postData(),
                    });
                    if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
                    await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
                });
                await page.goto(`${process.env.CLIENT_URL}/signup`);
                await page.getByLabel('Full name', { exact: true }).fill('Profile Test');
                await page.getByLabel('Email address', { exact: true }).fill(email);
                await page.getByLabel('Contact number', { exact: true }).fill('+919876543210');
                await page.getByLabel('Password', { exact: true }).fill('long-test-password');
                await page.getByLabel('Confirm Password', { exact: true }).fill('long-test-password');
                await page.getByRole('button', { name: 'Create Account' }).click();
                await page.getByRole('heading', { name: 'Check your inbox' }).waitFor();
                assert.equal(cookie, '', 'Signup must not issue a session');
                await page.goto(`${process.env.CLIENT_URL}/login`);
                const login = async () => {
                    await page.getByPlaceholder('Enter your email').fill(email);
                    await page.getByPlaceholder('Enter your password').fill('long-test-password');
                    await page.getByRole('button', { name: 'Login', exact: true }).click();
                };
                await login();
                await page.getByText('Verify your email before signing in.', { exact: false }).waitFor();
                await page.goto(`${process.env.CLIENT_URL}/verify-email#token=${mailbox.get(email)}`);
                await page.getByRole('button', { name: 'Verify email', exact: true }).waitFor();
                assert.equal(new URL(page.url()).hash, '');
                await page.getByRole('button', { name: 'Verify email', exact: true }).click();
                await page.getByText('Email verified. You can now sign in.', { exact: true }).waitFor();
                await page.getByRole('link', { name: 'Go to login' }).click();
                await login(); await page.waitForURL('**/dashboard');
                await page.locator('.dashboard').waitFor();
                await page.goto(`${process.env.CLIENT_URL}/profile`);
                await page.getByRole('button', { name: 'Edit Profile' }).click();
                await page.getByLabel('City', { exact: true }).fill('Kolkata');
                await page.getByLabel('Date of birth', { exact: true }).fill('2000-01-02');
                await page.getByLabel('User category', { exact: true }).selectOption('Student');
                await page.getByLabel('Learning new skills', { exact: true }).check();
                await page.getByLabel('About me', { exact: true }).fill('My personal workspace');
                await page.getByLabel('Profile picture', { exact: true }).setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/tcAAAAASUVORK5CYII=', 'base64') });
                await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
                await page.getByRole('status').filter({ hasText: 'Profile updated' }).waitFor();
                let stored = await User.findOne({ email }).lean();
                assert.equal(stored.city, 'Kolkata');
                assert.match(stored.profilePicture, /^data:image\/jpeg;base64,/);
                await page.reload();
                await page.getByText('Kolkata', { exact: true }).waitFor();
                assert.ok(await page.locator('#profile-completion').evaluate(el => el.value) > 0);
                assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
                await page.screenshot({ path: `node_modules/.cache/piko-browser/screenshots/profile-${width}-${theme}.png`, fullPage: true });
                await page.getByRole('button', { name: 'Edit Profile' }).click();
                await page.getByLabel('City', { exact: true }).fill('Unsaved city');
                await page.getByRole('button', { name: 'Cancel', exact: true }).click();
                await page.getByText('Kolkata', { exact: true }).waitFor();
                failSave = true;
                await page.getByRole('button', { name: 'Edit Profile' }).click();
                await page.getByLabel('City', { exact: true }).fill('Failed city');
                await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
                await page.getByRole('alert').filter({ hasText: 'Test save failure' }).waitFor();
                stored = await User.findOne({ email }).lean(); assert.equal(stored.city, 'Kolkata');
                failSave = false;
                await page.getByRole('button', { name: 'Cancel', exact: true }).click();
                await page.locator('.navbar').getByRole('button', { name: 'Logout', exact: true }).click();
                await page.getByRole('button', { name: 'Yes, Log Out', exact: true }).click();
                await page.waitForURL('**/login'); await login(); await page.waitForURL('**/dashboard');
                await page.goto(`${process.env.CLIENT_URL}/profile`);
                await page.getByText('Kolkata', { exact: true }).waitFor();
                assert.deepEqual(errors, []);
                console.log(`PASS ${width}px ${theme}: signup, verification, login, optional profile/picture, persistence, cancel, failure, logout/login`);
            } finally { await context.close(); }
        }
    } finally {
        if (browser) await browser.close();
        if (server) await new Promise(resolve => server.close(resolve));
        await mongoose.disconnect();
        if (db) await db.stop();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
