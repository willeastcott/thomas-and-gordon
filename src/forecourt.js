import { Batch, paint, random, rod, texture, withSeed } from './engine.js';

// One continuous patch in yard coordinates. The metalled road beside the
// railway branches into two gravel wheel tracks around the lamp island.
const width = 24, depth = 64, texels = 26;
function yardSurface() {
    return texture(width * texels, (g, n, h) => {
        g.save();
        g.scale(texels, texels);
        g.translate(-2, 24);
        g.fillStyle = '#b29a7d';
        g.fillRect(2, -24, width, depth);
        function brush(path, colour, width) {
            g.lineWidth = width;
            g.strokeStyle = colour;
            g.stroke(path);
        }
        const lane = new Path2D('M5 -25 C5 -2 5 10 5.3 14 S8 24 6 41');
        brush(lane, '#9d8b79', 6.8);
        brush(lane, '#918477', 6.2);
        brush(lane, '#8e8176', 5.6);
        const turn = new Path2D('M8 41 C8 24 11 19 15 19 C19 19 21 21 27 29');
        const fork = new Path2D('M8 28 C11 19 11 12 11 6 C11 1 11 -3 8 -14');
        for (const route of [turn, fork]) {
            brush(route, '#90786452', 5.2);
            brush(route, '#d7c6a674', 4.7);
            brush(route, '#725b463c', 2.45);
            brush(route, '#dfc6a6b0', 1.86);
            brush(route, '#85654844', 1.62);
            brush(route, '#c5ad8f', 1.13);
        }
        // Worn grass, a ragged verge and the soot marks from parked vehicles.
        const approach = new Path2D('M27 8 C19 12 18 22 16 24 S10 28 9 41');
        brush(approach, '#e5cda464', 4.7);
        brush(approach, '#64473050', 2.1);
        brush(approach, '#dcc09bca', 1.79);
        brush(approach, '#8e715844', 1.5);
        const verge = new Path2D('M13.6 9 Q18 13 17.3 16.8 Q14.4 16.5 11 19.5 Q12 12 13.6 9');
        const edge = new Path2D('M25 41 Q21 27 18 27 Q14 27 13 41 Z');
        for (const path of [edge, verge]) {
            g.fillStyle = '#837544';
            g.fill(path);
            brush(path, '#82744988', 0.53);
            brush(path, '#ae966377', 0.17);
        }
        for (const [x, z, r] of [[18.35, 10.5, 4.6], [15.74, 13.7, 1.13], [13.7, 15.8, 1.7]]) {
            const stain = g.createRadialGradient(x, z, 0, x, z, r);
            stain.addColorStop(0, '#332519aa');
            stain.addColorStop(1, '#483a2500');
            g.fillStyle = stain;
            g.fillRect(x - r, z - r, r * 2, r * 2);
        }
        g.restore();
        // Uneven aggregate at several scales, down to individual grains.
        for (let k = 0; k < 16000; k++) {
            const size = 1 + 25 * random() ** 5;
            g.fillStyle = k % 2 ? '#f0d4ac13' : '#38251711';
            g.beginPath();
            g.ellipse(random(0, n), random(0, h), size, size * 0.63, random(0, 3), 0, 6.29);
            g.fill();
        }
        const image = g.getImageData(0, 0, n, h);
        for (let i = 0; i < image.data.length; i += 4) {
            const grain = random(-31, 31);
            for (let j = 0; j < 3; j++) image.data[i + j] += grain;
        }
        g.putImageData(image, 0, 0);
    }, depth * texels);
}

