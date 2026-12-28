import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error' });
let browser;

async function capture(instanced, prepass = false) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (!instanced) {
        // Compare grass ranges through the ordinary drawElements fallback, too.
        await page.addInitScript(() => {
            const gl = WebGL2RenderingContext.prototype;
            const get = gl.getExtension;
            gl.getExtension = function (name) {
                return name === 'WEBGL_multi_draw' ? null : get.call(this, name);
            };
        });
        // Keep the original render components without shipping a second code path.
        await page.route('**/src/instancing.js*', (route) =>
            route.fulfill({ contentType: 'text/javascript', body: 'export function instanceScenery() {} export function instanceBoarding() {}' })
        );
    }
    await page.goto(server.resolvedUrls.local[0] + '?renderer=webgl2' + (prepass ? '&prepass' : ''));
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.locator('#start').click();
    const frames = await page.evaluate(async ([instanced, prepass]) => {
        const { app, geometry, modelExtras } = await import('/src/engine.js');
        const { shots } = await import('/src/direction.js');
        const { newBreeze } = await import('/src/weather.js');
        if (!instanced) {
            const renders = app.root.findComponents('render');
            // The limb batches reuse the first costume's mesh and AO. Other
            // costumes may change the two colours, but not their placement.
            const shapes = new Map();
            const checked = new Set();
            for (const entity of app.root.findByTag('limb')) {
                const part = entity.render.meshInstances[0];
                const { mesh } = part;
                if (checked.has(mesh)) continue;
                checked.add(mesh);
                const shape = entity.name.endsWith('Arm') ? 'arm' : 'leg';
                const positions = [], normals = [], uvs = [], indices = [], colours = [];
                mesh.getPositions(positions);
                mesh.getNormals(normals);
                mesh.getUvs(0, uvs);
                mesh.getIndices(indices);
                mesh.getColors(colours);
                const palette = new Set();
                const mask = [];
                for (let i = 0; i < colours.length; i += 4) {
                    palette.add(colours.slice(i, i + 4).join());
                    mask.push(colours[i] === colours[0] && colours[i + 1] === colours[1] && colours[i + 2] === colours[2]);
                }
                if (palette.size !== 2) throw Error('Expected two colours on ' + entity.name);
                const ao = part.getParameter('texture_aoMap').data;
                const mips = Array.from({ length: ao.numLevels }, (_, level) => ao.getSource(level));
                const streams = { positions, normals, uvs, indices, mask, ...mips };
                if (!shapes.has(shape)) shapes.set(shape, streams);
                for (const [name, data] of Object.entries(streams)) {
                    const reference = shapes.get(shape)[name];
                    if (data.length !== reference.length || data.some((v, i) => v !== reference[i])) {
                        throw Error('Cannot share ' + name + ' on ' + entity.name);
                    }
                }
            }
            if (shapes.size !== 2) throw Error('Missing arm or leg batches');
            const locations = (name) => renders.filter((c) => c.entity.name === name)
                .map((c) => c.entity.getPosition().z).sort((a, b) => a - b);
            const centres = locations('Station');
            const braces = locations('BayBraces');
            if (braces.length !== centres.length - 1 || braces.some((z, i) => z !== centres[i])) {
                throw Error('Each pair of bays must share braces, with none outside the canopy');
            }
            const crowns = renders.filter(c => c.entity.name === 'Elm' && c.castShadows && c.meshInstances[0].material.alphaTest);
            const meshes = (set) => new Set(crowns
                .filter(c => c.entity.parent.name.startsWith(set))
                .map(c => c.meshInstances[0].mesh));
            const opening = meshes('Ffarquhar');
            for (const set of ['Lineside ', 'Valley']) {
                const trees = meshes(set);
                if (!trees.size || [...trees].some(mesh => !opening.has(mesh))) {
                    throw Error('Missing shared elm crowns in ' + set);
                }
            }
        }
        const audio = document.querySelector('audio');
        audio.pause();
        const random = Math.random;
        Math.random = () => 0.29;
        newBreeze();
        Math.random = random;
        let time;
        Object.defineProperty(audio, 'currentTime', { get: () => time });

        const device = app.graphicsDevice;
        const gl = device.gl;
        let frame;
        for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
            const draw = gl[name].bind(gl);
            gl[name] = (...args) => {
                const copies = name.endsWith('Instanced') ? args.at(-1) : 1;
                const count = name.startsWith('drawElements') ? args[1] : args[2];
                frame.calls++;
                if (copies > 1) frame.batches++;
                if (args[0] === gl.TRIANGLES) {
                    const target = device.renderTarget;
                    const pass = target?.colorBuffer?.name || target?.name || 'Canvas';
                    frame.triangles[pass] = (frame.triangles[pass] || 0) + (copies * count) / 3;
                }
                draw(...args);
            };
        }

        // Grass submits up to two indexed ranges with setMultiDraw. Browsers
        // without WEBGL_multi_draw pass through the drawElements hook above.
        if (device.extMultiDraw) {
            const ext = device.extMultiDraw;
            const draw = ext.multiDrawElementsWEBGL.bind(ext);
            ext.multiDrawElementsWEBGL = (mode, counts, offset, type, starts, startOffset, n) => {
                const target = device.renderTarget;
                const pass = target?.colorBuffer?.name || target?.name || 'Canvas';
                frame.calls++;
                if (mode === gl.TRIANGLES) {
                    for (let i = 0; i < n; i++) {
                        frame.triangles[pass] = (frame.triangles[pass] || 0) + counts[offset + i] / 3;
                    }
                }
                return draw(mode, counts, offset, type, starts, startOffset, n);
            };
        }

        const track = app.root.children.filter((node) => node.name.startsWith('Lineside ')).map((tile) => ({
            road: tile.findByName('Track'), near: tile.findByName('Near track'), far: tile.findByName('Distant track')
        }));
        const sample = async (t) => {
            time = t;
            frame = { time, calls: 0, batches: 0, triangles: {} };
            app.renderNextFrame = true;
            await new Promise((resolve) => app.once('postrender', resolve));
            for (const { road, near, far } of track) {
                if (road.enabled && near.enabled === far.enabled) {
                    throw Error('Expected one level of detail on ' + road.parent.name + ' at ' + time);
                }
            }
            return frame;
        };
        const frames = [];
        for (const [i, [start]] of shots.entries()) {
            frames.push(await sample((start + (shots[i + 1]?.[0] ?? audio.duration)) / 2));
        }
        // Check the seated groups across cuts, including backwards seeks.
        const passengers = app.root.findByTag('passenger');
        for (const [time, expected] of [[248.5, 0], [278, 15], [274, 10], [241, 5], [248, 0], [195, 0], [278, 15]]) {
            await sample(time);
            const seated = passengers.filter(e => e.parent.name === 'Coach' && e.enabled);
            if (seated.length !== expected) throw Error('Unexpected visible passengers at ' + time);
        }
        // Check per-vehicle choices at cuts, then seek within the same
        // take. Compare the actual submissions with full detail forced.
        const checkDetail = async (time, names, expected) => {
            const frame = await sample(time);
            const flags = names.flatMap(name => geometry.vehicles.filter(v => v.name === name).map(v => v.level));
            if (flags.join('') !== expected) throw Error('Vehicle detail at ' + time + ': ' + flags);
            return frame;
        };
        const titles = ['T', 'TeakCoach'];
        const express = ['T', 'G', 'Coach'];
        // Compare rotation columns, excluding translation. Both sides of
        // each axle must still turn when the original draws are hidden.
        function rotation(batch, wheel) {
            const entity = app.root.findByName('Distant ' + batch);
            const mi = entity.render.meshInstances[0];
            const slot = modelExtras(entity.name).parts.indexOf(wheel);
            const original = entity.parent.findByName(wheel).render.meshInstances[0];
            if (!mi.visible || original.visible || slot < 0) throw Error('Unmerged ' + wheel);
            const pose = mi.getParameter('vehiclePose[0]').data;
            const start = slot * 16;
            const matrix = original.node.getWorldTransform().data;
            if (!matrix.every((x, i) => pose[start + i] === x)) throw Error('Stale pivot for ' + wheel);
            return pose.slice(start, start + 12);
        }
        await checkDetail(5, titles, '333');
        const wheels = [['Thomas', 'Tw0'], ['Thomas', 'TyreTw5'], ['Annie', 'TeakAxle'], ['Clarabel', 'TeakAxle']];
        const previous = wheels.map(args => rotation(...args));
        await checkDetail(5.1, titles, '333');
        wheels.forEach((args, i) => {
            if (rotation(...args).every((x, j) => x === previous[i][j])) throw Error('Frozen ' + args[0]);
        });
        await checkDetail(13.83, titles, '333');
        await checkDetail(16, titles, '111');
        await checkDetail(30, titles, '222');
        await checkDetail(36.9, ['T'], '0');
        await checkDetail(68.63, ['T'], '1');
        await checkDetail(74.5, ['T'], '1');
        await checkDetail(224.5, ['G'], '0');
        await checkDetail(248.5, ['G'], '1');
        await checkDetail(252.5, ['T'], '0');
        await checkDetail(280.29, express, '22222');
        await checkDetail(280.31, express, '12222');
        await checkDetail(283.49, express, '12222');
        await checkDetail(74.5, ['T'], '1');
        // Exercise all four ranges, including the split engine and tender
        // on the curve, with the same visible parts in each pass.
        for (const t of [5, 25, 213, 277]) {
            await sample(t); // Settle mirrors and shadow updates after a cut.
            const force = async level => {
                for (const v of geometry.vehicles) v.level = level;
                return sample(t);
            };
            const close = await force(0);
            const near = await force(1);
            const medium = await force(2);
            const low = await force(3);
            if (low.calls >= close.calls || medium.calls !== close.calls || near.calls !== close.calls) {
                throw Error('Expected only the far tier to merge vehicle draws at ' + t);
            }
            if (near.triangles.ShadowMap2D_DEPTH !== close.triangles.ShadowMap2D_DEPTH) {
                throw Error('Changing near detail affected shadows at ' + t);
            }
            if (t === 277) {
                rotation('Gordon', 'Gw0');
                rotation('Gordon', 'TyreGcarry4');
            }
            for (const pass of prepass ? ['SceneColor', 'SceneLinearDepthTexture'] : ['SceneColor']) {
                const counts = [close, near, medium, low].map(frame => frame.triangles[pass]);
                if (!counts.slice(1).every((n, i) => n < counts[i])) {
                    throw Error('Expected four levels of detail in ' + pass + ' at ' + t + ' got ' + counts);
                }
            }
        }
        // Check the default on both engines, the opening coaches and the
        // split engine and tender. Hold the camera still across each pair.
        if (!geometry.shadowLod) throw Error('Expected independent shadow detail by default');
        for (const t of [16, 46, 180.5, 277]) {
            await sample(t);
            geometry.shadowLod = false;
            const original = await sample(t);
            geometry.shadowLod = true;
            const reduced = await sample(t);
            const pass = 'ShadowMap2D_DEPTH';
            if (!(reduced.triangles[pass] < original.triangles[pass]) || reduced.calls !== original.calls) {
                throw Error('Expected fewer shadow triangles at ' + t + JSON.stringify({ original, reduced }));
            }
            for (const [name, count] of Object.entries(original.triangles)) {
                if (name !== pass && reduced.triangles[name] !== count) throw Error('Shadow LOD affected ' + name);
            }
        }
        // Seek back to the first long view along Knapford with the coaches.
        // Compare both index ranges in a single camera pose. Only the
        // linear depth pass should change. Run the fallback path too.
        await sample(46);
        app.once('prerender', () => { geometry.fullDepth = true; });
        const detailed = await sample(46);
        const pulling = await sample(46);
        const depthPass = 'SceneLinearDepthTexture';
        if (prepass && (!(pulling.triangles[depthPass] < detailed.triangles[depthPass]) || pulling.calls !== detailed.calls)) {
            throw Error('Expected fewer depth triangles with the same number of draws ' + JSON.stringify({ detailed, pulling }));
        }
        for (const [pass, count] of Object.entries(detailed.triangles)) {
            if (pass !== depthPass && pulling.triangles[pass] !== count) {
                throw Error('Changing depth detail affected ' + pass);
            }
        }
        if (!track.some(({ road }) => road.parent.enabled && !road.enabled)) {
            throw Error('Expected to skip the track behind the train while keeping the scenery');
        }
        const mirror = app.root.findByName('Coach reflection');
        const glass = app.root.findByName('CoachGlass').render.meshInstances[0].material;
        const usingProbes = () => glass.getParameter('useProbes').data;
        if (mirror.enabled || pulling.triangles['Coach reflection'] || !usingProbes()) {
            throw Error('Expected the lineside panoramas to replace the Knapford mirror pass');
        }
        if (!track.some(({ far }) => far.enabled) || !track.some(({ near }) => near.enabled)) {
            throw Error('Expected both near and distant track along the platform');
        }
        await sample(192);
        const { z: width, w: height } = mirror.camera.rect;
        if (!mirror.enabled || usingProbes() || !(width * height > 0 && width * height < 1)) {
            throw Error('Expected the boarding mirror to cover just the visible windows');
        }
        await sample(173);
        if (mirror.enabled || usingProbes() || glass.getParameter('paneX').data !== -100) {
            throw Error('Expected hidden coach windows to skip both reflection sources');
        }
        if (instanced) {
            // Keep rendering every stone and blade in the visible tiles.
            // Dropping ranges must only remove geometry already below ground.
            const strips = app.root.findComponents('render')
                .filter(c => ['Wild grass', 'Loose stone'].includes(c.entity.name))
                .map(c => c.meshInstances[0]);
            const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
            const clipped = new Uint8Array(w * h * 4), full = new Uint8Array(clipped.length);
            let extra = 0;
            for (const t of [46, 189.35, 213.065, 239.5, 317, 320.52]) {
                const normal = await sample(t);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, clipped);
                const restore = strips.map(mi => mi.isVisibleFunc);
                for (const mi of strips) {
                    const cmd = mi.setMultiDraw(null, 2);
                    mi.isVisibleFunc = view => {
                        if (!view.frustum.containsAabb(mi.aabb)) return false;
                        cmd.add(0, mi.mesh.primitive[0].count, 1, 0);
                        cmd.update(1);
                        return true;
                    };
                }
                const untrimmed = await sample(t);
                gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, full);
                strips.forEach((mi, i) => { mi.isVisibleFunc = restore[i]; });
                extra += untrimmed.triangles.SceneColor - normal.triangles.SceneColor;
                let changes = 0;
                for (let i = 0; i < full.length; i++) {
                    if (Math.abs(full[i] - clipped[i]) > 8) changes++;
                }
                if (changes > 12) throw Error('Ground LOD changed ' + changes + ' colour channels at ' + t);
            }
            if (extra <= 0) throw Error('No ground geometry was culled');
        }
        return { frames, pulling };
    }, [instanced, prepass]);
    await page.close();
    assert.deepEqual(errors, []);
    return frames;
}

