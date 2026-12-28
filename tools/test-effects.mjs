import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { effectPlan, effectReport } from '../src/effect-benchmark.js';

// Give each configuration a distinct frame interval. Warm-up draws should
// never influence any result, including the first half and P95.
const plan = effectPlan();
assert.equal(plan.length, 68);
for (let round = 0; round < 4; round++) {
    for (let mode = 0; mode < 4; mode++) {
        const clips = plan.filter(s => s.round === round && s.mode === mode);
        assert.equal(new Set(clips.map(s => s.time)).size, 4);
    }
    const position = plan.filter(s => s.round >= 0 && s.name === 'Knapford')
        .filter((_, i) => i % 4 === round);
    assert.equal(new Set(position.map(s => s.mode)).size, 4);
}
const samples = plan.map(s => [s.round < 0 ? 500 : 10 * (s.mode + 1)]);
effectReport((mode, size, columns, rows) => {
    assert.equal(rows.length, 8);
    for (const row of rows.slice(0, -1)) assert.deepEqual(row.slice(1), ['100.0', '50.0', '33.3', '25.0']);
    assert.deepEqual(rows.at(-1), ['P95 ms', '10.0', '20.0', '30.0', '40.0']);
}, 'test', plan, samples);

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const portrait = { width: 393, height: 695 };
    const page = await browser.newPage({ viewport: portrait, deviceScaleFactor: 3, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(server.resolvedUrls.local[0] + '?benchmark=effects');
    await page.waitForSelector('#stage[data-story="ready"]', { timeout: 90000 });
    await page.evaluate(async () => {
        const { app, frame } = await import('/src/engine.js');
        const steam = frame.getEffect('steam');
        window.passes = {};
        window.settings = () => {
            const pass = frame.renderPassCamera;
            return [pass.hasEffectPasses(frame.dof), pass.rt.samples, pass.hasEffectPasses(steam)];
        };
        app.on('postrender', () => {
            const label = document.querySelector('#frame-rate').textContent;
            const key = label.split(' · ')[1];
            if (key) window.passes[key] = window.settings();
        });
    });
    await page.getByRole('button', { name: 'Run benchmark' }).click();
    await page.getByText('No DOF · Coupling · 2/68').waitFor();
    await page.setViewportSize({ width: 852, height: 393 });
    await page.getByText('All on · Knapford · 1/68').waitFor();
    await page.setViewportSize(portrait);
    const dialog = page.locator('#playback-stats[open]');
    await dialog.waitFor({ timeout: 220000 });
    assert.equal(await dialog.locator('span').innerText(), '590×1043');
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight));
    const cells = await dialog.locator('td').allTextContents();
    assert.equal(cells.length, 32);
    assert(cells.every(v => Number(v) > 0));
    assert.deepEqual(await page.evaluate(() => window.passes), {
        'All on': [true, 4, true],
        'No DOF': [false, 4, true],
        'No MSAA': [true, 1, true],
        'No steam': [true, 4, false]
    });
    assert.deepEqual(await page.evaluate(() => window.settings()), [true, 4, true]);
    assert(await page.locator('audio').evaluate(audio => audio.paused && !audio.currentTime));
    console.log(await dialog.innerText());
    await dialog.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Run again' }).click();
    await page.getByText('All on · Knapford · 1/68').waitFor();
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    await server.close();
}
