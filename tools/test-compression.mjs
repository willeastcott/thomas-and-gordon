import assert from 'node:assert/strict';
import { readLibraries } from './libraries.mjs';
import { facingRanges, surfaceRanges } from './facing.mjs';
import { depthIndices } from './depth-proxy.mjs';
import { vehicleIndices } from './vehicle-lod.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions';
import { read, KHR_DF_MODEL_ETC1S, KHR_DF_TRANSFER_LINEAR, KHR_SUPERCOMPRESSION_BASISLZ } from 'ktx-parse';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const sources = readLibraries();
const original = [];
for (const { glb } of sources) original.push(...(await io.readBinary(glb)).getRoot().listNodes());
const rigs = (await io.readBinary(readFileSync(new URL('../models/faces.glb', import.meta.url)))).getRoot();
assert.deepEqual(readdirSync(new URL('../dist/media/', import.meta.url)).filter((file) => file.endsWith('.glb')).sort(),
    ['intro.glb', 'railway.glb']);
const offline = readFileSync(new URL('../Thomas and Gordon.html', import.meta.url), 'utf8');
const nodes = new Map();
let total = 0;
for (const name of ['intro', 'railway']) {
    const packed = readFileSync(new URL('../dist/media/' + name + '.glb', import.meta.url));
    const prefix = 'window.' + name + 'URL="data:application/gzip;base64,';
    const start = offline.indexOf(prefix);
    assert(start >= 0, 'Missing offline gzip data for ' + name);
    const payload = offline.slice(start + prefix.length, offline.indexOf('"', start + prefix.length));
    assert(gunzipSync(Buffer.from(payload, 'base64')).equals(packed), 'Offline and web GLBs differ for ' + name);
    total += packed.length;
    const decoded = (await io.readBinary(packed)).getRoot();
    assert(decoded.listExtensionsRequired().some((e) => e.extensionName === 'KHR_texture_basisu'));
    // The distant batches reuse source geometry and share one extra AO
    // atlas per library. Check the packed recipes and every UV rectangle.
    assert.equal(decoded.listNodes().length + 1, decoded.listTextures().length);
    const atlas = decoded.listMaterials().find(m => m.getExtras().vehicles);
    const { vehicles, tiles } = atlas.getExtras();
    const image = read(atlas.getOcclusionTexture().getImage());
    assert.equal(image.supercompressionScheme, KHR_SUPERCOMPRESSION_BASISLZ);
    assert.equal(image.dataFormatDescriptor[0].transferFunction, KHR_DF_TRANSFER_LINEAR);
    assert.deepEqual(Object.keys(vehicles).sort(), name === 'intro' ?
        ['Annie', 'Clarabel', 'Thomas'] : ['Coach', 'Gordon', 'Mineral']);
    for (const parts of Object.values(vehicles)) {
        assert(parts.length > 1 && parts.length <= 64);
        for (const part of parts) {
            assert(decoded.listNodes().some(n => n.getName() === part), part);
            const [u, v, w, h] = tiles[part];
            assert(u > 0 && v > 0 && w > 0 && h > 0 && u + w < 1 && v + h < 1, part);
        }
    }
    assert.equal(decoded.listMeshes().length, decoded.listNodes().length);
    const faces = decoded.listNodes().filter((node) => node.getMesh().listPrimitives()[0].listTargets().length);
    assert.deepEqual(faces.map((n) => n.getName()), [name === 'intro' ? 'Tface' : 'Gface']);
    for (const node of decoded.listNodes()) {
        assert(!nodes.has(node.getName()), 'Duplicate asset ' + node.getName());
        nodes.set(node.getName(), node);
    }
}
assert(total < sources.reduce((sum, { glb }) => sum + glb.length, 0));
// The 14 master sculpts are replaced by two rigs. Only the sour maps remain.
assert(!nodes.has('Shed'), 'The old straight shed is no longer used');
assert.equal(nodes.size, original.length - 14 + 2 - 1);

