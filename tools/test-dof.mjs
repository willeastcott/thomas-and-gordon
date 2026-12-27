import { strict as assert } from 'node:assert';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Translate the projection exactly one pixel with the story clock stopped.
// After undoing that translation, differences quantify sampling instability
// without including train motion, parallax or the changing focus distance.
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const phone = process.argv.includes('--phone');
    const portrait = process.argv.includes('--portrait');
    const page = await browser.newPage(phone ? {
        viewport: portrait ? { width: 393, height: 852 } : { width: 852, height: 393 },
        deviceScaleFactor: 3,
        isMobile: true
    } : { viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', console.error);
    await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (name, opts) {
            return get.call(this, name, name === 'webgl2' ? { ...opts, preserveDrawingBuffer: true } : opts);
        };
    });
    await page.goto(server.resolvedUrls.local[0], { timeout: 60000 });
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.locator('#start').click();
    const rows = await page.evaluate(async (phone) => {
        const { app, camera, canvas, frame } = await import('/src/engine.js');
        const audio = document.querySelector('audio');
        audio.pause();
        let time;
        Object.defineProperty(audio, 'currentTime', { get: () => time });
        const gl = canvas.getContext('webgl2');
        const { width, height } = canvas;
        const capture = async (dx, pixels) => {
            camera.camera.calculateProjection = (matrix) => {
                matrix.data[8] = (-2 * dx) / width;
            };
            app.renderNextFrame = true;
            await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
            const original = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, original);
            if (gl.getError() !== gl.NO_ERROR || pixels[3] !== 255) throw new Error('Empty frame');
        };
        const a = new Uint8Array(width * height * 4);
        const b = new Uint8Array(a.length);
        const count = (dx) => {
            let unstable = 0;
            // Ignore newly revealed pixels and edge clamping by the filter.
            for (let y = 16; y < height - 16; y++) {
                for (let x = 16; x < width - 16; x++) {
                    const i = (y * width + x) * 4;
                    const j = i + dx * 4;
                    const delta = Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]);
                    if (delta > 3 * 5) unstable++;
                }
            }
            return unstable;
        };
        const times = [42.5, 46, 53.35, 68, 84.2, 199.3, 229.93];
        const rows = times.map((t) => ({ t }));
        if (!frame.dof.enabled || !frame.dof.highQuality) throw new Error('High quality depth of field is disabled');
        const compact = height <= 810;
        if (frame.dof.blurRings !== (compact ? 4 : 5)) throw new Error('Unexpected filter at ' + width + '×' + height);
        for (const mode of ['player', 'previous']) {
            if (mode === 'previous') {
                // Compare the two phone filters at identical resolution.
                // A tall viewport uses the full filter even on a phone.
                const alternate = compact
                    ? { blurRadius: 4.5, blurRings: 5, blurRingPoints: 6 }
                    : { blurRadius: 4.43, blurRings: 4, blurRingPoints: 5 };
                Object.assign(frame.dof, phone ? alternate
                    : { highQuality: false, blurRadius: 2.65, blurRings: 3, blurRingPoints: 4 });
            }
            for (const row of rows) {
                time = row.t;
                await capture(0, a);
                if (mode === 'player') {
                    await capture(0, b);
                    row.held = count(0);
                }
                await capture(1, b);
                row[mode] = count(1);
            }
        }
        return rows;
    }, phone);
    console.table(rows);
    const total = (key) => rows.reduce((n, row) => n + row[key], 0);
    assert(total('held') < total('previous') * 0.05, 'Background changed with camera and time fixed');
    assert(total('player') < total('previous') * (phone ? 1.03 : 0.6), 'Projection stability regressed');
    console.log(
        'Pixels changing by more than five RGB levels after alignment',
        total('previous'),
        '->',
        total('player')
    );
} finally {
    await browser?.close();
    await server.close();
}
