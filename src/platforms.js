import { Batch, draw, matte } from './engine.js';

// The rear edge is 6.016 m from the coping on the Blender platforms.
// Inset the posts 15 cm so the caps stay inside the paving.
export const wayside = {
    start: 1223.56, end: 1287.56, back: -7.76,
    wall: [1228.25, 1266.65], boundary: [-9.6, 1208, 1304]
};
export const knapford = [-1, 1].map((s) => ({
    start: -52, end: 52, back: 2.8 + s * 10.51,
    boundary: [2.8 + s * 12.4, -64, 64]
}));

// Replace the 8 m lineside panels where the fence follows a platform.
export function behindPlatform(side, z) {
    const [, from, to] = knapford[side < 0 ? 0 : 1].boundary;
    return (z > from && z < to) || (side < 0 && z > wayside.boundary[1] && z < wayside.boundary[2]);
}

export function platformFence(parent, { start, end, back, wall, boundary, ramp = 8.4, level = 1.0905 }) {
    const timber = new Batch();
    const white = 0xeee6d4;
    const side = Math.sign(back);
    const foot = -0.4;
    // Each run is a single batch of vertical pickets. Shear only the
    // horizontal rails to meet the posts at a constant height above grade.
    function run([x0, y0, z0], [x1, y1, z1], last) {
        const length = z1 - z0;
        const dx = (x1 - x0) / length, dy = (y1 - y0) / length;
        const bays = Math.max(1, Math.round(Math.hypot(x1 - x0, length) / 2.1));
        const count = bays * 9;
        for (let i = 0; i < count + (last ? 1 : 0); i++) {
            const d = length * i / count;
            const x = x0 + dx * d, y = y0 + dy * d, z = z0 + d;
            if (i % 9 === 0) {
                timber.box(x, y + 0.717, z, 0.179, 1.494, 0.171, white);
                timber.box(x, y + 1.453, z, 0.216, 0.082, 0.207, 0xfff8e6);
            } else {
                timber.box(x, y + 0.706, z, 0.084, 1.264, 0.126, white);
            }
        }
        const first = timber.p.length;
        for (const height of [0.365, 1.053]) {
            timber.box(x0 + side * 0.071, y0 + height, z0 + length / 2, 0.076, 0.106, length, 0xe4ddca);
        }
        for (let i = first; i < timber.p.length; i += 3) {
            const d = timber.p[i + 2] - z0;
            timber.p[i] += dx * d;
            timber.p[i + 1] += dy * d;
            timber.n[i + 2] -= dx * timber.n[i] + dy * timber.n[i + 1];
            const scale = Math.hypot(timber.n[i], timber.n[i + 1], timber.n[i + 2]);
            for (let j = i; j < i + 3; j++) timber.n[j] /= scale;
        }
    }
    const low = [back, foot, start - ramp], high = [back, foot, end + ramp];
    const left = [back, level, start], right = [back, level, end];
    if (boundary) run([boundary[0], -0.366, boundary[1]], low, false);
    run(low, left, false);
    if (wall) {
        run(left, [back, level, wall[0] - 0.102], true);
        run([back, level, wall[1] + 0.102], right, false);
    } else {
        run(left, right, false);
    }
    run(right, high, !boundary);
    if (boundary) run(high, [boundary[0], -0.366, boundary[2]], false);
    return draw('Platform fence', timber.mesh(), matte, parent, 0, 0, 0);
}