function saloon(set, x, z, angle, enamel) {
    const b = new Batch(), chrome = 0xb5b0a1, tyre = 0x181619;
    b.box(0, 0.48, 0, 1.54, 0.42, 3.88, enamel);
    b.box(0, 0.78, -0.51, 1.56, 0.45, 2.68, enamel);
    b.box(0, 0.81, 1.26, 1.18, 0.52, 1.42, enamel);
    b.box(0, 1.25, -0.36, 1.4, 0.58, 2.05, 0x30414a);
    b.blob(0, 1.52, -0.36, 0.94, 0.21, 1.38, enamel, 0, 7, 16);
    for (const s of [-1, 1]) {
        for (const p of [-1.34, -0.37, 0.64]) b.box(0.69 * s, 1.26, p, 0.08, 0.55, 0.068, enamel);
        for (const p of [-1.26, 1.22]) {
            b.blob(s * 0.74, 0.655, p, 0.27, 0.37, 0.74, enamel, 0);
            b.blob(s * 0.824, 0.38, p, 0.16, 0.4, 0.4, tyre, 0, 9, 12);
            b.blob(s * 0.97, 0.38, p, 0.034, 0.19, 0.19, chrome, 0);
        }
        b.blob(0.635 * s, 0.817, 1.882, 0.142, 0.142, 0.133, 0xe9dfc6, 0);
        b.box(0, 0.361, 2.01 * s, 1.84, 0.12, 0.126, chrome);
    }
    b.box(0, 0.771, 2.0, 0.738, 0.586, 0.075, tyre);
    for (let i = -4; i <= 4; i++) b.box(i * 0.085, 0.768, 2.04, 0.039, 0.56, 0.02, chrome);
    const car = b.add(set);
    car.setLocalPosition(x, -0.325, z);
    car.setLocalEulerAngles(0, angle, 0);
}

export function forecourt(set, yard) {
    const surface = new Batch();
    for (const [u, v] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
        surface.vertex(2 + width * u, -0.336, -24 + depth * v, 0, 1, 0, 0xffffff, 1, u, v);
    }
    surface.f.push(0, 1, 2, 0, 2, 3);
    surface.add(set, paint({ diffuseMap: withSeed(1048, yardSurface) }), false);
    // Opposite the approach is a small parking bay, backed by a garden wall.
    yard.box(-7.23, -0.45, 30, 10.3, 0.24, 9.3, 0x695f53);
    yard.box(-12.2, 0.91, 24.9, 0.52, 2.57, 19.5, 0x947555);
    yard.box(-12.2, 2.24, 24.9, 0.67, 0.17, 19.5, 0x786953);
    saloon(set, -6.21, 28.86, 102, 0x222029);
    saloon(set, -6.55, 26.48, 95, 0x8b2f22);
    // A timber bench and a litter bin beside the lamp.
    for (const s of [-1, 1]) {
        yard.box(13.32 + s * 0.72, -0.102, 15.84, 0.11, 0.47, 0.56, 0x323732);
        yard.box(13.32 + s * 0.72, 0.347, 15.62, 0.085, 0.68, 0.079, 0x323732);
        yard.box(13.32, 0.495 + s * 0.106, 15.664, 2.05, 0.18, 0.066, 0x774530);
    }
    for (let k = 0; k < 3; k++) yard.box(13.32, 0.14, 15.7 + k * 0.17, 2.05, 0.084, 0.156, 0x996949);
    rod(yard, [14.81, -0.34, 15.91], [14.81, 0.5, 15.91], 0.244, 0x303f37, 0.292, 12);
    rod(yard, [14.81, 0.45, 15.91], [14.81, 0.53, 15.91], 0.32, 0x252928, 0.32, 12);
    for (let j = 0; j < 1100; j++) {
        const x = random(7.7, 22.8), z = random(6, 34);
        const r = random(0.013, 0.052);
        yard.blob(x, -0.341, z, r, r * 0.69, r * 1.23, j % 2 ? 0x806454 : 0xa49077, 0.24, 2, 4);
    }
    // Tufts along the two grass verges. Leave the wheel ruts clear.
    for (let i = 0; i < 540; i++) {
        const x = random(14.5, 20.1), z = random(27, 35);
        if (z < 27.1 + (x - 18) ** 2 * 0.43) continue;
        const cx = i % 2 ? x : x - 3.2;
        const cz = i % 2 ? z : 13.95 + (z - 31) * 0.6 - (cx - 14) * 0.52;
        for (let j = 0; j < 8; j++) {
            const u = cx + random(-0.15, 0.15), v = cz + random(-0.12, 0.12);
            const k = yard.p.length / 3;
            const c = j % 2 ? 0x88854b : 0x6a713e;
            yard.vertex(u - 0.015, -0.34, v + 0.015, 0, 1, 0, c, 0.51);
            yard.vertex(u + 0.015, -0.34, v - 0.015, 0, 1, 0, c, 0.51);
            yard.vertex(u + random(-0.05, 0.05), random(-0.30, -0.19), v, 0, 1, 0, c);
            yard.f.push(k, k + 1, k + 2);
        }
    }
}