// Between the drooping and closed poses the mesh should expose a single
// opening per eye. A second strip of exposed eyeball means the lid cut through it.
function checkTiredLids(mesh) {
    const [face] = mesh.listPrimitives();
    const base = face.getAttribute('POSITION').getArray();
    const names = mesh.getExtras().targetNames;
    const delta = (name) => face.listTargets()[names.indexOf(name)].getAttribute('POSITION').getArray();
    const tired = delta('Spent'), closed = delta('Sleeping');
    const columns = new Map();
    // Measure against the eye pivots shipped with this engine.
    const eyeX = 0.403;
    const [xLeft, eyeHeight, eyeDepth] = nodes.get('TeyeL').getTranslation();
    const [xRight] = nodes.get('TeyeR').getTranslation();
    const scale = (xRight - xLeft) / (2 * eyeX);
    assert(scale > 0 && Math.abs(xLeft + xRight) < 1e-6);
    for (let i = 0; i < base.length; i += 3) {
        const x = base[i] / scale;
        if (Math.abs(Math.abs(x) - eyeX) > 0.14 || !closed[i + 1]) continue;
        if (!columns.has(x)) columns.set(x, []);
        columns.get(x).push(i);
    }
    for (const sign of [-1, 1]) assert([...columns.keys()].some((x) => x * sign > 0), 'Missing lid profiles');
    for (const [x, column] of columns) {
        column.sort((a, b) => base[a + 1] - base[b + 1]);
        const radiusSq = 0.256 ** 2 - (Math.abs(x) - eyeX) ** 2;
        for (let step = 0; step <= 80; step++) {
            const t = step / 80;
            const at = (i) => base[i] + (1 - t) * tired[i] + t * closed[i];
            let openings = 0, inside = false;
            for (const i of column) {
                // In the local coordinates used by thomas_face in faces.py.
                const z = (at(i + 1) - eyeHeight) / scale;
                const depth = (at(i + 2) - eyeDepth) / scale;
                const exposed = z * z + depth * depth < radiusSq;
                if (exposed && !inside) openings++;
                inside = exposed;
            }
            assert(openings <= 1, 'Split eyelid at x=' + x + ', closure=' + t);
            if (t === 0 || t === 1) assert.equal(openings, 1 - t);
        }
    }
}
checkTiredLids(nodes.get('Tface').getMesh());

// Trace the lower edge of the mouth pocket through a full pant. A spike
// shows up as a sharp reversal between two neighbouring lip segments.
function checkPantingLip(mesh) {
    const [face] = mesh.listPrimitives();
    const base = face.getAttribute('POSITION').getArray();
    const uv = face.getAttribute('TEXCOORD_0');
    const names = mesh.getExtras().targetNames;
    const delta = (name) => face.listTargets()[names.indexOf(name)].getAttribute('POSITION').getArray();
    const pant = delta('Pant'), sigh = delta('Sigh'), spent = delta('Spent');
    const floor = new Map();
    for (let i = 0; i < base.length; i += 3) {
        // The entire recessed pocket samples one dark texel in the AO chart.
        const [u, v] = uv.getElement(i / 3, []);
        if (Math.abs(u - 0.418) > 0.0001 || Math.abs(v - 0.734) > 0.0001) continue;
        const prev = floor.get(base[i]);
        if (prev === undefined || base[i + 1] < base[prev + 1]) floor.set(base[i], i);
    }
    const rim = [...floor.values()].sort((a, b) => base[a] - base[b]);
    assert(rim.length >= 20, 'Missing lower lip profile');
    for (let step = 0; step <= 40; step++) {
        const t = step / 40;
        const at = (i) => base[i] + spent[i] + (1 - t) * sigh[i] + t * pant[i];
        let last;
        for (let j = 1; j < rim.length; j++) {
            const a = rim[j - 1], b = rim[j];
            const angle = Math.atan2(at(b + 1) - at(a + 1), at(b) - at(a));
            if (j > 1) assert(Math.abs(angle - last) < Math.PI / 4, 'Lower lip spike at x=' + at(a) + ', pant=' + t);
            last = angle;
        }
    }
}
checkPantingLip(nodes.get('Tface').getMesh());

function checkIndices(copy, b, indices) {
    const name = copy.getName();
    const facing = facingRanges(name, indices, b.getAttribute('POSITION').getArray());
    assert.deepEqual(copy.getExtras().facing, facing, name + ' camera and sun ranges');
    const depth = depthIndices(name, indices, b.getAttribute('POSITION').getArray(), b.listTargets());
    const original = indices;
    if (['Thomas', 'Gordon', 'Gframe', 'Tface', 'Gface', 'TeakCoach', 'Coach', 'Mineral'].includes(name)) {
        const { near, medium, low } = copy.getExtras();
        const end = b.getIndices().getCount();
        assert(near && medium && low, name + ' missing vehicle detail tier');
        assert(indices.length > medium.start - near.start && medium.start - near.start > low.start - medium.start &&
            low.start - medium.start > end - low.start, name + ' tiers must reduce triangles');
    }
    assert.deepEqual(copy.getExtras().depth, depth?.extras, name + ' depth range');
    if (depth) {
        assert(depth.proxy.length > 0 && depth.proxy.length < indices.length, name + ' depth proxy');
        const both = new Uint32Array(indices.length + depth.proxy.length);
        both.set(indices);
        both.set(depth.proxy, indices.length);
        indices = both;
    }
    for (const tier of ['near', 'medium', 'low', 'distant']) {
        const surface = vehicleIndices(name, b, original, tier);
        const ranges = surface && surfaceRanges(name, surface, b.getAttribute('POSITION').getArray(), indices.length);
        assert.deepEqual(copy.getExtras()[tier], ranges, name + ' ' + tier + ' range');
        if (!surface) continue;
        const combined = new Uint32Array(indices.length + surface.length);
        combined.set(indices);
        combined.set(surface, indices.length);
        indices = combined;
    }
    const actual = b.getIndices().getArray();
    assert.equal(indices.length, actual.length);
    // The triangle codec can rotate corners, but must preserve winding.
    for (let i = 0; i < indices.length; i += 3) {
        const k = indices[i] === actual[i] ? 0 : indices[i] === actual[i + 1] ? 1 : 2;
        for (let j = 0; j < 3; j++) {
            if (indices[i + j] !== actual[i + (k + j) % 3]) assert.fail(name + ' triangle ' + i / 3);
        }
    }
}

