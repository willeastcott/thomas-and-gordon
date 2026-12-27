import * as pc from 'playcanvas';
import { app, copyBakedAO, inView, node, sun } from './engine.js';

// Only fixed, opaque props. Foliage still bends in the vertex shader.
const scenery = new Set([
    'Fence', 'Hedge', 'Elm', 'Post', 'House', 'Grass', 'Rails', 'Sleepers',
    'Ballast', 'Loose stone', 'Station', 'BayBraces', 'Roundhouse bay', 'Bench'
]);

// PlayCanvas assumes uniform scale for instanced normals. Our elms
// and some houses stretch along one axis. Their transforms have no shear,
// so the reciprocal squared axis lengths give the inverse transpose.
function scaledNormals(material) {
    const chunks = material.getShaderChunks();
    if (chunks.has('normalVS')) return;
    material.shaderChunksVersion = '2.25';
    chunks.set(
        'normalVS',
        `
        #if defined(INSTANCING) && !defined(SHADOW_PASS)
            mat3 dNormalMatrix;
            vec3 getNormal() {
                mat3 m = mat3(dModelMatrix);
                dNormalMatrix = mat3(m[0] / dot(m[0], m[0]),
                                     m[1] / dot(m[1], m[1]),
                                     m[2] / dot(m[2], m[2]));
                return normalize(dNormalMatrix * getLocalNormal(vertex_normal));
            }
        #else
            ${pc.ShaderChunks.get(app.graphicsDevice).get('normalVS')}
        #endif
    `
    );
    material.update();
}

function instanceView(entity, source, items, views, slot, moving = false) {
    const { mesh, material } = source;
    const device = app.graphicsDevice;
    const visibleAt = material.visibleAt;
    const buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), items.length, {
        usage: pc.BUFFER_DYNAMIC
    });
    const matrices = new Float32Array(buffer.lock());
    const previous = [];
    const bounds = new pc.BoundingBox();
    const batch = new pc.MeshInstance(mesh, material, entity);
    copyBakedAO(source, batch);
    batch.setInstancing(buffer, true);
    if (moving) batch.flipFacesFactor = items[0].node.worldScaleSign;
    entity.once('destroy', () => buffer.destroy());
    batch.isVisibleFunc = (camera) => {
        let index = views.indexOf(camera);
        if (index < 0) index = views.push(camera) - 1;
        if (index !== slot) return false;

        // Static lists need uploading only when the selection changes.
        // Articulated parts share their original, animated scene nodes.
        let count = 0;
        let changed = false;
        for (const item of items) {
            if (moving ? !item.node.enabled : !item.parent.enabled) continue;
            const box = moving ? item.aabb : item.bounds;
            if (!inView(camera, box)) continue;
            if (visibleAt && !visibleAt(moving ? item.node.getWorldTransform().data : item.matrix)) continue;
            if (moving || previous[count] !== box) {
                previous[count] = box;
                matrices.set(moving ? item.node.getWorldTransform().data : item.matrix, count * 16);
                changed = true;
            }
            count++;
        }
        if (!count) return false;
        if (changed) buffer.unlock(0, count * buffer.format.size);
        if (changed || count !== batch.instancingCount) {
            // The directional light fits its depth range to visible casters.
            bounds.copy(previous[0]);
            for (let i = 1; i < count; i++) bounds.add(previous[i]);
            batch.setCustomAabb(bounds);
            batch.instancingCount = count;
        }
        return true;
    };
    return batch;
}

function stretched(source) {
    const { x, y, z } = source.getLocalScale();
    return x !== y || x !== z;
}

// Each view keeps its own instance list until the frame is complete.
// Shader precompilation can use a different mirror between real frames.
function viewSlots() {
    const views = [];
    const reset = () => { views.length = 0; };
    app.on('prerender', reset);
    app.on('postrender', reset);
    return views;
}

// Batch the moving arms, legs and opaque door leaves. Keep the original
// pivots for walking, boarding and seating. Left and right limbs must go
// into separate draws because a mirrored transform reverses the winding.
export function instanceBoarding(parts) {
    const groups = new Map();
    for (const entity of parts) {
        const part = entity.render.meshInstances[0];
        const key = [part.mesh.id, part.material.id, entity.worldScaleSign].join('/');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(part);
    }
    const views = viewSlots();
    for (const items of groups.values()) {
        if (items.length < 2) continue;
        const { material, node: source } = items[0];
        const entity = node(source.name.endsWith('Door') ? 'Express doors' : 'Boarding passengers');
        scaledNormals(material);
        const batches = Array.from({ length: 2 + sun.light.numCascades }, (_, slot) =>
            instanceView(entity, items[0], items, views, slot, true)
        );
        entity.addComponent('render', { meshInstances: batches, castShadows: true });
        for (const part of items) part.node.render.enabled = false;
    }
}

export function instanceScenery() {
    const groups = new Map();
    for (const component of app.root.findComponents('render')) {
        const { entity, meshInstances, castShadows } = component;
        if (!scenery.has(entity.name) || !entity.enabled || !component.enabled) continue;
        if (entity.children.length || meshInstances.length !== 1 || entity.worldScaleSign < 0) continue;
        if (meshInstances[0].drawCommands) continue; // Each ground strip has its own visible ranges.
        const { mesh, material } = meshInstances[0];
        const key = [entity.name, mesh.id, material.id, castShadows].join('/');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entity);
    }

    const views = viewSlots();
    for (const sources of groups.values()) {
        // The turnout is a single curved mesh. Let its textured ballast
        // share the instanced track shader instead of compiling another.
        if (sources.length < 2 && sources[0].name !== 'Ballast') continue;
        const { meshInstances, castShadows } = sources[0].render;
        const { material } = meshInstances[0];
        // All baked buildings and furniture can share the same two lit
        // programs (main camera and windows), including stretched houses.
        if (material.aoMap || sources.some(stretched)) scaledNormals(material);
        // Keep the original name so coachReflections picks up the batch.
        const entity = node(sources[0].name);
        const items = sources.map((source) => ({
            parent: source.parent,
            matrix: source.getWorldTransform().data.slice(),
            bounds: source.render.meshInstances[0].aabb.clone()
        }));
        const batches = Array.from({ length: 2 + (castShadows ? sun.light.numCascades : 0) }, (_, slot) =>
            instanceView(entity, meshInstances[0], items, views, slot)
        );
        entity.addComponent('render', { meshInstances: batches, castShadows });
        for (const source of sources) source.destroy();
    }
}
