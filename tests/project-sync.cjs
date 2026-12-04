// Run with Vite running: node tests/project-sync.cjs
// Uses real Express routes and a disposable MongoDB, never .env or the development DB.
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
let verificationToken;
require('../server/node_modules/nodemailer').createTransport = () => ({ sendMail: async mail => {
    verificationToken = /#token=([a-f0-9]{64})/.exec(mail.text)[1];
} });
const { createApp } = require('../server/app');
const Project = require('../server/models/Project');

(async () => {
    let db, server, browser;
    try {
        const dbName = `piko_project_test_${randomBytes(8).toString('hex')}`;
        db = await MongoMemoryServer.create({
            binary: { downloadDir: path.resolve(__dirname, '../server/node_modules/.cache/mongodb-binaries') },
            instance: { dbName, ip: '127.0.0.1' },
        });
        await mongoose.connect(db.getUri(dbName));
        assert.match(mongoose.connection.name, /^piko_project_test_/);
        server = createApp().listen(0, '127.0.0.1');
        await new Promise(resolve => server.once('listening', resolve));
        const api = `http://127.0.0.1:${server.address().port}`;
        const signup = await fetch(`${api}/api/auth/signup`, {
            method: 'POST', headers: { Origin: process.env.CLIENT_URL, 'Content-Type': 'application/json', 'X-PIKO-CSRF': '1' },
            body: JSON.stringify({ name: 'Project Test', email: 'project@example.test', password: 'disposable-test-password', confirmPassword: 'disposable-test-password', contactNumber: '+919876543210' }),
        });
        assert.equal(signup.status, 201);
        const headers = { Origin: process.env.CLIENT_URL, 'Content-Type': 'application/json', 'X-PIKO-CSRF': '1' };
        assert.equal((await fetch(`${api}/api/auth/verify-email`, { method: 'POST', headers, body: JSON.stringify({ token: verificationToken }) })).status, 200);
        const login = await fetch(`${api}/api/auth/login`, { method: 'POST', headers, body: JSON.stringify({ email: 'project@example.test', password: 'disposable-test-password' }) });
        assert.equal(login.status, 200);
        const cookie = login.headers.get('set-cookie').split(';')[0];
        browser = await chromium.launch({ channel: 'msedge', headless: true });
        const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
        let failUpdate = false, projectGets = 0;
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/api/**', async route => {
            const req = route.request();
            const pathname = new URL(req.url()).pathname;
            if (pathname === '/api/projects' && req.method() === 'GET') projectGets++;
            if (failUpdate && req.method() === 'PUT') return route.fulfill({ status: 503, json: { message: 'Test update failure' } });
            const response = await fetch(`${api}${pathname}`, {
                method: req.method(),
                headers: { Origin: process.env.CLIENT_URL, Cookie: cookie, 'Content-Type': 'application/json', 'X-PIKO-CSRF': '1' },
                body: ['GET', 'HEAD'].includes(req.method()) ? undefined : req.postData(),
            });
            await route.fulfill({ status: response.status, contentType: 'application/json', body: await response.text() });
        });
        const navigate = name => page.locator('.sidebar').getByRole('link', { name, exact: true }).click();
        const checkDashboard = async (active, completed) => {
            await navigate('Dashboard');
            await page.waitForFunction(({ active, completed }) => {
                const card = [...document.querySelectorAll('.card')].find(el => el.querySelector('h3')?.textContent === 'Projects');
                const row = [...document.querySelectorAll('.project-status')].find(el => el.querySelector('span')?.textContent === 'Completed');
                const progress = [...document.querySelectorAll('.project-status')].find(el => el.querySelector('span')?.textContent === 'In Progress');
                return card?.querySelector('h2').textContent === String(active) && row?.querySelector('strong').textContent === String(completed)
                    && progress?.querySelector('strong').textContent === String(active);
            }, { active, completed });
        };
        const saved = async (status, completed) => {
            await page.waitForFunction(({ status, completed }) => {
                const item = document.querySelector('.project-item');
                return item?.querySelector('select').value === status && item?.querySelector('input[type=checkbox]').checked === completed;
            }, { status, completed });
            const record = await Project.findOne({ name: 'Disposable sync project' }).lean();
            assert.equal(record.status, status);
            assert.equal(record.completed, completed);
        };
        await page.goto(`${process.env.CLIENT_URL}/projects`);
        await page.getByPlaceholder('Add a new project...').fill('Disposable sync project');
        await page.getByRole('button', { name: 'Add Project', exact: true }).click();
        await page.locator('.project-item select').selectOption('In Progress');
        await saved('In Progress', false);
        await checkDashboard(1, 0);
        const initialGets = projectGets;
        await navigate('Projects');
        await page.locator('.project-item input[type=checkbox]').click();
        await saved('Completed', true);
        await checkDashboard(0, 1);
        assert.equal(projectGets, initialGets, 'Navigation must use updated shared state, not a refetch');
        await page.reload();
        await checkDashboard(0, 1);
        assert.ok(projectGets > initialGets, 'Refresh must reload persisted data');
        console.log('PASS checkbox completion: shared Dashboard counts and MongoDB persistence after refresh');

        await navigate('Projects');
        await page.locator('.project-item input[type=checkbox]').click();
        await saved('In Progress', false);
        await page.locator('.project-item select').selectOption('Completed');
        await saved('Completed', true);
        await checkDashboard(0, 1);
        await navigate('Projects');
        await page.locator('.project-item select').selectOption('In Progress');
        await saved('In Progress', false);
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await page.locator('.project-edit-form select').selectOption('Completed');
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        await page.locator('.project-edit-form').waitFor({ state: 'detached' });
        await saved('Completed', true);
        await checkDashboard(0, 1);
        console.log('PASS dropdown, edit form, and reopening keep status and completion consistent');

        await navigate('Projects');
        await page.locator('.project-item select').selectOption('In Progress');
        await saved('In Progress', false);
        const activity = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith('piko_activity_'))));
        failUpdate = true;
        await page.locator('.project-item input[type=checkbox]').click();
        await page.getByRole('alert').waitFor();
        assert.equal(await page.locator('.project-item input[type=checkbox]').isChecked(), false);
        await saved('In Progress', false);
        assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith('piko_activity_')))), activity);
        await checkDashboard(1, 0);
        await page.reload();
        await checkDashboard(1, 0);
        console.log('PASS failed update: checkbox, Dashboard, activity and database unchanged, including after refresh');
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        if (server) await new Promise(resolve => server.close(resolve));
        await mongoose.disconnect();
        if (db) await db.stop();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
