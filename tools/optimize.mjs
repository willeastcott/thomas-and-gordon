import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { prune, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

// Keep the full-precision export available for Blender and geometry checks.
// Shared models live in the opening library and stay resident for the story.
const input = readFileSync(new URL('../models/railway.glb.gz', import.meta.url));
const source = gunzipSync(input);
const intro = new Set([
    'Thomas', 'TWhistle', 'TLid', 'TBuffer', 'Tr0', 'Tr1', 'TeyeL', 'TeyeR', 'Tgrin',
    'TeakCoach', 'TeakCoachGlass', 'TeakAxle', 'Annie', 'Clarabel',
    'SignalBox', 'Bench', 'Driver', 'Lady', 'LadyArm', 'LadyLeg'
]);
for (let i = 0; i < 6; i++) {
    intro.add('Tw' + i);
    intro.add('TyreTw' + i);
}
await MeshoptEncoder.ready;
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
async function pack(name) {
    const model = await io.readBinary(source);
    for (const node of model.getRoot().listNodes()) {
        if (intro.has(node.getName()) !== (name === 'intro')) node.dispose();
    }

    // Position quantisation would change the pivot space used by the
    // wheels and valve gear. Keep those coordinates exact.
    await model.transform(
        prune({ keepAttributes: true, keepSolidTextures: true }),
        reorder({ encoder: MeshoptEncoder, target: 'size' }),
        quantize({ pattern: /^(NORMAL|TEXCOORD_[01])$/, quantizeNormal: 16, quantizeTexcoord: 16 })
    );
    model.createExtension(KHRMeshQuantization).setRequired(true);
    model.createExtension(EXTMeshoptCompression).setRequired(true);
    const packed = gzipSync(await io.writeBinary(model), { level: 9 });
    writeFileSync(new URL('../public/media/' + name + '.glb.gz', import.meta.url), packed);
    console.log(name, model.getRoot().listNodes().length, 'parts,', packed.length, 'bytes');
    return packed.length;
}
const total = await pack('intro') + await pack('railway');
console.log('MeshOpt + gzip:', input.length, '→', total, 'bytes');
