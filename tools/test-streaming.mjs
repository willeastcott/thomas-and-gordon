import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// Exercise the actual preload link and bundled player. Hold the second
// download independently of Chrome's bandwidth or the machine's speed.
// Pause a gzip response at exactly half of the decoded intro. A transfer
// without Content-Length still needs an accurate progress bar.
const resumeIntro = Promise.withResolvers();
const compressedIntro = {
    name: 'compressed-intro',
    configurePreviewServer(server) {
        server.middlewares.use('/media/intro.glb', async (req, res) => {
            const model = readFileSync('dist/media/intro.glb');
            res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Encoding': 'gzip' });
            const gzip = createGzip();
            gzip.pipe(res);
            gzip.write(model.subarray(0, model.length / 2));
            gzip.flush();
            await resumeIntro.promise;
            gzip.end(model.subarray(model.length / 2));
        });
    }
};
const server = await preview({
    base: './', preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error', plugins: [compressedIntro]
});
let browser;
try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    const requests = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('request', (req) => requests.push(new URL(req.url()).pathname));
    const first = Promise.withResolvers(), second = Promise.withResolvers();
    let attempts = 0;
    await page.route('**/media/railway.glb?*', async (route) => {
        if (++attempts === 1) {
            await first.promise;
            await route.fulfill({ status: 503 });
        } else {
            await second.promise;
            await route.continue();
        }
    });
    const audio = page.locator('audio');
    const state = () => audio.evaluate((el) => [el.paused, el.currentTime]);
    const seek = (t) => page.locator('#seek').evaluate((slider, t) => {
        slider.value = t;
        slider.dispatchEvent(new Event('input'));
    }, t);
    const playing = (t) => page.waitForFunction((t) => {
        const el = document.querySelector('audio');
        return !el.paused && el.currentTime > t;
    }, t);
    await page.goto(server.resolvedUrls.local[0] + '?renderer=webgl2', { waitUntil: 'domcontentloaded' });
    // The intro download accounts for 8–66% of opening preparation.
    await page.waitForFunction(() => document.querySelector('#progress').value === 37);
    resumeIntro.resolve();
    await page.waitForSelector('#start:enabled');
    await audio.evaluate((el) => { el.muted = true; });
    await page.locator('#start').click();
    await playing(0.1);
    assert.equal(attempts, 1);
    assert.equal(await page.locator('#stage').getAttribute('data-story'), 'loading');
    assert(await page.locator('#poster').isHidden());
    for (const t of [16, 25]) {
        await seek(t);
        await playing(t + 0.1);
        assert(await page.locator('#buffer').isHidden());
    }
    console.log('Played all three opening sets with the story model withheld.');

    await seek(201);
    await page.waitForSelector('#buffer');
    assert.deepEqual(await state(), [true, 201]);
    await page.keyboard.press('k'); // cancel automatic resume
    await seek(17);
    assert.deepEqual(await state(), [true, 17]);
    await page.keyboard.press('k');
    await seek(31.4);
    await page.waitForSelector('#buffer');
    assert.deepEqual(await state(), [true, 31.64]);
    await seek(12);
    await playing(12.1);
    console.log('Seeking, pausing during a wait, the 31.64 s boundary and returning to the intro passed.');

    await seek(84);
    first.resolve();
    await page.waitForSelector('#stage[data-story="failed"]');
    assert.match(await page.locator('#buffer').innerText(), /retry/);
    await page.keyboard.press('k');
    await page.waitForSelector('#stage[data-story="loading"]');
    assert.deepEqual(await state(), [true, 84]);
    second.resolve();
    await page.waitForSelector('#stage[data-story="ready"]');
    await playing(84.1);
    assert(await page.locator('#buffer').isHidden());
    await seek(3);
    await playing(3.1);
    await seek(31.4);
    await playing(31.85);
    assert.equal(await page.locator('#film').evaluate((el) => el.getContext('webgl2').getError()), 0);
    assert.equal(attempts, 2);
    // Both face rigs ride with the engines, including when the story retries.
    assert.deepEqual(requests.filter((path) => path.endsWith('.glb')).map((path) => path.split('/').pop()),
        ['intro.glb', 'railway.glb', 'railway.glb']);
    for (const file of ['scenery-probes.webp', 'basis.wasm.js', 'basis.wasm.wasm']) {
        assert.equal(requests.filter((path) => path.endsWith('/' + file)).length, 1, file);
    }
    assert.deepEqual(errors, []);
    console.log('Retried only the failed download, resumed at the requested time and crossed into the story.');
} finally {
    resumeIntro.resolve();
    await browser?.close();
    await server.close();
}
