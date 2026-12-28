import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto(server.resolvedUrls.local[0] + '?shadowCache');
    await page.waitForSelector('#stage[data-story="ready"]', { timeout: 90000 });

    // Render each pose twice with the same weather, parallax and animation.
    // Only the first pass through the pose can read or write the cache.
    await page.evaluate(async () => {
        const { app } = await import('/src/engine.js');
        const audio = document.querySelector('audio');
        // Avoid leaving a mouse pointer over the parallax-sensitive canvas.
        audio.muted = true;
        document.querySelector('#start').click();
        audio.pause();
        let time = 0;
        Object.defineProperty(audio, 'currentTime', { get: () => time });
        const renderer = app.renderer.shadowRenderer;
        const original = Object.getPrototypeOf(renderer).submitCasters;
        const cached = renderer.submitCasters;
        const device = app.graphicsDevice;
        const gl = device.gl;
        const copy = device.copyRenderTarget.bind(device);
        let hit, built;
        device.copyRenderTarget = (from, to, ...args) => {
            if (from?.depthBuffer?.name === 'Static shadows') hit = true;
            if (to?.depthBuffer?.name === 'Static shadows') built = true;
            return copy(from, to, ...args);
        };
        async function render(submit, pixels) {
            renderer.submitCasters = submit;
            app.renderNextFrame = true;
            await new Promise(resolve => app.once('postrender', resolve));
            gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error at ' + time);
        }
        window.compareShadows = async () => {
            const a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
            const b = new Uint8Array(a.length);
            let hits = 0, builds = 0;
            // Seek through station, moving train, boarding, roundhouse and back.
            for (const start of [180, 46, 194.95, 248, 80.4, 180]) {
                const moving = start === 46 || start === 248;
                for (let k = 0; k < 6; k++) {
                    time = start + k / 30;
                    hit = built = false;
                    await render(cached, a);
                    if (hit && (!k || moving)) throw Error('Reused a different projection at ' + time);
                    // A miss with no build already took the original path.
                    // Comparing consecutive live frames across a cut also
                    // picks up unrelated changes as the new pose settles.
                    if (!hit && !built) continue;
                    hits += Number(hit);
                    builds += Number(built);
                    await render(original, b);
                    // Allow isolated rounding differences in the composited frame.
                    let changed = 0;
                    for (let j = 0; j < a.length; j++) {
                        if (Math.abs(a[j] - b[j]) > 4) changed++;
                    }
                    if (changed) throw Error(changed + ' colour channels changed at ' + time);
                }
            }
            return { hits, builds };
        };
    });
    for (const [width, height] of [[960, 540], [393, 695]]) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(w => document.querySelector('#film').width === w, width);
        const result = await page.evaluate(() => window.compareShadows());
        assert(result.hits > 0 && result.builds > 0);
        console.log(width, height, result);
    }
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    await server.close();
}
