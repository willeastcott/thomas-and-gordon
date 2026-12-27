import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLibraries } from './libraries.mjs';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions';
import basis from '@gpu-tex-enc/basis/package.json' with { type: 'json' };
import { copyToDocument, prune, quantize, reorder, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { facingRanges, surfaceRanges } from './facing.mjs';
import { depthIndices } from './depth-proxy.mjs';
import { vehicleAtlas } from './merge-vehicles.mjs';
import { vehicleIndices } from './vehicle-lod.mjs';

// Keep the full-precision export available for Blender and geometry checks.
// Shared models live in the opening library and stay resident for the story.
const sources = readLibraries();
const proxyVersion = hash(readFileSync(new URL('./depth-proxy.mjs', import.meta.url)));
const intro = new Set([
    'Thomas', 'TWhistle', 'TLid', 'TBuffer', 'Tr0', 'Tr1', 'TeyeL', 'TeyeR', 'Tsour',
    'ThomasGlass', 'TCrew', 'TDriver', 'TFireman',
    'TeakCoach', 'TeakCoachGlass', 'TeakAxle', 'Annie', 'Clarabel',
    'SignalBox', 'Bench', 'PersonBoy', 'PersonStation', 'PersonRose', 'PersonRoseArm', 'PersonStockingLeg'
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
const cache = fileURLToPath(new URL('../.work/optimize/', import.meta.url));
mkdirSync(cache, { recursive: true });
function hash(...chunks) {
    const h = createHash('sha256');
    for (const chunk of chunks) h.update(chunk);
    return h.digest('hex');
}
const encoderVersion = hash(readFileSync(encoder), 'ETC1S-192-linear-mips');
const toolchain = hash(encoderVersion, ...[import.meta.url, './libraries.mjs', './facing.mjs', './vehicle-lod.mjs', './merge-vehicles.mjs', '../package-lock.json']
    .map(path => readFileSync(new URL(path, import.meta.url))));

function encodeOcclusion(model) {
    const textures = model.getRoot().listTextures();
    const dir = mkdtempSync(join(tmpdir(), 'railway-ao-'));
    try {
        const missing = new Map();
        const paths = textures.map(texture => {
            if (texture.getMimeType() !== 'image/png' || !texture.getName().endsWith(' AO')) {
                throw new Error('Expected grayscale AO input for ' + texture.getName());
            }
            const file = join(cache, hash(encoderVersion, texture.getImage()) + '.ktx2');
            if (!existsSync(file) && !missing.has(file)) {
                const id = missing.size;
                writeFileSync(join(dir, id + '.png'), texture.getImage());
                missing.set(file, id);
            }
            return file;
        });
        // ETC1S is the default Basis mode. Visibility and all its mipmaps are linear.
        // The bundled Linux encoder predates -parallel and defaults to a texture array.
        const batch = process.platform === 'linux' ? '-individual' : '-parallel';
        const files = Array.from(missing.values(), i => i + '.png');
        if (files.length) execFileSync(encoder, ['-ktx2', '-q', '192', '-linear', '-mipmap', '-mip_linear', batch, ...files],
            { cwd: dir, windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
        for (const [file, i] of missing) writeFileSync(file, readFileSync(join(dir, i + '.ktx2')));
        textures.forEach((texture, i) => texture.setImage(readFileSync(paths[i])).setMimeType('image/ktx2'));
        console.log('Encoded', files.length, 'of', textures.length, 'AO textures');
        model.createExtension(KHRTextureBasisu).setRequired(true);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization, KHRTextureBasisu])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const faces = await io.readBinary(readFileSync(new URL('../models/faces.glb', import.meta.url)));
const inputs = await Promise.all(sources.map(({ glb }) => io.readBinary(glb)));

// Each rig was unwrapped against its sour casting. Retain the pivot and
// baked material, but replace the actual geometry, including the brows.
function fitFace(model, rig, tag) {
    const node = model.getRoot().listNodes().find((n) => n.getName() === tag + 'sour');
    const [sourceMesh] = rig.getRoot().listMeshes();
    const mesh = copyToDocument(model, rig, [sourceMesh]).get(sourceMesh);
    const material = node.getMesh().listPrimitives()[0].getMaterial();
    mesh.listPrimitives()[0].setMaterial(material);
    node.setMesh(mesh).setName(tag + 'face');
}

async function pack(name) {
    const model = new Document();
    const scene = model.createScene();
    model.getRoot().setDefaultScene(scene);
    for (const input of inputs) {
        const nodes = input.getRoot().listNodes().filter(node => {
            const id = node.getName();
            // The procedural roundhouse replaces the straight shed.
            return id !== 'Shed' && !/^[TG](grin|smug|tired|gasp|doze|exhausted|yawn)$/.test(id)
                && intro.has(id) === (name === 'intro');
        });
        const copies = copyToDocument(model, input, nodes);
        for (const node of nodes) scene.addChild(copies.get(node));
    }
    // Hash only this player's selection. A change to Gordon or an express
    // carriage must not invalidate the opening parts from the same library.
    await model.transform(unpartition());
    const destination = new URL('../public/media/' + name + '.glb', import.meta.url);
    const stamp = join(cache, name + '.json');
    const tag = name === 'intro' ? 'T' : 'G';
    const rig = new Document();
    const face = faces.getRoot().listNodes().find((n) => n.getName() === tag + 'reply');
    rig.createScene().addChild(copyToDocument(rig, faces, [face]).get(face));
    const source = hash(toolchain, tag === 'T' ? proxyVersion : '', await io.writeBinary(rig), await io.writeBinary(model));
    if (existsSync(stamp) && existsSync(destination)) {
        const previous = JSON.parse(readFileSync(stamp, 'utf8'));
        const packed = readFileSync(destination);
        if (source === previous.source && hash(packed) === previous.output) {
            console.log(name, 'unchanged');
            return packed.length;
        }
    }

    // Position quantisation would change the pivot space used by the
    // wheels and valve gear. Keep those coordinates exact.
    await model.transform(
        prune({ keepAttributes: true, keepSolidTextures: true }),
        reorder({ encoder: MeshoptEncoder, target: 'size' }),
        quantize({ pattern: /^(NORMAL|TEXCOORD_[01])$/, quantizeNormal: 16, quantizeTexcoord: 16 })
    );
    // The rigs already have their own vertex ordering and normal precision.
    // Attach them after quantization and prune away the last two static meshes.
    fitFace(model, rig, tag);
    await model.transform(unpartition(), prune({ keepAttributes: true, keepSolidTextures: true }));
    // Original surface, optional depth proxy and both simplified surfaces
    // share one vertex buffer and one index buffer per animated part.
    for (const node of model.getRoot().listNodes()) {
        const [part] = node.getMesh().listPrimitives();
        const indices = part.getIndices().getArray();
        const positions = part.getAttribute('POSITION').getArray();
        const facing = facingRanges(node.getName(), indices, positions);
        if (facing) node.setExtras({ ...node.getExtras(), facing });
        const depth = depthIndices(node.getName(), indices, positions, part.listTargets());
        const medium = vehicleIndices(node.getName(), part, indices, 'medium');
        const low = vehicleIndices(node.getName(), part, indices, 'low');
        if (depth || medium || low) {
            const midStart = indices.length + (depth?.proxy.length ?? 0);
            const lowStart = midStart + (medium?.length ?? 0);
            const combined = new indices.constructor(lowStart + (low?.length ?? 0));
            combined.set(indices);
            if (depth) combined.set(depth.proxy, indices.length);
            for (const [tier, surface, start] of [['medium', medium, midStart], ['low', low, lowStart]]) {
                if (!surface) continue;
                const ranges = surfaceRanges(node.getName(), surface, positions, start);
                node.setExtras({ ...node.getExtras(), [tier]: ranges });
                combined.set(surface, start);
            }
            // Other parts may reference the same source index accessor.
            part.setIndices(model.createAccessor().setType('SCALAR').setBuffer(part.getIndices().getBuffer()).setArray(combined));
            if (depth) node.setExtras({ ...node.getExtras(), depth: depth.extras });
        }
    }
    await model.transform(prune({ keepAttributes: true, keepSolidTextures: true }));
    await vehicleAtlas(model);
    model.createExtension(KHRMeshQuantization).setRequired(true);
    model.createExtension(EXTMeshoptCompression).setRequired(true);
    encodeOcclusion(model);
    const packed = await io.writeBinary(model);
    writeFileSync(destination, packed);
    writeFileSync(stamp, JSON.stringify({ source, output: hash(packed) }));
    console.log(name, model.getRoot().listNodes().length, 'parts,', packed.length, 'bytes');
    return packed.length;
}
const total = await pack('intro') + await pack('railway');
console.log('MeshOpt + Basis ETC1S (192):', sources.reduce((n, { glb }) => n + glb.length, 0), '→', total, 'bytes');
