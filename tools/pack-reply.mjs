// Build the two shared rigs once. The scene packer gives each one its
// original material and puts it in the same library as its engine.
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

await MeshoptEncoder.ready;
const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const model = await io.read('.work/reply.glb');
// Discard sub-pixel jitter in exported deltas. Keep glTF's float format
// and the original base positions so the face still fits the working eyes.
for (const mesh of model.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
        for (const target of primitive.listTargets()) {
            const delta = target.getAttribute('POSITION').getArray();
            for (let i = 0; i < delta.length; i++) delta[i] = Math.round(delta[i] * 65536) / 65536 || 0;
        }
    }
}
await model.transform(
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_0|COLOR_0)$/, quantizeNormal: 13, quantizeTexcoord: 16 })
);
// MeshOpt can compress long runs of unchanged vertices much more cheaply
// than glTF's uncompressed sparse accessors for these facial deltas.
for (const accessor of model.getRoot().listAccessors()) accessor.setSparse(false);
model.createExtension(EXTMeshoptCompression).setRequired(true);
await io.write('models/faces.glb', model);
