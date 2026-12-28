import {
    INDEXFORMAT_UINT32, Mesh, SEMANTIC_COLOR, SEMANTIC_NORMAL, SEMANTIC_TEXCOORD0, SEMANTIC_TEXCOORD1,
    SEMANTIC_TEXCOORD2, TYPE_INT16, TYPE_UINT16, TYPE_UINT8, Vec3, VertexIterator
} from 'playcanvas';
import { tyreCode } from './wheel-shade.js';

// The low tier uses one transform per rigid part. Keep the existing pivot
// space and pose each vertex with its part's actual world matrix, including
// the quartered wheels, coupling rods, crew and independently pivoted tender.
const capacity = 64;
export function vehicleFinish(enamel) {
    const material = enamel.clone();
    material.movesVertices = true;
    material.setDefine('BATCH', true);
    material.setAttribute('vehicleSlot', SEMANTIC_TEXCOORD2);
    material.getShaderChunks().set('skinBatchVS', `
        attribute vec2 vehicleSlot;
        uniform mat4 vehiclePose[${capacity}];
        #define vertex_boneIndices (vehicleSlot.x * 255.0)
        mat4 getBoneMatrix(float slot) {
            return vehiclePose[int(slot + 0.5)];
        }
    `);
    // Feed the batch transform from the packed slot without claiming the
    // engine's reserved vertex attribute for skeletal animation.
    material.shaderChunks.wgsl.set('litUserMainStartVS', 'vertex_boneIndices = vehicleSlot.x * 255.0;');
    material.shaderChunks.wgsl.set('skinBatchVS', `
        attribute vehicleSlot: vec2f;
        var<private> vertex_boneIndices: f32;
        uniform vehiclePose: array<mat4x4f, ${capacity}>;
        fn getBoneMatrix(slot: f32) -> mat4x4f {
            return uniform.vehiclePose[i32(slot + 0.5)];
        }
    `);
    material.update();
    return material;
}

// Copy only the referenced vertices of each low range. Source normals
// are signed 16-bit, UVs unsigned 16-bit and colours unsigned 8-bit.
function combine(device, sources, tiles) {
    const ranges = sources.map(({ mesh, extras }) => {
        const start = extras?.low?.start ?? extras?.medium?.start ?? extras?.near?.start ?? 0;
        const buffer = mesh.indexBuffer[0];
        const Type = buffer.getFormat() === INDEXFORMAT_UINT32 ? Uint32Array : Uint16Array;
        return new Type(buffer.lock()).subarray(start, mesh.primitive[0].count);
    });
    const length = ranges.reduce((sum, range) => sum + range.length, 0);
    const indices = new Uint16Array(length);
    const positions = new Float32Array(length * 3);
    // Pad the normal and the two byte-sized codes to four-byte alignment.
    const normals = new Int16Array(length * 4);
    const colors = new Uint8Array(length * 4);
    const uv = new Uint16Array(length * 2);
    const finish = new Uint16Array(length * 2);
    const slots = new Uint8Array(length * 4);
    let count = 0, cursor = 0;
    for (const [slot, { mesh, material, name, rows }] of sources.entries()) {
        const [u, v, w, h] = tiles[name];
        const { POSITION: p, NORMAL: n, COLOR: c, TEXCOORD0: ao, TEXCOORD1: paint } = new VertexIterator(mesh.vertexBuffer).element;
        const remap = new Uint32Array(mesh.vertexBuffer.numVertices);
        for (const index of ranges[slot]) {
            if (!remap[index]) {
                p.getToArray(index * p.stride, positions, count * 3);
                n.getToArray(index * n.stride, normals, count * 4);
                c.getToArray(index * c.stride, colors, count * 4);
                const k = count * 2;
                uv[k] = Math.round(u * 65535 + w * ao.array[index * ao.stride]);
                uv[k + 1] = Math.round(v * 65535 + h * ao.array[index * ao.stride + 1]);
                if (paint) {
                    paint.getToArray(index * paint.stride, finish, k);
                } else {
                    finish[k] = Math.round((1 - material.gloss) * 65535);
                    finish[k + 1] = Math.round(material.metalness * 65535);
                }
                slots[count * 4] = slot;
                if (rows) slots[count * 4 + 1] = tyreCode(rows, positions[count * 3]);
                remap[index] = ++count;
            }
            indices[cursor++] = remap[index] - 1;
        }
    }
    if (count > 65535 || sources.length > capacity) throw Error('Vehicle exceeds batch capacity');
    const mesh = new Mesh(device);
    mesh.setPositions(positions, 3, count);
    mesh.setVertexStream(SEMANTIC_NORMAL, normals, 4, count, TYPE_INT16, true);
    mesh.setVertexStream(SEMANTIC_COLOR, colors, 4, count, TYPE_UINT8, true);
    mesh.setVertexStream(SEMANTIC_TEXCOORD0, uv, 2, count, TYPE_UINT16, true);
    mesh.setVertexStream(SEMANTIC_TEXCOORD1, finish, 2, count, TYPE_UINT16, true);
    mesh.setVertexStream(SEMANTIC_TEXCOORD2, slots, 4, count, TYPE_UINT8, true);
    mesh.setIndices(indices);
    mesh.update();
    return mesh;
}

export function registerVehicles(device, resource, models, material) {
    const atlas = resource.data.gltf.materials.find(m => m.extras?.vehicles);
    const map = resource.textures[atlas.occlusionTexture.index].resource;
    map.anisotropy = 4;
    const { vehicles, tiles } = atlas.extras;
    for (const [vehicle, parts] of Object.entries(vehicles)) {
        const sources = parts.map(name => ({ name, ...models.get(name) }));
        const mesh = combine(device, sources, tiles);
        models.set('Distant ' + vehicle, { mesh, material, map, pivot: Vec3.ZERO, extras: { parts } });
    }
}
