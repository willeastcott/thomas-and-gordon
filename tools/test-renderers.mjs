import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, devices } from 'playwright-core';
import sharp from 'sharp';
import { preview } from 'vite';

// Use the deployed bundle. Require a real WebGPU device for the comparison
// so an automatic fallback can never appear as a successful WebGPU run.
const benchmark = process.argv.includes('--benchmark');
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
const errors = [];
const captures = new Map();
const directory = '.work/renderers';
mkdirSync(directory, { recursive: true });

async function open(query, expected, fallback = false) {
    const page = await browser.newPage({ viewport: benchmark ? { width: 1398, height: 786 } : { width: 960, height: 540 } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
        if (m.type() === 'error' || /validation error|invalid shader|GPUError/i.test(m.text())) errors.push(m.text());
    });
    await page.addInitScript(fallback => {
        // Keep weather and scenery deterministic across the two devices.
        let seed = 1984;
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        if (fallback) {
            Object.defineProperty(navigator.gpu, 'requestAdapter', { value: async () => {
                window.triedAdapter = true;
                return null;
            } });
        }
    }, fallback);
    await page.goto(server.resolvedUrls.local[0] + query);
    await page.waitForSelector('#film[data-renderer]', { state: 'attached', timeout: 60000 });
    assert.equal(await page.locator('#film').getAttribute('data-renderer'), expected);
    if (fallback) assert(await page.evaluate(() => window.triedAdapter));
    await page.waitForSelector('#stage[data-story="ready"]', { timeout: 90000 });
    return page;
}

async function compare(page, name) {
    await page.addStyleTag({ content: '#stage > :not(canvas,#grade) {display:none!important}' });
    await page.evaluate(() => {
        const audio = document.querySelector('audio');
        audio.muted = true;
        document.querySelector('#start').click();
        audio.pause();
        window.pose = 0;
        Object.defineProperty(audio, 'currentTime', { get: () => window.pose });
    });
    for (const [width, height, times] of [
        [960, 540, [6, 18, 33, 46, 100, 180, 203, 248, 277, 317, 341]],
        [393, 695, [46, 203, 248, 341, 6]]
    ]) {
        await page.setViewportSize({ width, height });
        for (const time of times) {
            await page.evaluate(async t => {
                window.pose = t;
                for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame);
            }, time);
            const key = width + '-' + time;
            const png = await page.locator('#film').screenshot({ path: directory + '/' + name + '-' + key + '.png' });
            const pixels = await sharp(png).removeAlpha().raw().toBuffer();
            if (captures.has(key)) {
                const reference = captures.get(key);
                assert.equal(pixels.length, reference.length);
                let error = 0;
                for (let i = 0; i < pixels.length; i++) error += Math.abs(pixels[i] - reference[i]);
                const mean = error / pixels.length;
                console.log(key, 'mean RGB error', mean.toFixed(2));
                // Allow different sample positions and shadow filtering.
                if (mean > 5) errors.push(key + ' mean RGB error ' + mean);
            } else captures.set(key, pixels);
        }
    }
    await page.close();
}

// Use the player's own timing and controls. Record the first run separately
// so stalls on first use remain visible alongside steady playback.
async function measure(renderer, expected) {
    const page = await open('?benchmark=landscape&renderer=' + renderer, expected);
    for (const run of ['First', 'Repeat']) {
        await page.locator('#start').click();
        const dialog = page.locator('#playback-stats[open]');
        await dialog.waitFor({ timeout: 90000 });
        assert.equal(await dialog.locator('form span').innerText(), '1398×786');
        console.log(run, expected, '\n' + await dialog.locator('table').innerText());
        await dialog.getByRole('button').click();
    }
    await page.close();
}

async function checkUniformWrites() {
    // Exercise the iOS upload path on Chrome's real WebGPU device. Recreate
    // the reported failure if the renderer tries to map a staging buffer.
    const page = await browser.newPage(devices['iPhone 14 Pro']);
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
        window.stagingMaps = 0;
        const getRange = GPUBuffer.prototype.getMappedRange;
        GPUBuffer.prototype.getMappedRange = function (...args) {
            if (this.usage & GPUBufferUsage.MAP_WRITE) {
                window.stagingMaps++;
                throw new DOMException('getMappedRange failed', 'OperationError');
            }
            return getRange.apply(this, args);
        };
    });
    await page.goto(server.resolvedUrls.local[0] + '?benchmark=landscape&soak&renderer=webgpu&trace');
    await page.waitForSelector('#start:enabled, #stage.failed', { timeout: 90000 });
    assert.equal(await page.locator('#problem').innerText(), '');
    assert.equal(await page.locator('#film').getAttribute('data-renderer'), 'WebGPU');
    await page.locator('#start').click();
    await page.waitForFunction(() => document.querySelector('#frame-rate').textContent.includes('Gordon · 3/40') ||
        document.querySelector('#stage').classList.contains('failed'));
    assert.equal(await page.locator('#problem').innerText(), '');
    assert.equal(await page.evaluate(() => window.stagingMaps), 0);
    await page.close();
}

