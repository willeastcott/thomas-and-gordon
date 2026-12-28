import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { exchangeIn, exchangeOut, replyIn, replyOut } from '../src/reply.js';

// Force the two possible outcomes of equal-depth samples with everything
// else frozen, including the camera and wheel rotations. Disagreement across
// a patch of pixels reveals layers fighting for the same depth.
const source = readFileSync(new URL('../src/direction.js', import.meta.url), 'utf8');
const named = new Map(Array.from(source.matchAll(/^(?:export )?const (\w+) = ([\d.]+);/gm), ([, name, t]) => [name, Number(t)]));
for (const [cue, time] of Object.entries({ exchangeIn, replyIn, replyOut, exchangeOut })) named.set(cue, time);
const cues = Array.from(source.matchAll(/^    \[\s*([\w.]+),\s*'/gm), ([, key]) => named.get(key) ?? Number(key));
assert(cues.length > 80 && cues.every(Number.isFinite));
const times =
    process.argv.length > 2
        ? process.argv.slice(2).map(Number)
        : cues.flatMap((t, i) => {
              const end = cues[i + 1] ?? 357.28;
              return [t + 0.04, (t + end) / 2, end - 0.04];
          });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 }, offline: true });
    page.on('pageerror', console.error);
    await page.addInitScript(() => {
        const context = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (name, options) {
            if (name === 'webgl2') return context.call(this, name, { ...options, preserveDrawingBuffer: true });
            return context.call(this, name, options);
        };
        const gl = WebGL2RenderingContext.prototype;
        const compare = gl.depthFunc,
            mask = gl.depthMask;
        let func = gl.LESS,
            write = true;
        const update = (ctx) => {
            const strict = window.strict && write;
            const mode = strict && func === ctx.LEQUAL ? ctx.LESS : strict && func === ctx.GEQUAL ? ctx.GREATER : func;
            if (mode !== func) window.comparisons++;
            compare.call(ctx, mode);
        };
        gl.depthFunc = function (value) {
            func = value;
            update(this);
        };
        gl.depthMask = function (value) {
            mask.call(this, value);
            write = value;
            update(this);
        };
        window.compareDepth = update;
        window.comparisons = 0;
    });
    await page.goto(new URL('../Thomas and Gordon.html?renderer=webgl2', import.meta.url).href);
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.locator('#start').click();
    const results = await page.evaluate(async (times) => {
        const audio = document.querySelector('audio');
        audio.pause();
        const canvas = document.querySelector('#film');
        const { width: w, height: h } = canvas;
        const gl = canvas.getContext('webgl2');
        const first = new Uint8Array(w * h * 4),
            second = new Uint8Array(first.length);
        const capture = async (strict, buffer) => {
            window.strict = strict;
            window.compareDepth(gl);
            window.dispatchEvent(new Event('blur'));
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            // CameraFrame can leave its multisample target bound between draws.
            const original = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, original);
            if (
                gl.getError() !== gl.NO_ERROR ||
                buffer[3] !== 255 ||
                !buffer.subarray(0, 20000).some((c, i) => i % 4 !== 3 && c > 0)
            )
                throw new Error('Empty frame reading the WebGL framebuffer');
        };
        const rows = [];
        for (const t of times) {
            const ready = new Promise((ok) => audio.addEventListener('seeked', ok, { once: true }));
            audio.currentTime = t;
            await ready;
            await capture(false, first);
            await capture(true, second);
            const blocks = new Uint32Array(Math.ceil(w / 8) * Math.ceil(h / 8));
            let changed = 0;
            for (let i = 0; i < first.length; i += 4) {
                if (
                    Math.max(
                        Math.abs(first[i] - second[i]),
                        Math.abs(first[i + 1] - second[i + 1]),
                        Math.abs(first[i + 2] - second[i + 2])
                    ) > 12
                ) {
                    const x = (i / 4) % w,
                        y = h - 1 - Math.floor(i / 4 / w);
                    blocks[Math.floor(y / 8) * Math.ceil(w / 8) + Math.floor(x / 8)]++;
                    changed++;
                }
            }
            const max = Math.max(...blocks);
            const id = blocks.indexOf(max);
            rows.push({
                t: +t.toFixed(2),
                changed,
                max,
                x: (id % Math.ceil(w / 8)) * 8,
                y: Math.floor(id / Math.ceil(w / 8)) * 8
            });
        }
        return { rows, comparisons: window.comparisons };
    }, times);
    assert(results.comparisons > times.length, 'Depth comparisons did not run');
    const worst = results.rows.sort((a, b) => b.max - a.max || b.changed - a.changed);
    console.table(worst.slice(0, 10));
    console.log(
        worst.length,
        'poses,',
        results.comparisons,
        'strict depth state changes,',
        worst.reduce((s, n) => s + n.changed, 0),
        'changed pixels.'
    );
    assert(worst[0].max < 8, 'Check equal-depth area around ' + JSON.stringify(worst[0]));
} finally {
    await browser.close();
}
