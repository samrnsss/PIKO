// Run: node tests/dashboard-render.cjs
// Requires Playwright (or the local ignored node_modules/.cache/piko-browser install)
// and installed Edge. Start Vite first. No requests reach the backend/database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require('../node_modules/.cache/piko-browser/node_modules/playwright')); }

const base = process.env.DASHBOARD_TEST_URL || 'http://localhost:5173';
const output = path.resolve(__dirname, '../node_modules/.cache/piko-browser/screenshots');
const user = { id: 'dashboard-render-test', name: 'Dashboard Test', email: 'dashboard@example.test' };
const date = new Date();
const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const fixtures = {
    tasks: [
        { _id: 'task-1', text: 'Dashboard test task', dueDate: today, priority: 'High', completed: false },
        { _id: 'task-2', text: 'Completed test task', dueDate: today, priority: 'Low', completed: true },
    ],
    goals: [{ _id: 'goal-1', text: 'Dashboard test goal', dueDate: today, completed: false }],
    habits: [{ _id: 'habit-1', name: 'Test habit', completed: true }],
    topics: [{ _id: 'topic-1', name: 'Test topic', completed: true }],
    projects: [{ _id: 'project-1', name: 'Test project', status: 'In Progress', completed: false }],
    notes: [],
};

(async () => {
    fs.mkdirSync(output, { recursive: true });
    const browser = await chromium.launch({ channel: 'msedge', headless: true });
    try {
        for (const width of [1440, 850, 768, 390]) {
            for (const theme of ['light', 'dark']) {
                for (const mode of ['empty', 'populated']) {
                    const context = await browser.newContext({ viewport: { width, height: 1000 } });
                    const page = await context.newPage();
                    const errors = [];
                    const loaded = new Set();
                    page.on('pageerror', error => errors.push(error.message));
                    await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
                    await page.route('**/api/**', async route => {
                        const resource = new URL(route.request().url()).pathname.split('/').pop();
                        assert.equal(route.request().method(), 'GET');
                        if (resource === 'me') return route.fulfill({ json: { user } });
                        loaded.add(resource);
                        return route.fulfill({ json: mode === 'empty' ? [] : fixtures[resource] || [] });
                    });
                    await page.goto(base);
                    await page.locator('.live-datetime').waitFor();
                    await page.waitForFunction(() => document.querySelectorAll('.calendar-day').length === 42);
                    if (mode === 'populated') await page.locator('.recent-task').first().waitFor();
                    assert.equal(await page.locator('.dashboard').count(), 1);
                    assert.equal(await page.locator('.dashboard-overview > .card').count(), 5);
                    if (width <= 768) {
                        const overview = await page.locator('.dashboard-overview').boundingBox();
                        for (const section of await page.locator('.dashboard-overview > *').all()) {
                            const box = await section.boundingBox();
                            assert.ok(Math.abs(box.width - overview.width) < 1, 'Mobile section must span the full overview width');
                        }
                    }
                    for (const selector of ['.progress-card', '.task-overview-card', '.goal-progress-card',
                        '.project-status-card', '.recent-tasks', '.todays-focus', '.activity-section',
                        '.deadlines-card', '.calendar-card', '.agenda-card', '.live-datetime']) {
                        const element = page.locator(selector);
                        assert.equal(await element.isVisible(), true, `${selector} invisible`);
                        const box = await element.boundingBox();
                        assert.ok(box.width > 0 && box.height > 0 && box.x >= 0 && box.x + box.width <= width + 1,
                            `${selector} outside viewport horizontally at ${width}`);
                    }
                    assert.equal(await page.locator('.activity-days .activity-square').count(), 365);
                    if (mode === 'empty') {
                        assert.deepEqual(await page.locator('.dashboard-overview > .card h2').allTextContents(), ['0', '0', '0', '0', '0']);
                        assert.ok((await page.locator('.recent-tasks').innerText()).includes('No tasks yet'));
                        assert.ok((await page.locator('.deadlines-card').innerText()).includes('No important deadlines'));
                        assert.ok((await page.locator('.agenda-card').innerText()).includes('Nothing planned'));
                        assert.deepEqual(await page.locator('.progress-label span:last-child').allTextContents(), ['0%', '0%', '0%', '0%']);
                    } else {
                        assert.deepEqual(await page.locator('.dashboard-overview > .card h2').allTextContents(), ['1', '1', '1', '1', '1']);
                        assert.equal(await page.locator('.progress-label span:last-child').first().innerText(), '50%');
                        assert.ok((await page.locator('.deadlines-card').innerText()).includes('Dashboard test task'));
                    }
                    const colors = await page.evaluate(() => {
                        const root = document.documentElement;
                        const clock = document.querySelector('.live-datetime');
                        return { theme: root.dataset.theme, text: getComputedStyle(clock).color,
                            background: getComputedStyle(clock).backgroundColor,
                            noPageOverflow: root.scrollWidth <= innerWidth + 1 };
                    });
                    assert.equal(colors.theme, theme);
                    assert.notEqual(colors.text, colors.background);
                    assert.equal(colors.noPageOverflow, true);
                    assert.deepEqual(errors, []);
                    assert.equal(loaded.size, 6);
                    if ([1440, 390].includes(width) && mode === 'empty') {
                        await page.screenshot({ path: path.join(output, `${theme}-${width}-empty.png`), fullPage: true });
                    }
                    const oldMonth = await page.locator('.calendar-header h2').innerText();
                    await page.getByRole('button', { name: 'Next month', exact: true }).click();
                    assert.notEqual(await page.locator('.calendar-header h2').innerText(), oldMonth);
                    await page.getByRole('button', { name: 'Today', exact: true }).click();
                    assert.equal(await page.locator('.calendar-header h2').innerText(), oldMonth);
                    await page.getByRole('button', { name: theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode' }).click();
                    assert.equal(await page.locator('html').getAttribute('data-theme'), theme === 'light' ? 'dark' : 'light');
                    assert.equal(await page.locator('.dashboard').isVisible(), true);
                    console.log(`PASS ${width}px ${theme} ${mode}: overview, activity, deadlines, calendar, clock, theme toggle`);
                    await context.close();
                }
            }
        }
        // Exercise login -> protected route and failed resource loads without touching a real account.
        const page = await browser.newPage();
        let loggedIn = false;
        await page.route('**/api/**', route => {
            const url = new URL(route.request().url()).pathname;
            if (url.endsWith('/login')) { loggedIn = true; return route.fulfill({ json: { user } }); }
            if (url.endsWith('/me')) return route.fulfill({ status: loggedIn ? 200 : 401, json: loggedIn ? { user } : { message: 'Sign in' } });
            return route.fulfill({ status: 503, json: { message: 'Test API unavailable' } });
        });
        await page.goto(`${base}/dashboard`);
        await page.waitForURL('**/login');
        await page.locator('input[type=email]').fill('dashboard@example.test');
        await page.locator('input[type=password]').fill('test-fixture-only');
        await page.getByRole('button', { name: 'Login', exact: true }).click();
        await page.locator('.live-datetime').waitFor();
        assert.equal(await page.locator('.dashboard-overview > .card').count(), 5);
        assert.equal(await page.locator('.activity-section').isVisible(), true);
        assert.equal(await page.locator('[role=alert]').innerText(), 'Test API unavailable');
        console.log('PASS login -> dashboard with failed resource API: layout and error message remain visible');
        console.log(`Screenshots: ${output}`);
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
