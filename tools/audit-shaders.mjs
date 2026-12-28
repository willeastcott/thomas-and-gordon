import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

// Count WebGL programs, including ones no longer in the PlayCanvas cache.
// Material names alone miss the depth, shadow and post-processing passes.
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.addInitScript(() => {
        const programs = new Map(), stages = new Map(), gl = WebGL2RenderingContext.prototype;
        const { createShader, attachShader, shaderSource, useProgram, linkProgram, bindAttribLocation } = gl;
        const info = (program) => {
            if (!programs.has(program)) programs.set(program, { attributes: {}, nodes: new Set(), uses: 0, binds: 0 });
            return programs.get(program);
        };
        gl.createShader = function (type) {
            const shader = createShader.call(this, type);
            stages.set(shader, { vertex: type === this.VERTEX_SHADER });
            return shader;
        };
        gl.shaderSource = function (shader, source) {
            stages.get(shader).source = source;
            return shaderSource.call(this, shader, source);
        };
        gl.attachShader = function (program, shader) {
            const { vertex, source } = stages.get(shader);
            info(program)[vertex ? 'vs' : 'fs'] = source;
            return attachShader.call(this, program, shader);
        };
        gl.bindAttribLocation = function (program, index, name) {
            info(program).attributes[name] = index;
            return bindAttribLocation.call(this, program, index, name);
        };
        gl.linkProgram = function (program) {
            info(program).linked = window.sample ?? document.querySelector('#stage')?.dataset.story ?? 'intro';
            return linkProgram.call(this, program);
        };
        gl.useProgram = function (program) {
            if (program) info(program).uses++;
            if (program && window.sample !== undefined) info(program).binds++;
            return useProgram.call(this, program);
        };
        window.programs = programs;
        window.stages = stages;
    });
    await page.goto(server.resolvedUrls.local[0] + '?renderer=webgl2');
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.locator('#start').click();
    const audit = await page.evaluate(async () => {
        const { app } = await import('/src/engine.js');
        const { shots } = await import('/src/direction.js');
        const { newBreeze } = await import('/src/weather.js');
        const audio = document.querySelector('audio');
        audio.pause();
        const random = Math.random;
        Math.random = () => 0.29;
        newBreeze();
        Math.random = random;
        const device = app.graphicsDevice;
        const mesh = app.root.findByName('Thomas').render.meshInstances[0];
        const proto = Object.getPrototypeOf(mesh);
        const get = proto.getShaderInstance;
        proto.getShaderInstance = function (...args) {
            const instance = get.apply(this, args);
            window.programs.get(instance.shader.impl.glProgram)?.nodes.add(this.node.name);
            return instance;
        };
        Object.defineProperty(audio, 'currentTime', { get: () => window.sample });
        const times = shots.flatMap(([t], i) => {
            const end = shots[i + 1]?.[0] ?? audio.duration;
            return [t + 0.04, (t + end) / 2, end - 0.04];
        });
        for (const t of times) {
            window.sample = t;
            app.renderNextFrame = true;
            await new Promise((resolve) => app.once('postrender', resolve));
        }
        for (const shader of device.shaders) {
            const entry = window.programs.get(shader.impl.glProgram);
            if (entry) entry.name = shader.name;
        }
        const programs = Array.from(window.programs.values(), (v, i) => ({ ...v, id: i, nodes: [...v.nodes].sort() }));
        const lights = app.root.findComponents('light').map((light) => light.type);
        const clustered = app.scene.clusteredLightingEnabled;
        return { programs, shots: shots.length, samples: times.length, stages: window.stages.size,
            lights, clustered, error: device.gl.getError() };
    });
    assert.deepEqual(errors, []);
    assert.equal(audit.error, 0);
    const { programs, shots, samples, stages, lights, clustered } = audit;
    console.log('Lights:', lights.join(', '), 'Clustered lighting:', clustered);
    const unique = (key) => new Set(programs.map((p) => p[key])).size;
    const pairs = new Map();
    const groups = {};
    for (const p of programs) {
        const key = JSON.stringify([p.vs, p.fs, Object.entries(p.attributes).sort()]);
        if (!pairs.has(key)) pairs.set(key, []);
        pairs.get(key).push(p.id);
        const pass = p.name?.includes('ShadowPass') ? 'Shadow' : p.name?.includes('prepass') ? 'Depth' :
            p.name?.includes('-forward') ? 'Forward' : 'Effects and environment';
        const group = groups[pass] ??= { opening: 0, background: 0, playback: 0, total: 0, binds: 0 };
        group[p.linked === 'intro' ? 'opening' : p.linked === 'loading' ? 'background' : 'playback']++;
        group.total++;
        group.binds += p.binds;
    }
    console.log(`${shots} shots, ${samples} frames, ${stages} shader stages (${unique('vs')} vertex, ${unique('fs')} fragment).`);
    console.log(`${programs.length} links, ${pairs.size} unique source and attribute combinations, ${programs.filter(p => p.uses).length} used.`);
    for (const group of pairs.values()) if (group.length > 1) console.log('Identical programs:', group.join(', '));
    console.table(groups);
    for (const p of programs) {
        if (typeof p.linked === 'number') console.log('First linked at', p.linked.toFixed(2), 's:', p.id, p.name, p.nodes);
    }
    const sources = new Set(programs.flatMap((p) => [p.vs, p.fs]));
    const bytes = [...sources].reduce((sum, src) => sum + Buffer.byteLength(src), 0);
    console.log(bytes, 'bytes of unique GLSL,', programs.reduce((sum, p) => sum + p.binds, 0), 'program binds in sampled frames.');
    console.log('Full sources, attribute bindings and mesh names in .work/shaders.json.');
    mkdirSync('.work', { recursive: true });
    writeFileSync('.work/shaders.json', JSON.stringify(audit, null, 2));
} finally {
    await browser?.close();
    await server.close();
}
