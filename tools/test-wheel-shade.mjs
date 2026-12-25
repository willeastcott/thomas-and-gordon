import { strict as assert } from 'node:assert';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Hold the camera and chassis at Thomas's wheel close-up. Turn the tyres
// through one revolution and compare the same steel with the lookup white.
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 1056, height: 594 } });
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.locator('#start').click();
    const rows = await page.evaluate(async () => {
        const { app, canvas, texture } = await import('/src/engine.js');
        const audio = document.querySelector('audio');
        audio.pause();
        Object.defineProperty(audio, 'currentTime', { get: () => 35.99 });
        const wheels = app.root.findComponents('render').filter((c) => c.entity.name.startsWith('TyreTw'));
        const white = texture(4, (g) => {
            g.fillStyle = '#fff';
            g.fillRect(0, 0, 4, 4);
        });
        const map = wheels[0].meshInstances[0].material.getParameter('wheelVisibility').data;
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        ctx.canvas.width = canvas.width;
        ctx.canvas.height = canvas.height;
        const capture = (angle, lookup) =>
            new Promise((resolve) => {
                for (const { entity, meshInstances } of wheels) {
                    entity.setLocalEulerAngles(angle, 0, 0);
                    meshInstances[0].material.setParameter('wheelVisibility', lookup);
                }
                app.once('frameend', () => {
                    ctx.drawImage(canvas, 0, 0);
                    resolve(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
                });
                app.renderNextFrame = true;
            });
        const rows = [];
        for (let angle = 0; angle <= 360; angle += 30) {
            const a = await capture(angle, white);
            const b = await capture(angle, map);
            function dimming(x0, y0, x1, y1) {
                let light = 0,
                    shaded = 0;
                for (let y = y0; y < y1; y++)
                    for (let x = x0; x < x1; x++) {
                        const i = (y * canvas.width + x) * 4;
                        if (a[i] <= 105 || Math.abs(a[i] - a[i + 2]) > 65) continue;
                        light += a[i + 1];
                        shaded += b[i + 1];
                    }
                return Math.round(100 * (1 - shaded / light));
            }
            rows.push({
                angle,
                top: dimming(288, 101, 465, 145),
                side: dimming(516, 245, 616, 308),
                contact: dimming(315, 484, 440, 516)
            });
        }
        return rows;
    });
    console.table(rows);
    for (const key of ['top', 'contact']) {
        const values = rows.map((r) => r[key]);
        assert(Math.min(...values) > 15, key + ' should be shaded at every angle');
        assert(Math.max(...values) - Math.min(...values) < 6, key + ' shade rotated with the tyre');
    }
    assert(rows.every((row) => row.side < row.top && row.side < row.contact));
} finally {
    await browser?.close();
    await server.close();
}