async function checkInterruptedCompile() {
    // Reopen the link before the watchdog can run, as after a frozen tab.
    const page = await browser.newPage({ viewport: { width: 393, height: 695 }, isMobile: true });
    await page.addInitScript(() => {
        if (sessionStorage.getItem('interrupted')) return;
        sessionStorage.setItem('interrupted', 'yes');
        GPUDevice.prototype.createRenderPipelineAsync = () => new Promise(() => {});
    });
    await page.goto(server.resolvedUrls.local[0] + '?benchmark=landscape&soak&renderer=webgpu&trace');
    await page.waitForSelector('#loading[data-phase*="%"]', { timeout: 90000 });
    await page.reload();
    await page.locator('#retry').waitFor();
    assert.match(await page.locator('#problem').innerText(), /WebGPU · Knapford · Compiling shaders/);
    assert.equal(await page.locator('#film').getAttribute('data-renderer'), null);
    await page.locator('#retry').click();
    await page.waitForSelector('#stage[data-story=ready]', { timeout: 90000 });
    assert.equal(await page.locator('#film').getAttribute('data-renderer'), 'WebGPU');
    assert.equal(await page.evaluate(() => localStorage.getItem('thomas-and-gordon.webgpu-warmup.dev')), null);
    await page.close();
}

async function checkCouplingStall() {
    const page = await browser.newPage({ viewport: { width: 393, height: 695 }, isMobile: true });
    await page.addInitScript(() => {
        let count = 0;
        const compile = GPUDevice.prototype.createRenderPipelineAsync;
        GPUDevice.prototype.createRenderPipelineAsync = function (descriptor) {
            if (document.querySelector('#loading label')?.textContent === 'WebGPU · Coupling' &&
                !location.search.includes('probes') && ++count === 6) return new Promise(() => {});
            return compile.call(this, descriptor);
        };
        // Stall the first Coupling frame after submission in the alternate test.
        const raf = window.requestAnimationFrame;
        window.requestAnimationFrame = fn => raf.call(window, time => {
            if (!document.querySelector('#frame-rate')?.textContent.includes('Coupling')) fn(time);
        });
        const timeout = window.setTimeout;
        window.setTimeout = (fn, delay, ...args) => {
            const compiling = / · 6\/\d+ Coach reflection/.test(document.querySelector('#loading')?.dataset.phase);
            const playing = document.querySelector('#frame-rate')?.textContent.includes('Knapford');
            const shorten = (compiling && delay === 30000) || (playing && delay === 10000);
            return timeout(fn, shorten ? 1500 : delay, ...args);
        };
    });
    const url = server.resolvedUrls.local[0] + '?benchmark=landscape&soak&renderer=webgpu&trace';
    await page.goto(url);
    await page.locator('#retry').waitFor({ timeout: 90000 });
    assert.match(await page.locator('#problem').innerText(), /Coupling · Compiling shaders .*6\/\d+ Coach reflection #\d+/);
    await page.goto(url + '&probes');
    await page.locator('#start').click({ timeout: 90000 });
    await page.locator('#retry').waitFor({ timeout: 20000 });
    assert.match(await page.locator('#problem').innerText(), /Coupling · 2\/40 · First frame completed · No next shot/);
    await page.close();
}

async function checkStalledFrame() {
    // Simulate an iPhone that submits the first frame and stalls on the
    // second. Keep the real first frame, then shorten only the watchdog.
    const page = await browser.newPage({ viewport: { width: 393, height: 695 }, isMobile: true });
    await page.addInitScript(() => {
        const second = () => document.querySelector('#loading label')?.textContent === 'WebGPU · Coupling';
        const timeout = window.setTimeout;
        window.setTimeout = (fn, delay, ...args) =>
            timeout(fn, second() && delay === 30000 ? 1500 : delay, ...args);
        const done = GPUQueue.prototype.onSubmittedWorkDone;
        GPUQueue.prototype.onSubmittedWorkDone = function () {
            if (second()) return new Promise(() => {});
            return done.call(this);
        };
    });
    await page.goto(server.resolvedUrls.local[0] + '?benchmark=landscape&soak&renderer=webgpu');
    await page.locator('#retry').waitFor({ timeout: 90000 });
    assert.match(await page.locator('#problem').innerText(), /WebGPU · Coupling · Waiting for GPU · No frame/);
    const poster = page.locator('#poster');
    assert(await poster.isVisible());
    assert.match(await poster.evaluate(img => img.currentSrc), /\/cover\.webp$/);
    await page.getByRole('button', { name: 'Try WebGL 2' }).click();
    await page.waitForSelector('#stage[data-story=ready]', { timeout: 90000 });
    assert.equal(await page.locator('#film').getAttribute('data-renderer'), 'WebGL 2');
    assert.equal(await page.locator('#film').evaluate(el => el.width), 1398);
    assert(new URL(page.url()).searchParams.has('soak'));
    await page.close();
}

async function verify() {
    await compare(await open('?renderer=webgl2', 'WebGL 2'), 'gl');
    await compare(await open('', 'WebGPU'), 'gpu');
    const fallback = await open('?stats', 'WebGL 2', true);
    await fallback.locator('#start').click();
    await fallback.waitForFunction(() => document.querySelector('#frame-rate').textContent.includes('WebGL 2'));
    await fallback.close();
    await checkUniformWrites();
    await checkInterruptedCompile();
    await checkCouplingStall();
    await checkStalledFrame();
}

try {
    browser = await chromium.launch({
        channel: 'chrome', headless: true,
        args: benchmark ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []
    });
    if (benchmark) {
        const session = await browser.newBrowserCDPSession();
        const { gpu } = await session.send('SystemInfo.getInfo');
        await session.detach();
        console.log('Chrome', browser.version(), '1398×786, uncapped', gpu.auxAttributes.glRenderer);
        await measure('webgl2', 'WebGL 2');
        await measure('webgpu', 'WebGPU');
    } else {
        await verify();
    }
    assert.deepEqual(errors, []);
    if (!benchmark) console.log('Verified WebGPU, forced WebGL 2, iOS uniform uploads, adapter fallback, interrupted compilation and stalled frame recovery.');
} finally {
    await browser?.close();
    await server.close();
}
