import './test-motion.mjs';
import './test-compression.mjs';
import { chromium } from 'playwright-core';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true });
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('request', (req) => {
        if (/^https?:/.test(req.url())) errors.push('External resource ' + req.url());
    });
    const story = new URL('../Thomas and Gordon.html', import.meta.url);
    const audio = readFileSync(new URL('../public/media/story.m4a', import.meta.url));
    assert(readFileSync(story, 'utf8').includes(audio.toString('base64')));
    await page.goto(story.href);
    const start = page.locator('#start');
    const current = () => page.locator('audio').evaluate((el) => el.currentTime);
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.waitForSelector('#start:enabled');
    const faces = page.locator('#faces');
    assert.equal(await faces.getAttribute('aria-pressed'), 'true', 'Animated faces should be the default');
    assert(await page.locator('#comparison').isHidden());
    assert.equal(await current(), 0, 'Warming the renderer must leave the narration at the start');
    assert.equal(await page.locator('#progress').evaluate((el) => el.value), 100);
    assert(await page.locator('#poster').evaluate((el) => el.naturalWidth > 0));
    await start.click();
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.42);
    await page.keyboard.press('Space');
    const pos = await current();
    await page.waitForTimeout(140);
    assert.equal(await current(), pos);
    await page.keyboard.press('v');
    assert.equal(await faces.getAttribute('aria-pressed'), 'false');
    await faces.click();
    assert.equal(await faces.getAttribute('aria-pressed'), 'true');
    assert.equal(await current(), pos, 'Switching faces should leave playback paused');
    await faces.blur();
    await page.keyboard.press('ArrowRight');
    assert(Math.abs((await current()) - pos - 5) < 0.05);
    await page.keyboard.press('m');
    assert(await page.locator('audio').evaluate((el) => el.muted));
    const setTime = async (seconds) => {
        await page.evaluate(async (t) => {
            const audio = document.querySelector('audio');
            const slider = document.querySelector('#seek');
            const done = new Promise((resolve) => audio.addEventListener('seeked', resolve, { once: true }));
            slider.value = t;
            slider.dispatchEvent(new Event('input'));
            await done;
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }, seconds);
        assert(Math.abs((await current()) - seconds) < 0.04);
    };
    await page.locator('#sound').focus();
    await page.keyboard.press('Space');
    assert(await page.locator('audio').evaluate((el) => el.paused && !el.muted));
    await page.keyboard.press('c');
    await page.waitForFunction(() => document.querySelector('track').readyState === 2);
    const cues = await page.locator('track').evaluate((el) =>
        Array.from(el.track.cues, (cue) => [cue.startTime, cue.endTime, cue.text])
    );
    assert(cues.length > 100);
    for (const [i, [a, b, text]] of cues.entries()) {
        assert(a >= (cues[i - 1]?.[1] ?? 0) && b > a && text.trim(), 'Invalid caption at ' + a);
    }
    await setTime(193.4);
    await page.waitForFunction(() => document.querySelector('#caption').textContent.includes('got in quickly'));
    await setTime(120.2);
    await page.waitForFunction(() => document.querySelector('#caption').textContent.includes('people were waiting'));
    await setTime(353);
    await page.waitForSelector('#caption.above');
    await setTime(355.5);
    assert(await page.locator('#caption.above').isVisible(), 'The final line should stay clear of The End');
    await page.keyboard.press('c');
    assert.equal(await page.locator('#caption').textContent(), '');
    await page.locator('#sound').blur();
    console.log('Offline poster, warm-up, focused sound button and ' + cues.length + ' timed captions passed.');
    assert(cues[0][2].includes('theme music') && cues[1][2].startsWith('Thomas was a tank engine'));
    for (const [seconds, title, opacity = 1] of [
        [2, 'THOMAS THE TANK ENGINE & FRIENDS'], [6.4, ''], [11, 'BY THE REV. W. AWDRY'],
        [13.84, ''], [14.46, 'THOMAS AND GORDON', 0.5], [16, 'THOMAS AND GORDON'],
        [19.56, ''], [21, 'TOLD BY JOHNNY MORRIS'], [24, 'TOLD BY JOHNNY MORRIS', 0.5],
        [24.48, ''], [27, 'VISUALS BY WILL EASTCOTT'], [28.96, 'VISUALS BY WILL EASTCOTT', 0.5],
        [29.32, ''], [31.9, ''], [22, 'TOLD BY JOHNNY MORRIS'], [2, 'THOMAS THE TANK ENGINE & FRIENDS']
    ]) {
        await setTime(seconds);
        const active = page.locator('#opening-credits.show g:visible');
        if (title) {
            const lines = await active.locator('text').allTextContents();
            assert(lines.join(' ').includes(title));
            const alpha = await active.evaluate((card) => Number(card.style.opacity));
            assert(Math.abs(alpha - opacity) < 0.05, 'Unexpected title opacity at ' + seconds);
        } else assert.equal(await active.count(), 0);
    }
    console.log('Opening titles, the cut to the story and reverse seeking passed.');
    for (const seconds of [
        17, 33.7, 93.8, 113.8, 141.2, 169, 185, 196, 198.6, 199.38, 199.9, 208.3, 210.7, 213.5, 215.3, 221, 224.12,
        229.48, 272, 310, 323, 340.3, 341.47, 343.23, 345.81, 346.23, 348.6
    ]) {
        await setTime(seconds);
        assert.equal(errors.length, 0, errors[0]);
    }
    const capture = async (clip) => {
        await page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        );
        return page.screenshot({ clip });
    };
    // Rendering the same paused view twice can change individual subpixel samples.
    // Compare mean absolute error in 8-bit RGB levels rather than compressed bytes.
    const compare = async (seconds, key, clip, name) => {
        await setTime(seconds);
        const baked = await capture(clip);
        await page.keyboard.down(key);
        const bypassed = await capture(clip);
        await page.keyboard.up(key);
        const restored = await capture(clip);
        const images = [baked, bypassed, restored].map((frame) => frame.toString('base64'));
        const [off, on] = await page.evaluate(async (images) => {
            const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
            const samples = [];
            for (const png of images) {
                const image = new Image();
                image.src = 'data:image/png;base64,' + png;
                await image.decode();
                ctx.canvas.width = image.width;
                ctx.canvas.height = image.height;
                ctx.drawImage(image, 0, 0);
                samples.push(ctx.getImageData(0, 0, image.width, image.height).data);
            }
            return samples.slice(1).map((channels) => {
                let error = 0;
                for (let i = 0; i < channels.length; i++) error += Math.abs(samples[0][i] - channels[i]);
                return error / (channels.length * 0.75);
            });
        }, images);
        assert(off > 1, name + ' should change the shaded model');
        assert(on < 0.05, name + ' should reproduce the original frame on release');
        console.log('Chrome verified ' + name + ' bypass and restore at ' + seconds + 's.');
    };
    await compare(227, 'a', { x: 150, y: 170, width: 920, height: 370 }, 'wheel AO');
    await compare(113.8, 'r', { x: 176, y: 180, width: 170, height: 173 }, 'Roundhouse door reflections');
    await compare(148, 'r', { x: 600, y: 245, width: 430, height: 220 }, 'Thomas yard reflections');
    // Sample the tracking shot along the boiler before the cut back to "Faster!"
    await compare(268.05, 'r', { x: 480, y: 130, width: 500, height: 165 }, 'Gordon countryside reflections');
    // The hedge is reflected just above the lower lid in the siding close-up.
    await compare(176.1, 'r', { x: 727, y: 259, width: 38, height: 23 }, 'Gordon eye reflections');
    await compare(348.6, 'r', { x: 704, y: 296, width: 42, height: 38 }, 'Thomas eye reflections');
    await setTime(267);
    await page.keyboard.press('Space');
    const frames = await page.evaluate(async () => {
        const t = performance.now();
        let count = 0;
        while (performance.now() - t < 1600) {
            await new Promise((resolve) => requestAnimationFrame(resolve));
            count++;
        }
        return count;
    });
    assert((await current()) > 268.3);
    await page.keyboard.press('Space');
    await setTime(0);
    await page.locator('audio').evaluate((el) => {
        el.playbackRate = 16;
    });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('audio').ended, null, { timeout: 60000 });
    await page.waitForSelector('#stage.ending');
    assert.equal(await page.locator('#credit').textContent(), 'The End');
    await page.waitForSelector('#stage.opening');
    assert.equal(await start.textContent(), 'Play again');
    await page.locator('audio').evaluate((el) => {
        el.playbackRate = 1;
    });
    await start.click();
    await page.waitForFunction(() => !document.querySelector('audio').paused);
    assert((await current()) < 2);
    assert.deepEqual(errors, []);
    console.log('Offline Chrome playback, embedded audio, pause, controls, seeking, full 16x run and replay passed.');
    console.log(frames, 'animation frames in 1.6 s during the express run at 1280 × 720.');
} finally {
    await browser.close();
}
