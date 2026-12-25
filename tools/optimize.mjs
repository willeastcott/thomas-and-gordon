import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions';
import basis from '@gpu-tex-enc/basis/package.json' with { type: 'json' };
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
// Use the package's portable binary for this host. Batch the PNGs in a
// private directory so a parallel build cannot pick up stale KTX2 files.
const bin = basis.bin[`basisu-${process.platform}-${process.arch}`];
if (!bin) throw new Error(`No Basis encoder for ${process.platform}-${process.arch}`);
const encoder = fileURLToPath(new URL(bin, import.meta.resolve('@gpu-tex-enc/basis/package.json')));
function encodeOcclusion(model) {
    const textures = model.getRoot().listTextures();
    const dir = mkdtempSync(join(tmpdir(), 'railway-ao-'));
    try {
        const files = textures.map((texture, i) => {
            if (texture.getMimeType() !== 'image/png' || !texture.getName().endsWith(' AO')) {
                throw new Error('Expected grayscale AO input for ' + texture.getName());
            }
            const file = i + '.png';
            writeFileSync(join(dir, file), texture.getImage());
            return file;
        });
        // ETC1S is the default Basis mode. Visibility and all its mipmaps are linear.
        // The bundled Linux encoder predates -parallel and defaults to a texture array.
        const batch = process.platform === 'linux' ? '-individual' : '-parallel';
        execFileSync(encoder, ['-ktx2', '-q', '192', '-linear', '-mipmap', '-mip_linear', batch, ...files],
            { cwd: dir, windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
        textures.forEach((texture, i) => {
            texture.setImage(readFileSync(join(dir, i + '.ktx2'))).setMimeType('image/ktx2');
        });
        model.createExtension(KHRTextureBasisu).setRequired(true);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

await MeshoptEncoder.ready;
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu])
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
    encodeOcclusion(model);
    const packed = gzipSync(await io.writeBinary(model), { level: 9 });
    writeFileSync(new URL('../public/media/' + name + '.glb.gz', import.meta.url), packed);
    console.log(name, model.getRoot().listNodes().length, 'parts,', packed.length, 'bytes');
    return packed.length;
}
const total = await pack('intro') + await pack('railway');
console.log('MeshOpt + Basis ETC1S (192) + gzip:', input.length, '→', total, 'bytes');
