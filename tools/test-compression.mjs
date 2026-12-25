import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions';
import { read, KHR_DF_MODEL_ETC1S, KHR_DF_TRANSFER_LINEAR, KHR_SUPERCOMPRESSION_BASISLZ } from 'ktx-parse';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const source = gunzipSync(readFileSync(new URL('../models/railway.glb.gz', import.meta.url)));
const original = (await io.readBinary(source)).getRoot();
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
    assert.equal(decoded.listNodes().length, decoded.listTextures().length);
    for (const node of decoded.listNodes()) {
        assert(!nodes.has(node.getName()), 'Duplicate asset ' + node.getName());
        nodes.set(node.getName(), node);
    }
}
assert(total < source.length);
assert.equal(nodes.size, original.listNodes().length);

for (const node of original.listNodes()) {
    const name = node.getName();
    const copy = nodes.get(name);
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
    const indices = new Uint32Array(a.getIndices().getArray());
    const [remap] = MeshoptEncoder.reorderMesh(indices, true, true);
    const actual = b.getIndices().getArray();
    assert.equal(indices.length, actual.length);
    // The triangle codec can rotate corners, but must preserve winding.
    for (let i = 0; i < indices.length; i += 3) {
        const k = indices[i] === actual[i] ? 0 : indices[i] === actual[i + 1] ? 1 : 2;
        for (let j = 0; j < 3; j++) {
            if (indices[i + j] !== actual[i + (k + j) % 3]) assert.fail(name + ' triangle ' + i / 3);
        }
    }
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
console.log('Verified MeshOpt geometry, pivots and linear ETC1S AO mipmaps on', nodes.size, 'parts.');
