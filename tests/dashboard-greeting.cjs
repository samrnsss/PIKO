// Run: npm run test:dashboard-greeting (start Vite with npm run dev first).
// Requires installed Microsoft Edge and Playwright. Uses the same Playwright
// lookup as dashboard-render.cjs. If neither location exists, install locally:
// npm install --prefix node_modules/.cache/piko-browser playwright
// Optional: DASHBOARD_TEST_URL overrides http://localhost:5173.
// All API responses are fixtures; no backend, account or database is required.
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require('../node_modules/.cache/piko-browser/node_modules/playwright')); }

const base = process.env.DASHBOARD_TEST_URL || 'http://localhost:5173';
let browser;
before(async () => { browser = await chromium.launch({ channel: 'msedge', headless: true }); });
after(async () => { if (browser) await browser.close(); });

async function assertAlignment(page, width) {
    const clock = page.locator('.live-datetime');
    assert.equal(await clock.count(), 1, 'Only one clock should be mounted');
    const c = await clock.boundingBox();
    const g = await page.locator('.mobile-greeting').boundingBox();
    const row = await page.locator('.dashboard-heading').boundingBox();
    assert.ok(c && g && row, 'Clock and greeting must be visible');
    assert.ok(c.y >= 0 && c.y + c.height <= 900, 'Clock must be visible without scrolling');
    assert.ok(c.x >= 0 && c.x + c.width <= width, 'Clock must stay within viewport');
    assert.ok(g.x >= 0 && g.x + g.width <= width && g.y >= 0 && g.y + g.height <= 900,
        'Greeting must stay within viewport');
    assert.ok(Math.abs(c.x + c.width - row.x - row.width) < 2, 'Clock must align right');
    if (width > 600) {
        assert.ok(c.x >= g.x + g.width, 'Desktop clock must sit beside greeting without overlap');
        assert.ok(Math.abs(c.y + c.height / 2 - g.y - g.height / 2) < 2,
            'Desktop greeting and clock must be vertically centered');
    } else {
        assert.ok(c.y >= g.y + g.height, 'Mobile clock must stack below greeting without overlap');
    }
    const dashboard = await page.locator('.dashboard').boundingBox();
    assert.ok(dashboard.y >= c.y + c.height, 'Clock must precede dashboard cards');
}

for (const width of [1440, 390]) {
    for (const theme of ['light', 'dark']) {
        for (const hour of [12, 18]) {
            test(`${width}px ${theme}: automatic ${hour}:00 greeting transition and clock alignment`, { timeout: 30000 }, async () => {
                const context = await browser.newContext({
                    viewport: { width, height: 900 }, timezoneId: 'Asia/Kolkata',
                });
                try {
                    const page = await context.newPage();
                    const errors = [];
                    page.on('pageerror', error => errors.push(error.message));
                    await page.addInitScript(value => localStorage.setItem('theme', value), theme);
                    await page.route('**/api/**', route => {
                        const req = route.request();
                        const resource = new URL(req.url()).pathname.split('/').pop();
                        // Fail closed: unexpected API calls never reach a real backend.
                        if (req.method() !== 'GET' || !['me', 'tasks', 'goals', 'habits', 'topics', 'projects', 'notes'].includes(resource)) {
                            errors.push(`Unexpected API request: ${req.method()} ${resource}`);
                            return route.abort();
                        }
                        return route.fulfill({ json: resource === 'me' ? {
                            user: { id: 'greeting-test', name: 'Dashboard Test', email: 'test@example.test' },
                        } : [] });
                    });
                    const time = new Date(`2026-11-25T${String(hour - 1).padStart(2, '0')}:59:58+05:30`);
                    await page.clock.install({ time });
                    await page.clock.pauseAt(time);
                    await page.goto(base);
                    const greeting = page.locator('.mobile-greeting h1');
                    await greeting.waitFor();
                    const before = hour === 12 ? 'Good morning' : 'Good afternoon';
                    const after = hour === 12 ? 'Good afternoon' : 'Good evening';
                    assert.equal(await greeting.innerText(), `${before}, Dashboard Test`);
                    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
                    await assertAlignment(page, width);
                    const clock = page.locator('.live-datetime h2');
                    const oldTime = await clock.innerText();
                    await page.evaluate(() => { window.greetingVerificationMarker = 'same-document'; });
                    // Advance the browser clock across the boundary; do not reload or navigate.
                    await page.clock.runFor(3000);
                    assert.equal(await greeting.innerText(), `${after}, Dashboard Test`);
                    assert.notEqual(await clock.innerText(), oldTime, 'Clock must continue ticking');
                    assert.match(await clock.innerText(), hour === 12 ? /^12:00:01/ : /^06:00:01/);
                    assert.equal(await page.evaluate(() => window.greetingVerificationMarker), 'same-document',
                        'Transition must happen in the same document without refreshing');
                    assert.equal(await page.locator('.live-datetime p').innerText(), 'Wednesday, 25 November 2026');
                    await assertAlignment(page, width);
                    assert.deepEqual(errors, [], 'No browser rendering errors or unexpected API calls');
                } finally {
                    await context.close();
                }
            });
        }
    }
}
