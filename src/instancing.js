import * as pc from 'playcanvas';
import { app, node, sun } from './engine.js';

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

function instanceView(entity, mesh, material, items, views, slot) {
    const device = app.graphicsDevice;
    const buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), items.length, {
        usage: pc.BUFFER_DYNAMIC
    });
    const matrices = new Float32Array(buffer.lock());
    const previous = [];
    const bounds = new pc.BoundingBox();
    const batch = new pc.MeshInstance(mesh, material, entity);
    batch.setInstancing(buffer, true);
    entity.once('destroy', () => buffer.destroy());
    batch.isVisibleFunc = (camera) => {
        let index = views.indexOf(camera);
        if (index < 0) index = views.push(camera) - 1;
        if (index !== slot) return false;

        // Keep the original per-object frustum and distance tests. Only
        // upload a new list when the visible selection actually changes.
        let count = 0;
        let changed = false;
        for (const item of items) {
            if (!item.parent.enabled || !camera.frustum.containsAabb(item.bounds)) continue;
            if (previous[count] !== item) {
                previous[count] = item;
                matrices.set(item.matrix, count * 16);
                changed = true;
            }
            count++;
        }
        if (!count) return false;
        if (changed) buffer.unlock(0, count * buffer.format.size);
        if (changed || count !== batch.instancingCount) {
            // The directional light fits its depth range to visible casters.
            bounds.copy(previous[0].bounds);
            for (let i = 1; i < count; i++) bounds.add(previous[i].bounds);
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

export function instanceScenery() {
    const groups = new Map();
    for (const component of app.root.findComponents('render')) {
        const { entity, meshInstances, castShadows } = component;
        if (!scenery.has(entity.name) || !entity.enabled || !component.enabled) continue;
        if (entity.children.length || meshInstances.length !== 1 || entity.worldScaleSign < 0) continue;
        const { mesh, material } = meshInstances[0];
        const key = [entity.name, mesh.id, material.id, castShadows].join('/');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entity);
    }

    // PlayCanvas culls all views before drawing. The main and coach cameras
    // and each sun cascade need independent instance lists until frame end.
    const views = [];
    // Shader preparation can cull a different mirror between real frames.
    // Each cull needs both non-shadow slots available.
    const resetViews = () => { views.length = 0; };
    app.on('prerender', resetViews);
    app.on('postrender', resetViews);
    for (const sources of groups.values()) {
        // The turnout is a single curved mesh. Let its textured ballast
        // share the instanced track shader instead of compiling another.
        if (sources.length < 2 && sources[0].name !== 'Ballast') continue;
        const { meshInstances, castShadows } = sources[0].render;
        const { mesh, material } = meshInstances[0];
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
            instanceView(entity, mesh, material, items, views, slot)
        );
        entity.addComponent('render', { meshInstances: batches, castShadows });
        for (const source of sources) source.destroy();
    }
}
