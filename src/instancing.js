import {
    BUFFER_DYNAMIC, BoundingBox, MeshInstance, SEMANTIC_ATTR13, SEMANTIC_ATTR8, SEMANTIC_ATTR9,
    ShaderChunks, TYPE_FLOAT32, TYPE_UINT8, VertexBuffer, VertexFormat
} from 'playcanvas';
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
            ${ShaderChunks.get(app.graphicsDevice).get('normalVS')}
        #endif
    `
    );
    material.shaderChunks.wgsl.set(
        'normalVS',
        `
        #if defined(INSTANCING) && !defined(SHADOW_PASS)
            var<private> dNormalMatrix: mat3x3f;
            fn getNormal() -> vec3f {
                let m = mat3x3f(dModelMatrix[0].xyz, dModelMatrix[1].xyz, dModelMatrix[2].xyz);
                dNormalMatrix = mat3x3f(m[0] / dot(m[0], m[0]),
                                     m[1] / dot(m[1], m[1]),
                                     m[2] / dot(m[2], m[2]));
                return normalize(dNormalMatrix * getLocalNormal(vertex_normal));
            }
        #else
            ${ShaderChunks.get(app.graphicsDevice, 'wgsl').get('normalVS')}
        #endif
    `
    );
    material.update();
}

function instanceView(entity, source, items, views, slot, moving = false, layout = null) {
    const { mesh, material } = source;
    const device = app.graphicsDevice;
    const visibleAt = material.visibleAt;
    const format = layout?.format ?? VertexFormat.getDefaultInstancingFormat(device);
    const stride = format.size / 4;
    const buffer = new VertexBuffer(device, format, items.length, {
        usage: BUFFER_DYNAMIC
    });
    const matrices = new Float32Array(buffer.lock());
    const attributes = layout?.fabricKey ? new Uint8Array(matrices.buffer) : matrices;
    const previous = [];
    const bounds = new BoundingBox();
    const batch = new MeshInstance(mesh, material, entity);
    copyBakedAO(source, batch);
    if (layout?.fabricKey) batch.setParameter('fabricKey', layout.fabricKey(mesh));
    batch.setInstancing(buffer, true);
    if (!moving) batch.shadowRevision = 0;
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
                const offset = count * stride;
                matrices.set(moving ? item.node.getWorldTransform().data : item.matrix, offset);
                if (layout) layout.write(attributes, offset + 16, item);
                changed = true;
            }
            count++;
        }
        if (!count) return false;
        if (changed) buffer.unlock(0, count * buffer.format.size);
        if (changed || count !== batch.instancingCount) {
            if (!moving) batch.shadowRevision++;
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

// Keep PlayCanvas' four matrix attributes. The passenger batches add a
// pair of angles, the limb batches add fabric and skin (or shoe) colours.
function instanceFormat(attributes) {
    const device = app.graphicsDevice;
    const matrix = VertexFormat.getDefaultInstancingFormat(device).elements.map(e => ({
        semantic: e.name, components: e.numComponents, type: e.dataType
    }));
    return new VertexFormat(device, [...matrix, ...attributes]);
}

function passengerLayout() {
    return {
        format: instanceFormat([{ semantic: SEMANTIC_ATTR13, components: 2, type: TYPE_FLOAT32 }]),
        write(data, offset, part) {
            data[offset] = part.getParameter('headTurn')?.data ?? 0;
            data[offset + 1] = part.getParameter('hemSwing')?.data ?? 0;
        }
    };
}

// The cast exports one arm and one leg shape with two vertex colours
// each. Use the first outfit's geometry, UVs and AO for the whole group.
// The asset test checks that the colour regions match across costumes.
function limbLayout(limbs) {
    const { material } = limbs[0];
    const palettes = new Map();
    for (const part of limbs) {
        if (palettes.has(part.mesh)) continue;
        const colours = [];
        part.mesh.getColors(colours);
        const palette = colours.slice(0, 4);
        for (let i = 4; i < colours.length; i += 4) {
            if (colours[i] !== palette[0] || colours[i + 1] !== palette[1] || colours[i + 2] !== palette[2]) {
                palette.push(...colours.slice(i, i + 4));
                break;
            }
        }
        palettes.set(part.mesh, new Uint8Array(palette));
    }
    material.setAttribute('fabric', SEMANTIC_ATTR8);
    material.setAttribute('trim', SEMANTIC_ATTR9);
    material.shaderChunksVersion = '2.25';
    const chunks = material.getShaderChunks();
    chunks.set('litUserDeclarationVS', `
        #if defined(INSTANCING) && defined(VERTEX_COLOR)
            attribute vec4 fabric;
            attribute vec4 trim;
            uniform vec3 fabricKey;
        #endif
    `);
    chunks.set('litUserMainEndVS', `
        #if defined(INSTANCING) && defined(VERTEX_COLOR)
            vec3 diff = vertex_color.rgb - fabricKey;
            vVertexColor = gammaCorrectInput(dot(diff, diff) < 0.000001 ? fabric : trim);
        #endif
    `);
    material.shaderChunks.wgsl.set('litUserDeclarationVS', `
        #if defined(INSTANCING) && defined(VERTEX_COLOR)
            attribute fabric: vec4f;
            attribute trim: vec4f;
            uniform fabricKey: vec3f;
        #endif
    `);
    material.shaderChunks.wgsl.set('litUserMainEndVS', `
        #if defined(INSTANCING) && defined(VERTEX_COLOR)
            let diff = vertex_color.rgb - uniform.fabricKey;
            output.vVertexColor = gammaCorrectInputVec4(select(trim, fabric, dot(diff, diff) < 0.000001));
        #endif
    `);
    material.update();
    return {
        fabricKey: mesh => Float32Array.from(palettes.get(mesh).subarray(0, 3), c => c / 255),
        format: instanceFormat([SEMANTIC_ATTR8, SEMANTIC_ATTR9].map(semantic => ({
            semantic, components: 4, type: TYPE_UINT8, normalize: true
        }))),
        write(data, offset, part) {
            data.set(palettes.get(part.mesh), offset * 4);
        }
    };
}

// Keep the original pivots for walking, boarding and seating. Left and
// right limbs still need separate draws because their winding differs.
export function instanceBoarding(doors) {
    const groups = new Map();
    const limbs = [];
    const figures = app.root.findComponents('render').map(c => c.entity)
        .filter(e => e.name.startsWith('Person') ||
            (e.name === 'Billow' && /^(Person|Onlooker|Luggage barrow)/.test(e.parent.name)));
    for (const entity of [...doors, ...figures]) {
        const part = entity.render.meshInstances[0];
        let shape = part.mesh.id;
        if (entity.tags.has('limb')) {
            limbs.push(part);
            shape = entity.name.endsWith('Arm') ? 'arm' : 'leg';
        }
        const key = [shape, part.material.id, entity.worldScaleSign].join('/');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(part);
    }
    const views = viewSlots();
    const poses = passengerLayout();
    const colours = limbLayout(limbs);
    for (const items of groups.values()) {
        if (items.length < 2) continue;
        const { material, node: source } = items[0];
        const layout = source.tags.has('passenger') ? poses : source.tags.has('limb') ? colours : null;
        // The soft contact shadows are transparent and only seen by the main camera.
        const contact = source.name === 'Billow';
        const entity = node(contact ? 'Billow' : source.name.endsWith('Door') ? 'Express doors' : 'Boarding passengers');
        if (!contact) scaledNormals(material);
        const cameras = contact ? viewSlots() : views;
        const batches = Array.from({ length: contact ? 1 : 2 + sun.light.numCascades }, (_, slot) =>
            instanceView(entity, items[0], items, cameras, slot, true, layout)
        );
        const { castShadows, receiveShadows } = source.render;
        entity.addComponent('render', { meshInstances: batches, castShadows, receiveShadows });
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
