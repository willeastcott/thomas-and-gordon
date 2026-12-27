import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const portrait = { width: 393, height: 852 };
    const landscape = { width: 852, height: 393 };
    const page = await browser.newPage({ viewport: portrait, deviceScaleFactor: 3, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const size = () => page.locator('canvas').evaluate(canvas => [canvas.width, canvas.height]);
    for (const [query, expected, mode] of [
        ['?benchmark', [786, 442], 'Optimised'],
        ['?benchmark=landscape&fullScenery', [1398, 786], 'Original'],
        ['?benchmark&soak', [786, 442], 'Shared depth']
    ]) {
        const sustained = query.includes('soak');
        const count = sustained ? 40 : 10;
        await page.goto(server.resolvedUrls.local[0] + query);
        await page.getByRole('button', { name: 'Run benchmark' }).click();
        await page.waitForSelector('#stage[data-story="ready"]');
        assert.deepEqual(await size(), expected);
        await page.setViewportSize(landscape);
        await page.getByText(new RegExp('[0-9.]+ fps · Express · 4/' + count)).waitFor();
        assert.deepEqual(await size(), expected);
        await page.setViewportSize(portrait);
        const dialog = page.locator('#playback-stats[open]');
        await dialog.waitFor({ timeout: sustained ? 160000 : 60000 });
        assert.equal(await dialog.locator('strong').innerText(), mode);
        assert.equal(await dialog.locator('span').innerText(), expected.join('×'));
        const rows = await dialog.locator('tbody tr').evaluateAll(rows =>
            rows.map(row => [...row.cells].slice(1).map(cell => Number(cell.textContent))));
        assert.equal(rows.length, sustained ? 8 : 6);
        if (sustained) {
            assert.deepEqual((await dialog.locator('tbody th').allTextContents()).slice(1, 3), ['First 2', 'Last 2']);
            for (const [seconds, fps, p95] of rows.slice(1, 3)) {
                assert(seconds > 20 && seconds <= 28.1 && fps > 0 && p95 > 0);
            }
        }
        for (const [seconds, fps, p95] of rows.slice(-5)) {
            const pair = seconds / (sustained ? 4 : 1);
            assert(pair > 4 && pair <= 5.7 && fps > 0 && p95 > 0);
        }
        assert(await page.locator('audio').evaluate(audio => audio.paused && !audio.currentTime));
        console.log(await dialog.innerText());
        await dialog.getByRole('button', { name: 'Done' }).click();
        await page.getByRole('button', { name: 'Run again' }).click();
        await page.getByText('Knapford · 1/' + count).waitFor();
    }
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    await server.close();
}