for (const node of original) {
    const name = node.getName();
    if (name === 'Shed') continue;
    const plate = /^[TG](grin|smug|sour|tired|gasp|doze|exhausted|yawn)$/.test(name);
    if (plate) {
        assert(!nodes.has(name), 'Legacy face still shipped: ' + name);
        if (!name.endsWith('sour')) continue;
    }
    const copy = nodes.get(plate ? name[0] + 'face' : name);
    for (const [key, value] of Object.entries(node.getExtras())) {
        assert.deepEqual(copy.getExtras()[key], value, name + ' lost ' + key + ' during compression');
    }
    const matrix = node.getMatrix();
    assert(copy.getMatrix().every((value, i) => value === matrix[i]), name + ' pivot');
    const [a] = node.getMesh().listPrimitives();
    const [b] = copy.getMesh().listPrimitives();
    // The distributed maps are lossy. Check the binding and the actual KTX2
    // payload against the original image instead of comparing encoded bytes.
    const originalAO = a.getMaterial().getOcclusionTexture();
    const ao = b.getMaterial().getOcclusionTexture();
    assert.equal(ao.getName(), originalAO.getName(), name);
    assert.equal(ao.getMimeType(), 'image/ktx2', name);
    const map = read(ao.getImage());
    assert.deepEqual([map.pixelWidth, map.pixelHeight], originalAO.getSize(), name);
    assert.equal(map.supercompressionScheme, KHR_SUPERCOMPRESSION_BASISLZ, name);
    assert.equal(map.dataFormatDescriptor[0].colorModel, KHR_DF_MODEL_ETC1S, name);
    assert.equal(map.dataFormatDescriptor[0].transferFunction, KHR_DF_TRANSFER_LINEAR, name);
    assert.equal(map.levels.length, 1 + Math.floor(Math.log2(Math.max(map.pixelWidth, map.pixelHeight))), name);
    assert(map.levels.every((level) => level.levelData.length > 0), name);
    if (plate) {
        // The prepacked rig is already quantized. No second pass should
        // change its base geometry, target order or facial deltas.
        const mesh = rigs.listNodes().find((n) => n.getName() === name[0] + 'reply').getMesh();
        const [rig] = mesh.listPrimitives();
        assert.deepEqual(copy.getMesh().getExtras().targetNames, mesh.getExtras().targetNames);
        assert.equal(b.listTargets().length, rig.listTargets().length);
        checkIndices(copy, b, rig.getIndices().getArray());
        for (const [i, target] of [rig, ...rig.listTargets()].entries()) {
            const packed = i === 0 ? b : b.listTargets()[i - 1];
            for (const semantic of target.listSemantics()) {
                assert.deepEqual(packed.getAttribute(semantic).getArray(), target.getAttribute(semantic).getArray());
            }
        }
        continue;
    }
    const indices = new Uint32Array(a.getIndices().getArray());
    const [remap] = MeshoptEncoder.reorderMesh(indices, true, true);
    checkIndices(copy, b, indices);
    for (const semantic of a.listSemantics()) {
        const before = a.getAttribute(semantic);
        const after = b.getAttribute(semantic);
        assert.equal(before.getCount(), after.getCount());
        const normal = semantic === 'NORMAL';
        const uv = semantic.startsWith('TEXCOORD_');
        const scale = normal ? 32767 : uv ? 65535 : 1;
        const width = before.getElementSize();
        const src = before.getArray(), dst = after.getArray();
        if (normal || uv) assert(after.getNormalized() && dst.BYTES_PER_ELEMENT === 2);
        for (let i = 0; i < src.length; i++) {
            const j = remap[Math.floor(i / width)] * width + i % width;
            // Quantised values may round either way at an exact half-step.
            const error = Math.abs(src[i] * scale - dst[j]);
            if (!(error <= (scale === 1 ? 0 : 0.5))) assert.fail(name + ' ' + semantic + ' component ' + i);
        }
    }
}
console.log('Verified both shared face rigs, MeshOpt geometry, pivots and linear ETC1S AO mipmaps on', nodes.size, 'parts.');