try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const { frames: before, pulling: regular } = await capture(false);
    const { frames: after, pulling } = await capture(true);
    const { frames: prepass } = await capture(true, true);
    assert.deepEqual(pulling.triangles, regular.triangles, 'Geometry changed while pulling coaches');
    assert(pulling.calls < regular.calls);
    const work = Object.values(pulling.triangles).reduce((a, b) => a + b, 0);
    console.log(`Knapford at 46 s, ${pulling.calls} draws and ${work} triangles across all passes`);
    assert.equal(after.length, before.length);
    assert(after.some((frame) => frame.triangles['Coach reflection']));
    assert(after.some((frame) => frame.triangles.ShadowMap2D_DEPTH));
    for (const [i, frame] of after.entries()) {
        assert(!frame.triangles.SceneLinearDepthTexture && prepass[i].triangles.SceneLinearDepthTexture);
        assert(frame.calls < prepass[i].calls, 'Expected fewer draws with shared depth at ' + frame.time);
        for (const pass of ['SceneColor', 'ShadowMap2D_DEPTH', 'Coach reflection']) {
            assert.equal(frame.triangles[pass], prepass[i].triangles[pass], pass + ' changed at ' + frame.time);
        }
        assert.deepEqual(frame.triangles, before[i].triangles, 'Geometry changed at ' + frame.time);
        assert(frame.calls <= before[i].calls, 'More draw calls at ' + frame.time);
    }
    const total = (frames, key) => frames.reduce((sum, frame) => sum + frame[key], 0);
    const original = total(before, 'calls');
    const optimized = total(after, 'calls');
    const batches = total(after, 'batches');
    assert(batches > 0 && optimized < original);
    const triangles = after.flatMap((f) => Object.values(f.triangles)).reduce((a, b) => a + b, 0);
    console.log(`${after.length} shots, ${original} → ${optimized} draws, ${batches} multi-instance draws`);
    console.log(`Average ${Math.round(optimized / after.length)} draws and ${Math.round(triangles / after.length)} triangles per shot midpoint`);
} finally {
    await browser?.close();
    await server.close();
}
