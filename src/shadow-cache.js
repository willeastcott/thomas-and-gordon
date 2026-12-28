import { BLEND_NONE, Mat4, RenderTarget, Texture } from 'playcanvas';

// Cache the rigid part of a fitted sun map, at its original precision.
// The engine still fits and culls every frame. Any change in the light's
// view, clip range or caster selection must be respected before drawing.
export function cacheShadows(app, sun) {
    const device = app.graphicsDevice;
    const renderer = app.renderer.shadowRenderer;
    const submit = renderer.submitCasters;
    const projection = device.scope.resolve('matrix_viewProjection');
    const previous = new Mat4(), current = new Mat4();
    const records = new WeakMap();
    const fixed = [], live = [];
    let source, depth, frame = 0, cached = 0, generation = 0;

    function release() {
        if (depth) {
            depth.destroyTextureBuffers();
            depth.destroy();
            depth = null;
        }
    }
    device.on('devicelost', () => { source = null; });
    app.once('destroy', release);

    // Buildings, props and parked vehicles can share a snapshot. Check
    // the actual transform and index range, including the independent
    // shadow LOD. Wind, morphs and articulated batches always draw live.
    function stationary(mi, camera) {
        const { material, mesh, instancingData } = mi;
        if (material.movesVertices || material.alphaTest || material.opacityMap || material.blendType !== BLEND_NONE ||
            mi.skinInstance || mi.morphInstance || (instancingData && mi.shadowRevision === undefined)) return false;
        const primitive = mesh.primitive[mi.renderStyle];
        const cmd = mi.getDrawCommands(camera);
        if (cmd && (cmd.count !== 1 || !cmd.impl.glCounts)) return false;
        const count = cmd ? cmd.impl.glCounts[0] : primitive.count;
        const base = cmd ? cmd.impl.glOffsetsBytes[0] : primitive.base;
        const world = mi.node.getWorldTransform();
        let rec = records.get(mi);
        if (!rec) {
            rec = { matrix: new Mat4() };
            records.set(mi, rec);
        }
        const same = rec.frame === frame - 1 && rec.mesh === mesh && rec.count === count && rec.base === base &&
            rec.revision === mi.shadowRevision && rec.cull === material.cull && rec.matrix.equals(world);
        rec.frame = frame;
        if (!same) {
            rec.saved = -1;
            rec.mesh = mesh;
            rec.count = count;
            rec.base = base;
            rec.revision = mi.shadowRevision;
            rec.cull = material.cull;
            rec.matrix.copy(world);
        }
        rec.triangles = count / 3 * (mi.instancingCount || 1);
        return same;
    }

    // Hook only the submission step, after PlayCanvas has set the final
    // shadow projection and depth bias. Keep the original PCF sampling.
    renderer.submitCasters = function (casters, light, camera) {
        const target = camera.renderTarget;
        if (light !== sun || !light.shadowBounds || device._precompilePass || device.renderTarget !== target ||
            !target.depthBuffer || target.samples !== 1) {
            source = null;
            return submit.call(this, casters, light, camera);
        }

        frame++;
        current.set(projection.getValue());
        const match = source === target && previous.equals(current);
        source = target;
        if (!match) {
            cached = 0;
            previous.copy(current);
            return submit.call(this, casters, light, camera);
        }

        fixed.length = live.length = 0;
        let triangles = 0, reused = 0;
        for (const mi of casters) {
            if (stationary(mi, camera)) {
                fixed.push(mi);
                const rec = records.get(mi);
                triangles += rec.triangles;
                if (rec.saved === generation) reused++;
            } else live.push(mi);
        }

        // A depth copy still costs bandwidth. Skip small collections.
        if (fixed.length < 8 && triangles < 20000) {
            cached = 0;
            return submit.call(this, casters, light, camera);
        }

        // All saved casters must still be visible and unchanged. New
        // arrivals can be drawn on top until the next rebuild.
        if (cached && reused === cached) {
            for (const mi of fixed) {
                if (records.get(mi).saved !== generation) live.push(mi);
            }
            if (!target.copy(depth, false, true)) return submit.call(this, casters, light, camera);
        } else {
            // Keep one depth texture. WebGL's 1:1 blit is clipped by the
            // shadow viewport scissor when a later shot uses a smaller map.
            if (!depth || depth.width < target.width || depth.depthBuffer.format !== target.depthBuffer.format) {
                release();
                depth = new RenderTarget({
                    depthBuffer: new Texture(device, {
                        name: 'Static shadows', format: target.depthBuffer.format, mipmaps: false,
                        width: target.width, height: target.height
                    })
                });
            }
            submit.call(this, fixed, light, camera);
            const framebuffer = device.activeFramebuffer;
            // Saving changes the device's tracked draw framebuffer.
            const saved = depth.copy(target, false, true);
            device.setFramebuffer(framebuffer);
            cached = saved ? fixed.length : 0;
            generation++;
            for (const mi of fixed) records.get(mi).saved = generation;
        }
        submit.call(this, live, light, camera);
    };
}
