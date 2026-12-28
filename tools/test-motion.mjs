import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readLibraries } from './libraries.mjs';
import { carrying, driverY, drivingRadius, gear, length, links, rest, thomas, throwRadius } from '../src/motion.js';

function close(a, b, label) {
    if (Math.abs(a - b) < 0.000002) return;
    assert.fail(label + ' ' + a + ' expected ' + b);
}
const around = 2 * Math.PI;
// Transform a point on the neutral rod by its actual translation and rotation.
// Check both the driven and free ends so that incorrect pivots cannot pass.
function transform([origin, a], [newOrigin, b], p) {
    const x = p[0] - origin[0],
        y = p[1] - origin[1];
    return [
        newOrigin[0] + x * Math.cos(b - a) - y * Math.sin(b - a),
        newOrigin[1] + x * Math.sin(b - a) + y * Math.cos(b - a)
    ];
}
const pins = {
    Main: ['crosshead'],
    Slide: ['drop'],
    Return: ['eccentric'],
    Eccentric: ['heel'],
    Rocker: ['heel'],
    Radius: ['head'],
    Lever: ['head', 'valve'],
    Union: ['foot']
};
for (const [side, initial] of rest.entries()) {
    const neutral = links(initial);
    const travel = [];
    for (const cutoff of [-0.198, 0, 0.147, 0.297]) {
        const positions = [];
        for (let i = -720; i <= 720; i++) {
            const angle = (around * i) / 360;
            const p = gear(angle, side, cutoff);
            const current = links(p);
            close(p.crosshead[1], 0.966, 'piston height');
            close(p.valve[1], 1.397, 'valve height');
            close(p.phase, angle - 1.118 - (side * around) / 3, 'outside crank phase');
            const axle = [driverY[1], drivingRadius];
            close(length(axle, p.eccentric), 0.17, 'return crank throw');
            close(length(p.crank, p.eccentric), Math.hypot(0.17, throwRadius), 'return crank length');
            for (const [j, y] of driverY.entries()) {
                const expected = transform([[y, drivingRadius], 0], [[y, drivingRadius], angle], initial.pins[j]);
                close(length(expected, p.pins[j]), 0, 'driver phase');
                close(length(expected, transform(neutral.Coupling, current.Coupling, initial.pins[j])), 0, 'side rod');
            }
            for (const [bar, ends] of Object.entries(pins)) {
                for (const end of ends) {
                    const target = transform(neutral[bar], current[bar], initial[end]);
                    close(length(target, p[end]), 0, bar + ' to ' + end);
                }
            }
            const local = transform(current.Rocker, [[0, 0], 0], p.die);
            close(local[1], -cutoff, 'die height');
            close(Math.hypot(local[0] + 2.15, local[1]), 2.15, 'slot arc');
            positions.push(p.valve[0]);
        }
        travel.push(Math.max(...positions) - Math.min(...positions));
    }
    assert(travel[3] > travel[2] && travel[2] > travel[1] && travel[0] > travel[1]);
}
console.log('Both sides of the motion passed across four turns and four reverser settings.');

