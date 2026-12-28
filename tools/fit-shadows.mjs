import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Use a diagnostic material output only in the fitter. Mark shadowed pixels
// in magenta, before the artistic shadow intensity adjustment. Disable blur
// so a distant shadow cannot be projected onto an unrelated surface.
const diagnostic = `
const chunks = ShaderChunks.get(app.graphicsDevice);
chunks.set('litForwardDeclarationPS', 'float shade = 0.0;\\n' + chunks.get('litForwardDeclarationPS'));
chunks.set('lightFunctionLightPS', chunks.get('lightFunctionLightPS').replace(
    'dAtten *= shadow;', 'if (shadow < 0.99) shade = 1.0; dAtten *= shadow;'));
chunks.set('litForwardMainPS', chunks.get('litForwardMainPS').replace(
    'evaluateBackend();', 'evaluateBackend(); gl_FragColor.rgb = vec3(shade, 0.0, shade);'));
frame.dof.enabled = false;
frame.bloom.intensity = 0;
frame.rendering.samples = 1;
`;

const portrait = process.argv.includes('--portrait');
const server = await createServer({
    server: { host: '127.0.0.1', port: 0, watch: null },
    logLevel: 'error',
    plugins: [{
        name: 'shadow-receivers',
        transform(code, id) {
            if (id.endsWith('/src/engine.js')) return code + diagnostic;
            // Enclose the phone lenses from aspect 0.44 through 0.64 in one
            // frustum. Height scale 1.05 and width scale 1.05 * 9/16.
            if (portrait && id.endsWith('/src/portrait.js')) {
                return code.replace(/const scale = .*?;/, 'const scale = 1.05;');
            }
            if (id.endsWith('/src/direction.js')) return code + '\nexport { shotPose };';
            if (id.endsWith('/src/main.js')) return code.replace('direct(t, p, view)', 'direct(t, p, window.orbit)');
        }
    }]
});

