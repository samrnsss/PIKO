// Run with Vite running: node --test tests/landing.cjs
// Edge + Playwright; all API calls mocked, no real accounts or database changes.
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require('../node_modules/.cache/piko-browser/node_modules/playwright')); }
const base = process.env.DASHBOARD_TEST_URL || 'http://localhost:5173';
let browser;
before(async () => { browser = await chromium.launch({ channel: 'msedge', headless: true }); });
after(async () => { await browser?.close(); });
const user = { id: 'landing-test', name: 'Landing Test', email: 'test@example.test' };

for (const width of [1440, 768, 390, 320]) for (const theme of ['light', 'dark']) {
    test(`public landing ${width}px ${theme}`, async () => {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        try {
            const page = await context.newPage();
            const calls = [], errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.addInitScript(value => localStorage.setItem('theme', value), theme);
            await page.route('**/api/**', route => {
                calls.push(new URL(route.request().url()).pathname);
                return route.fulfill({ status: 401, json: { message: 'Sign in' } });
            });
            await page.goto(base);
            await page.locator('.landing-page').waitFor();
            assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
            assert.equal(await page.locator('.landing-feature').count(), 7);
            assert.equal(await page.locator('.landing-preview').isVisible(), true);
            assert.ok(calls.every(path => path === '/api/auth/me'), 'Public page must not request private resources');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow');
            for (const selector of ['.landing-nav', '.landing-nav-actions', '.landing-preview', '.landing-final']) {
                const box = await page.locator(selector).boundingBox();
                assert.ok(box.x >= 0 && box.x + box.width <= width, `${selector} within viewport`);
            }
            await page.getByRole('button', { name: theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode' }).click();
            assert.equal(await page.locator('html').getAttribute('data-theme'), theme === 'light' ? 'dark' : 'light');
            await page.getByRole('button', { name: theme === 'light' ? 'Switch to light mode' : 'Switch to dark mode' }).click();
            await page.getByRole('link', { name: 'Explore PIKO' }).click();
            assert.equal(new URL(page.url()).hash, '#features');
            await page.screenshot({ path: `node_modules/.cache/piko-browser/screenshots/landing-${width}-${theme}.png`, fullPage: true });
            await page.locator('.landing-nav').getByRole('link', { name: 'Log In', exact: true }).click();
            await page.waitForURL('**/login');
            await page.getByRole('heading', { name: 'Welcome back to PIKO' }).waitFor();
            await page.goto(base);
            await page.locator('.landing-nav').getByRole('link', { name: 'Get Started' }).click();
            await page.waitForURL('**/signup');
            await page.getByRole('heading', { name: 'Create your PIKO account' }).waitFor();
            await page.goto(`${base}/dashboard`);
            await page.waitForURL('**/login');
            assert.equal(await page.locator('.dashboard').count(), 0);
            assert.deepEqual(errors, []);
        } finally { await context.close(); }
    });
}

test('session restoration, login redirect and signup verification notice', async () => {
    const context = await browser.newContext();
    try {
        const page = await context.newPage();
        let signedIn = true, releaseSession;
        let delayed = true;
        await page.route('**/api/**', async route => {
            const resource = new URL(route.request().url()).pathname.split('/').pop();
            if (resource === 'me') {
                if (delayed) await new Promise(resolve => { releaseSession = resolve; });
                return route.fulfill({ status: signedIn ? 200 : 401, json: signedIn ? { user } : { message: 'Sign in' } });
            }
            if (resource === 'signup') return route.fulfill({ json: { verificationRequired: true } });
            if (resource === 'login') {
                signedIn = true;
                return route.fulfill({ json: { user } });
            }
            return route.fulfill({ json: [] });
        });
        await page.goto(base);
        await page.getByRole('status').waitFor();
        assert.equal(await page.locator('.landing-page').count(), 0, 'No landing flash while restoring session');
        delayed = false;
        releaseSession();
        await page.waitForURL('**/dashboard');
        await page.locator('.dashboard').waitFor();
        await page.reload();
        await page.locator('.dashboard').waitFor();
        for (const route of ['login', 'signup']) {
            signedIn = false;
            await page.goto(`${base}/${route}`);
            if (route === 'signup') {
                await page.getByPlaceholder('Enter your name').fill('Test User');
                await page.getByLabel('Contact number', { exact: true }).fill('+919876543210');
                await page.getByPlaceholder('Confirm your password').fill('long-test-password');
            }
            await page.getByPlaceholder('Enter your email').fill('test@example.test');
            await page.locator('input[type=password]').first().fill('long-test-password');
            await page.getByRole('button', { name: route === 'login' ? 'Login' : 'Create Account', exact: true }).click();
            if (route === 'signup') {
                await page.getByRole('heading', { name: 'Check your inbox' }).waitFor();
                assert.equal(await page.locator('.dashboard').count(), 0);
            } else {
                await page.waitForURL('**/dashboard');
                await page.locator('.dashboard').waitFor();
            }
        }
    } finally { await context.close(); }
});
