import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({
        viewport: { width: 393, height: 852 },
        deviceScaleFactor: 3,
        hasTouch: true
    });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto(server.resolvedUrls.local[0] + '?stats&renderer=webgl2');
    await page.waitForSelector('#stage[data-story="ready"]', { timeout: 90000 });
    await page.waitForSelector('#start:enabled');
    const checkResolution = async (width, height) => {
        await page.waitForFunction(
            ([w, h]) => {
                const canvas = document.querySelector('#film');
                return canvas.width === w && canvas.height === h;
            },
            [width, height]
        );
    };
    await checkResolution(590, 1278);
    await page.setViewportSize({ width: 852, height: 393 });
    await checkResolution(1048, 589);
    await page.setViewportSize({ width: 393, height: 695 });
    await checkResolution(590, 1043);
    await page.setViewportSize({ width: 960, height: 540 });
    await checkResolution(1440, 810);
    const touch = await page.context().newCDPSession(page);
    for (const deviceScaleFactor of [1, 1.5, 3]) {
        await touch.send('Emulation.setDeviceMetricsOverride', {
            width: 960,
            height: 540,
            mobile: false,
            deviceScaleFactor
        });
        const ratio = Math.min(1.5, deviceScaleFactor);
        await checkResolution(960 * ratio, 540 * ratio);
    }
    console.log('Verified the 1.5× cap in both orientations, rotation and changes of pixel ratio.');
    await page.locator('#start').click();
    await page.waitForFunction(() => /[\d.]+ fps · 1440×810/.test(document.querySelector('#frame-rate').textContent));
    await page.evaluate(async () => {
        const audio = document.querySelector('audio');
        const paused = new Promise((resolve) => audio.addEventListener('pause', resolve, { once: true }));
        audio.pause();
        await paused;
        if (document.querySelector('#frame-rate').textContent) throw Error('FPS display should clear on pause');
        audio.currentTime = 83;
        window.engine = await import('/src/engine.js');
        const { app, frame } = window.engine;
        const { rt: scene } = frame.renderPassCamera;
        const gl = app.graphicsDevice.gl;
        const supportsTwo = [scene.colorBuffer.impl._glInternalFormat, gl.DEPTH_COMPONENT32F].every(format =>
            gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES).includes(2));
        if (scene.samples !== (supportsTwo ? 2 : 4) || app.graphicsDevice.samples !== 1)
            throw Error('Unexpected MSAA on the phone scene or final composite');
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const { prePass, rt } = frame.renderPassCamera;
        const handle = frame.cameraComponent.camera.sceneDepthMapHandle;
        if (prePass || !rt.depthBuffer || handle.texture !== rt.depthBuffer || handle.linear)
            throw Error('Expected the resolved scene depth for steam and focus');
    });
    const pose = () =>
        page.evaluate(() => {
            const { camera, frame } = window.engine;
            const { x, y, z } = camera.getPosition();
            return { x, y, z, focus: frame.dof.focusDistance, t: document.querySelector('audio').currentTime };
        });
    const centre = await pose();
    // Reframe a paused shot in place, including the return to the wide master.
    for (const [width, height] of [[393, 852], [768, 1024], [416, 420]]) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(() => window.engine.camera.camera.fov > 45);
        const portrait = await pose();
        assert.equal(portrait.t, centre.t);
        assert.notEqual(portrait.z, centre.z);
        const box = await page.locator('#film').boundingBox();
        assert.equal(box.width, width);
        assert.equal(box.height, height);
    }
    await page.setViewportSize({ width: 960, height: 540 });
    await checkResolution(1440, 810);
    await page.waitForFunction(() => window.engine.camera.camera.fov < 45);
    assert.deepEqual(await pose(), centre);
    const returned = () =>
        page.waitForFunction((x) => window.engine.camera.getPosition().x === x, centre.x, { timeout: 8000 });
    await page.mouse.move(52, 48);
    await page.waitForFunction((x) => window.engine.camera.getPosition().x < x - 0.31, centre.x);
    const left = await pose();
    assert(left.y > centre.y && left.focus === centre.focus && left.t === centre.t);
    await returned();
    assert.deepEqual(await pose(), centre);
    await page.keyboard.press('p');
    await page.mouse.move(900, 60);
    await page.waitForTimeout(300);
    assert.deepEqual(await pose(), centre);
    await page.keyboard.press('p');
    const send = (type, x, y) =>
        touch.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ x, y }]
        });
    await send('touchStart', 350, 240);
    await send('touchMove', 640, 116);
    await page.waitForFunction((x) => window.engine.camera.getPosition().x > x + 0.33, centre.x);
    await send('touchEnd');
    await returned();
    assert.deepEqual(await pose(), centre, 'Dragging the picture started playback');
    await page.locator('#tilt').click();
    await page.waitForSelector('#tilt[aria-pressed=true]');
    await page.evaluate(() => {
        for (const [gamma, beta] of [
            [3, 22],
            [21, 38]
        ])
            window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { gamma, beta }));
    });
    await page.waitForFunction((x) => Math.abs(window.engine.camera.getPosition().x - x) > 0.23, centre.x, {
        timeout: 5000
    });
    await page.locator('#tilt').click();
    await returned();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForSelector('#parallax[aria-pressed=false]');
    await page.mouse.move(80, 140);
    await page.waitForTimeout(250);
    assert.deepEqual(await pose(), centre);
    console.log('Paused pointer parallax, idle return, P, touch drag, simulated tilt and reduced motion passed.');

    const results = await page.evaluate(async () => {
        const { app, camera, frame } = window.engine;
        const { direct, shots } = await import('/src/direction.js');
        const { positions } = await import('/src/actors.js');
        const { breezeTime, newBreeze } = await import('/src/weather.js');
        let error = 0,
            count = 0;
        const target = () =>
            camera
                .getPosition()
                .clone()
                .addScaled(camera.forward, frame.dof.focusDistance / 0.94);
        for (const [i, [start]] of shots.entries()) {
            const end = shots[i + 1]?.[0] ?? 357.28;
            for (const t of [start + 0.01, (start + end) / 2, end - 0.01]) {
                const p = positions(t);
                direct(t, p);
                const aim = target(),
                    focus = frame.dof.focusDistance;
                for (const x of [-1, 1])
                    for (const y of [-1, 1]) {
                        direct(t, p, { x, y });
                        error = Math.max(error, target().distance(aim), Math.abs(focus - frame.dof.focusDistance));
                        count++;
                    }
            }
        }
        const audio = document.querySelector('audio');
        let now;
        Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => now });
        const sample = (t) => {
            now = t;
            app.fire('update', 1 / 60);
            const gull = app.root.findByName('Gull');
            const barrow = app.root.findByName('Luggage barrow');
            const scope = app.graphicsDevice.scope;
            return {
                height: gull.getPosition().y,
                z: barrow.getPosition().z,
                wind: Array.from(scope.resolve('railBreeze').getValue()),
                cloud: Array.from(scope.resolve('cloudTravel').getValue()),
                sun: scope.resolve('railSun').getValue()[1]
            };
        };
        const waiting = sample(120),
            rolling = sample(122);
        const perched = sample(271.4),
            flying = sample(272.59),
            again = sample(271.4),
            back = sample(120);
        const before = breezeTime(0);
        newBreeze();
        delete audio.currentTime;
        return { error, count, waiting, rolling, perched, flying, again, back, changed: before !== breezeTime(0) };
    });
    assert(results.count > 950 && results.error < 0.001, JSON.stringify(results));
    assert(results.flying.height > results.perched.height + 2);
    assert(results.rolling.z > results.waiting.z + 2);
    assert(results.waiting.sun > 0.6 && results.waiting.sun < 0.75);
    assert.notDeepEqual(results.rolling.wind, results.waiting.wind);
    assert.notDeepEqual(results.rolling.cloud, results.waiting.cloud);
    assert.deepEqual(results.again, results.perched);
    assert.equal(results.back.z, results.waiting.z);
    assert.deepEqual(results.back.wind, results.waiting.wind);
    assert(results.changed);

    // Rotate while paused on the express. The wide view still resolves
    // the leading coach roof. Seek back to the hinged doors and mirror.
    await page.evaluate(() => { document.querySelector('audio').currentTime = 248; });
    const checkExpress = (portrait) => page.waitForFunction((tall) => {
        const { app, geometry, sun } = window.engine;
        const coaches = geometry.vehicles.filter(v => v.name === 'Coach');
        return coaches.map(v => v.level).join() === (tall ? '3,3,3' : '3,3,2') &&
            sun.light.shadowDistance === (tall ? 54 : 90) &&
            !app.root.findByName('Coach reflection').enabled &&
            !app.root.findByName('CoachDoor').enabled;
    }, portrait);
    await checkExpress(false);
    await page.evaluate(() => {
        const { sun } = window.engine;
        if (!sun.light.shadowBounds) return;
        const names = sun.light.light.getRenderData(null, 0).visibleCasters.map(mi => mi.node.name);
        if (!names.includes('Distant Thomas') || names.filter(name => name === 'Distant Coach' || name === 'Coach').length !== 3)
            throw Error('The landscape shadow map must include all three coaches and Thomas');
    });
    await page.setViewportSize({ width: 393, height: 695 });
    await checkResolution(590, 1043);
    await checkExpress(true);
    // At the same instant a wider frame reveals the coach sides.
    await page.evaluate(() => { document.querySelector('audio').currentTime = 143; });
    const checkMirror = (enabled) => page.waitForFunction(async (expected) => {
        const { windowDetail } = await import('/src/scene-detail.js');
        return windowDetail === (expected ? 'planar' : 'sky') &&
            window.engine.app.root.findByName('Coach reflection').enabled === expected;
    }, enabled);
    await checkMirror(false);
    await page.setViewportSize({ width: 960, height: 540 });
    await checkMirror(true);
    await page.setViewportSize({ width: 393, height: 695 });
    await checkMirror(false);
    await page.evaluate(() => { document.querySelector('audio').currentTime = 192; });
    await page.waitForFunction(() => {
        const { root } = window.engine.app;
        return root.findByName('CoachDoor').enabled && root.findByName('Coach reflection').enabled;
    });

    // The report covers both orientations, including the actual scene
    // sample count on GPUs that cannot allocate a two-sample target.
    await page.evaluate(() => document.querySelector('audio').play());
    await page.waitForFunction(() => document.querySelector('#frame-rate').textContent.includes('61 taps'));
    await page.evaluate(() => {
        const audio = document.querySelector('audio');
        audio.currentTime = audio.duration - 0.3;
    });
    const report = page.locator('#playback-stats[open]');
    await report.waitFor();
    const msaa = await page.evaluate(() => window.engine.frame.renderPassCamera.rt.samples);
    assert.equal(await report.locator('.settings').textContent(), `WebGL 2 · DOF 51/61 taps · ${msaa}× MSAA`);
    assert.equal(await report.locator('form span').textContent(), 'Mixed sizes');
    console.log('Express rotation, boarding restore and mixed playback settings passed.');
    assert.deepEqual(errors, []);
    console.log(
        results.count,
        'corner views checked for focus and framing. Wind, cloud travel, gulls, porter and reverse seeks passed.'
    );
} finally {
    await browser?.close();
    await server.close();
}