// The exporter writes one indexed primitive with packed RGBA8 per animated group.
const libraries = readLibraries();
const hashes = JSON.parse(readFileSync(new URL('../models/ao-hashes.json', import.meta.url), 'utf8'));
const byName = new Map();
for (const library of libraries) {
    for (const node of library.doc.nodes) byName.set(node.name, { node, library });
}
function pivot(name, [aft, up], x = 0) {
    const node = byName.get(name)?.node;
    assert(node, 'Missing ' + name);
    close(node.translation[0], x, name);
    close(node.translation[1], up, name);
    close(node.translation[2], -aft, name);
}
for (const [i, pose] of rest.entries()) {
    for (const [key, [pos]] of Object.entries(links(pose))) pivot('Gear' + key + i, pos);
}
function checkAxle(name, pair, offset = 0) {
    pivot(name, pair, offset);
    pivot('Tyre' + name, pair, offset);
    const { node, library: { glb, doc, end } } = byName.get('Tyre' + name);
    const prim = doc.meshes[node.mesh].primitives[0];
    assert(doc.materials[prim.material].pbrMetallicRoughness.metallicFactor > 0.8);
    const points = doc.accessors[prim.attributes.POSITION];
    const data = end + 8 + doc.bufferViews[points.bufferView].byteOffset;
    for (const sign of offset ? [Math.sign(offset)] : [-1, 1]) {
        let tread = 0,
            lip = 0;
        for (let k = data; k < data + points.count * 12; k += 12) {
            const x = sign * (glb.readFloatLE(k) + offset);
            if (x < 0) continue;
            const radius = Math.hypot(glb.readFloatLE(k + 4), glb.readFloatLE(k + 8));
            if (Math.abs(x - 1.065) < 0.001) tread = Math.max(tread, radius);
            if (x < 1.002) lip = Math.max(lip, radius);
            else assert(radius <= pair[1] + 1e-5, 'Flange overlaps rail on ' + name);
        }
        assert(Math.abs(tread - pair[1]) < 1e-5, 'Incorrect tread radius on ' + name);
        assert(Math.abs(lip - pair[1] - 0.049) < 1e-5, 'Missing inner flange on ' + name);
    }
}
close(thomas.axles[0], -1.32, 'Leading axle under splasher');
close(thomas.axles[1] - thomas.axles[0], thomas.axles[2] - thomas.axles[1], 'Equal axle spacing');
for (const [i, y] of thomas.axles.entries()) {
    checkAxle('Tw' + i * 2, [y, thomas.radius], -1.064);
    checkAxle('Tw' + (i * 2 + 1), [y, thomas.radius], 1.064);
}
carrying.forEach((pair, i) => checkAxle('Gcarry' + i, pair));
driverY.forEach((y, i) => checkAxle('Gw' + i, [y, drivingRadius]));
for (const { node, library: { glb, doc, end } } of byName.values()) {
    const attrs = doc.meshes[node.mesh].primitives[0].attributes;
    const c = doc.accessors[attrs.COLOR_0];
    assert.equal(c.count, doc.accessors[attrs.POSITION].count);
    assert(c.normalized && c.componentType === 5121 && c.type === 'VEC4');
    const start = end + 8 + doc.bufferViews[c.bufferView].byteOffset;
    const primitive = doc.meshes[node.mesh].primitives[0];
    const uvs = doc.accessors[attrs.TEXCOORD_0];
    assert.equal(uvs.count, c.count);
    assert(uvs.type === 'VEC2' && uvs.componentType === 5126);
    const uvStart = end + 8 + doc.bufferViews[uvs.bufferView].byteOffset;
    if (/^(Thomas|Gordon|Gframe|TLid|Tw\d|Tr\d|Gw\d|Gcarry\d)$/.test(node.name)) {
        const finish = doc.accessors[attrs.TEXCOORD_1];
        assert(finish && finish.count === c.count && finish.type === 'VEC2' && finish.componentType === 5126);
        const offset = end + 8 + doc.bufferViews[finish.bufferView].byteOffset;
        const roughness = new Set();
        for (let k = 0; k < c.count; k++) {
            const rough = glb.readFloatLE(offset + k * 8);
            const metal = glb.readFloatLE(offset + k * 8 + 4);
            assert(rough >= 0 && rough <= 1 && metal >= 0 && metal <= 1, 'Invalid finish on ' + node.name);
            if (metal < 0.01) roughness.add(Math.round(1000 * rough));
        }
        if (node.name === 'Thomas' || node.name === 'Gordon') {
            assert(roughness.has(351) && roughness.has(245),
                'Smokebox and body should have distinct non-metallic finishes on ' + node.name);
        }
    }
    for (let k = 0; k < c.count; k++) {
        assert.equal(glb[start + 4 * k + 3], 255, 'Unexpected vertex AO on ' + node.name);
        for (let i = 0; i < 2; i++) {
            const uv = glb.readFloatLE(uvStart + 8 * k + 4 * i);
            assert(uv >= 0 && uv <= 1, 'Invalid UV on ' + node.name);
        }
    }
    const binding = doc.materials[primitive.material].occlusionTexture;
    assert.equal(binding.texCoord, 0);
    const image = doc.images[doc.textures[binding.index].source];
    assert.equal(image.mimeType, 'image/png');
    const view = doc.bufferViews[image.bufferView];
    const offset = end + 8 + view.byteOffset;
    const png = glb.subarray(offset, offset + view.byteLength);
    assert.equal(png[25], 0, 'Expected grayscale AO');
    assert.equal(createHash('sha256').update(png).digest('hex'), hashes[node.name], 'Outdated embedded map for ' + node.name);
}
assert.equal(byName.size, Object.keys(hashes).length);
console.log('Verified the running gear pivots, UVs and embedded AO maps on ' + byName.size + ' mesh groups.');
