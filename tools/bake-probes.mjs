import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { layout } from '../src/probe-layout.js';

// Use the very same seeded scenery, lighting and materials as the player.
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    page.on('pageerror', console.error);
    page.on('console', (m) => {
        if (m.type() === 'error' || m.text().startsWith('Captured')) console.log(m.text());
    });
    // The scenery pass excludes both locomotives. It can start with a blank
    // texture even on the first bake or after changing the atlas layout.
    await page.addInitScript(({ width, height, border, columns, rows }) => {
        const blank = document.createElement('canvas');
        blank.width = (width + 2 * border) * columns;
        blank.height = (height + 2 * border) * rows;
        window.sceneryURL = blank.toDataURL();
    }, layout);
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.waitForSelector('#start:enabled');
    const url = await page.evaluate(async () => (await import('/tools/probe-camera.js')).bake());
    if (!url.startsWith('data:image/webp;base64,')) throw Error('Could not encode the scenery atlas');
    const atlas = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync('public/media/scenery-probes.webp', atlas);
    console.log('Wrote scenery-probes.webp,', atlas.length, 'bytes');
} finally {
    await browser?.close();
    await server.close();
}
