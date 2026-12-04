// Start Vite first. Uses Edge and mocked APIs; never touches a real session/database.
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require('../node_modules/.cache/piko-browser/node_modules/playwright')); }
let browser;
before(async () => { browser = await chromium.launch({ channel: 'msedge', headless: true }); });
after(async () => { await browser?.close(); });
for (const width of [1440, 390]) for (const theme of ['light', 'dark']) {
    test(`logout confirmation ${width}px ${theme}`, { timeout: 30000 }, async () => {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        try {
            const page = await context.newPage();
            let requests = 0, release;
            await page.addInitScript(value => localStorage.setItem('theme', value), theme);
            await page.route('**/api/**', async route => {
                if (route.request().url().endsWith('/logout')) {
                    requests++;
                    const status = await new Promise(resolve => { release = resolve; });
                    return route.fulfill({ status, json: { message: status === 200 ? 'Logged out' : 'Test server unavailable' } });
                }
                return route.fulfill({ json: route.request().url().endsWith('/me') ? {
                    user: { id: 'logout-test', name: 'Test User', email: 'test@example.test' },
                } : [] });
            });
            await page.goto(process.env.DASHBOARD_TEST_URL || 'http://localhost:5173');
            const trigger = page.getByRole('button', { name: 'Logout', exact: true });
            const dialog = page.getByRole('dialog', { name: 'Sign out of PIKO?' });
            const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
            const confirm = dialog.getByRole('button', { name: 'Yes, Log Out', exact: true });
            await trigger.click();
            assert.equal(requests, 0);
            assert.equal(await cancel.evaluate(el => el === document.activeElement), true);
            await page.keyboard.press('Shift+Tab');
            assert.equal(await confirm.evaluate(el => el === document.activeElement), true);
            await page.keyboard.press('Tab');
            assert.equal(await cancel.evaluate(el => el === document.activeElement), true);
            const box = await dialog.boundingBox();
            assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= 900);
            await cancel.click();
            assert.equal(await dialog.count(), 0);
            assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
            await trigger.click();
            await page.keyboard.press('Escape');
            assert.equal(await dialog.count(), 0);
            await trigger.click();
            await page.mouse.click(2, 2);
            assert.equal(await dialog.count(), 0);
            assert.equal(requests, 0, 'Dismissal must not call logout');
            assert.equal(await page.locator('.dashboard').isVisible(), true);

            await trigger.click();
            const firstRequest = page.waitForRequest('**/auth/logout');
            await confirm.click();
            await firstRequest;
            const busy = dialog.getByRole('button', { name: 'Logging out…' });
            assert.equal(await busy.isDisabled(), true);
            assert.equal(await cancel.isDisabled(), true);
            // Attempt repeated activation while the server has not responded.
            await busy.evaluate(el => { el.click(); el.click(); });
            await page.keyboard.press('Enter');
            assert.equal(requests, 1);
            assert.equal(await page.locator('.dashboard').isVisible(), true);
            release(503);
            await dialog.getByRole('alert').waitFor();
            assert.match(await dialog.getByRole('alert').innerText(), /Logout failed/);
            assert.equal(await page.locator('.dashboard').isVisible(), true);
            assert.ok(!page.url().endsWith('/login'));
            assert.equal(await confirm.isEnabled(), true);

            const retry = page.waitForRequest('**/auth/logout');
            await confirm.click();
            await retry;
            assert.equal(requests, 2);
            release(200);
            await page.waitForURL('**/login');
            assert.equal(await page.getByRole('button', { name: 'Login', exact: true }).isVisible(), true);
        } finally { await context.close(); }
    });
}