async function measure() {
    const { app, camera, sun } = await import('/src/engine.js');
    const { shots, shotPose, opening, inValley, wideExpress } = await import('/src/direction.js');
    const { positions, OFFSET } = await import('/src/actors.js');
    const { newBreeze } = await import('/src/weather.js');
    const audio = document.querySelector('audio');
    audio.muted = true;
    document.querySelector('#start').click();
    audio.pause();
    const random = Math.random;
    Math.random = () => 0.29;
    newBreeze();
    Math.random = random;
    let t = 0;
    Object.defineProperty(audio, 'currentTime', { get: () => t });

    const { gl, scope, width, height } = app.graphicsDevice;
    const fb = gl.createFramebuffer();
    const mask = new Uint8Array(width * height * 4);
    const depth = new Float32Array(width * height);
    const lens = camera.camera;
    const light = sun.light.light;
    let marked = 0;

    function readFrame() {
        const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, mask);
        const texture = scope.resolve('opaqueDepth').value;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture.impl._glTexture, 0);
        gl.readPixels(0, 0, width, height, gl.RED, gl.FLOAT, depth);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
        if (gl.getError() || !depth[depth.length >> 1]) throw Error('Expected floating-point camera depth');
    }

    const fits = [];
    for (const [i, [start]] of shots.entries()) {
        // Keep the extended opening ranges and the wide valley views.
        if (start < opening.end || inValley(start)) continue;
        const end = shots[i + 1]?.[0] ?? audio.duration;
        const train = wideExpress(start);
        // Preserve the near-map density. Beyond the ordinary receiver range
        // include the whole train, without fitting the distant countryside.
        const reach = train ? 54 : Infinity;
        const steps = Math.ceil(2 * (end - start));
        const lo = [Infinity, Infinity, Infinity], hi = lo.map(() => -Infinity);
        let axes, texel = Infinity;
        for (let k = 0; k <= steps; k++) {
            t = start + 0.002 + (end - start - 0.004) * k / steps;
            const { ox, oz } = shotPose(t, positions(t), i);
            for (const [x, y] of [[0, 0], [-1, -1], [1, 1], [1, -1], [-1, 1]]) {
                window.orbit = { x, y };
                app.renderNextFrame = true;
                await new Promise(resolve => app.once('postrender', resolve));
                readFrame();
                const shadow = light.getRenderData(lens.camera, 0).shadowCamera;
                // The near cascade occupies half the atlas width.
                texel = Math.min(texel, 4 * shadow.orthoHeight / light.shadowResolution);
                axes ??= [shadow.node.right.clone(), shadow.node.up.clone(), shadow.node.forward.clone()];
                const eye = camera.getPosition().clone();
                eye.x -= ox;
                eye.z -= oz;
                const tan = Math.tan(lens.fov * Math.PI / 360);
                for (const [j, axis] of axes.entries()) {
                    // Reconstruct each receiver directly in the sun's basis,
                    // relative to the same moving anchor as the camera.
                    const dx = axis.dot(camera.right) * tan * lens.aspectRatio;
                    const dy = axis.dot(camera.up) * tan, dz = axis.dot(camera.forward);
                    const origin = axis.dot(eye);
                    for (let v = 0; v < height; v++) {
                        const row = dz + dy * ((2 * v + 1) / height - 1);
                        for (let u = 0; u < width; u++) {
                            const index = v * width + u;
                            const z = depth[index];
                            if (z > reach || z > light.shadowDistance || z < lens.nearClip) continue;
                            // Include the entire foreground, even sunlit surfaces.
                            if (z > 18) {
                                if (mask[4 * index] < 140 || mask[4 * index + 1] > 65) continue;
                                marked++;
                            }
                            const d = origin + z * (row + dx * ((2 * u + 1) / width - 1));
                            lo[j] = Math.min(lo[j], d);
                            hi[j] = Math.max(hi[j], d);
                        }
                    }
                }
            }
        }
        if (train) {
            // Straight track, anchored at Gordon. Project Thomas's full
            // silhouette even when partly hidden by the trailing coach.
            for (const [j, axis] of axes.entries()) {
                const centre = 2 * axis.y - OFFSET * axis.z;
                const radius = 2 * Math.abs(axis.x) + 2.25 * Math.abs(axis.y) + 5.4 * Math.abs(axis.z);
                lo[j] = Math.min(lo[j], centre - radius);
                hi[j] = Math.max(hi[j], centre + radius);
            }
        }
        // Pad by 2 m on each side and reserve the map border plus snapping.
        const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]) + 4;
        const resolution = [1536, 1792, 2048, 2304, 2432, 2560].find(r =>
            (!train || r >= 2304) && span / (r - 6) < texel);
        if (!resolution || !(span > 4)) continue;
        // PlayCanvas projects a world AABB onto the two shadow axes. Its
        // near plane expands to include casters, so protect the far plane.
        const [u, v, w] = axes.map(a => Math.abs(a.x) + Math.abs(a.y) + Math.abs(a.z));
        const half = span / (2 * Math.max(u, v));
        const mid = lo.map((n, j) => (n + hi[j]) / 2);
        mid[2] = Math.max(mid[2], hi[2] + 3 - w * half);
        const centre = ['x', 'y', 'z'].map(key => +axes.reduce((s, a, j) => s + a[key] * mid[j], 0).toFixed(2));
        fits.push([start, [...centre, +half.toFixed(3), resolution]]);
    }
    gl.deleteFramebuffer(fb);
    if (!marked || !fits.length) throw Error('Shadow receiver capture failed');
    return fits;
}

let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
    const viewport = portrait ? { width: 252, height: 448 } : { width: 448, height: 252 };
    const page = await browser.newPage({ viewport });
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0] + '?renderer=webgl2&cascades&noShadowLod&prepass');
    await page.waitForSelector('#stage[data-story="ready"]', { timeout: 90000 });
    const fits = await page.evaluate(measure);
    const rows = fits.map(([start, data]) => '    [' + start + ', [' + data.join(', ') + ']]');
    writeFileSync(portrait ? 'src/portrait-bounds.js' : 'src/shot-bounds.js', [
        '// Generated by npm run fit:shadows' + (portrait ? ' -- --portrait' : '') + '. Shot time in seconds, then the centre',
        '// relative to the shot anchor (x, y, z), half extent in metres and map size.',
        'export const bounds = new Map([', rows.join(',\n'), ']);', ''
    ].join('\n'));
    console.log('Fitted', fits.length, 'shots');
} finally {
    await browser?.close();
    await server.close();
}
