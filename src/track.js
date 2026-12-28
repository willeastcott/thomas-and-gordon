import { ShaderChunks } from 'playcanvas';
import { app, Batch, draw, matte, paint, range, texture, withSeed, random } from './engine.js';
import { branchX, pointsZ, railX, sidingX, clearTime, forwardTime } from './siding.js';
import { bend } from './curve.js';

export const gauge = 1.065; // Centre of each tyre tread from the track centreline.
const heel = 5.2, travel = 0.18;
const tieTop = -0.162, seat = -0.137;

// The grain follows the length of the bearer, including the long timbers
// under the points. Different boards start at different places on the map.
export const timber = paint({
    diffuseMap: texture(512, (ctx, size) => withSeed(128359, () => {
        const pixels = ctx.createImageData(size, size);
        const fibres = Array.from({ length: size }, () => random(-23, 23));
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const f = x * 2 * Math.PI / size;
                const knot = Math.sin(f + 0.62 * Math.sin(y * Math.PI / 256));
                const bend = 1.8 * Math.sin(f + y * 0.064) + 0.57 * Math.cos(5 * f + y * 0.031);
                const ring = Math.hypot(knot * 33, 17 * Math.sin(y * Math.PI / 64));
                const line = y + bend + 4.1 * Math.exp(-ring * 0.09);
                const check = Math.max(0, Math.cos(line * 0.49 + f)) ** 42;
                const value = 205 + 11 * Math.sin(line * 1.22) + 9 * Math.sin(line * 0.29) +
                    fibres[Math.floor(line) & 511] + random(-14, 14) - 48 * check +
                    (16 * Math.cos(3 * ring) - 47) * Math.exp(-ring * 0.18);
                pixels.data.set([value, value, value, 255], 4 * (y * size + x));
            }
        }
        ctx.putImageData(pixels, 0, 0);
        // Long, intermittent splits in the creosoted surface.
        for (let j = 0; j < 62; j++) {
            const x = random(-30, 475), y = random(0, size), width = random(23, 123);
            ctx.fillStyle = 'rgba(24,22,20,0.54)';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + width * 0.44, y + 1.8);
            ctx.lineTo(x + width, y + random(-1, 4));
            ctx.lineTo(x + width * 0.42, y - 0.23);
            ctx.fill();
        }
    })),
    gloss: 0.18
});

// Alpha describes the finish, from rough cast iron and oxide to the
// wheel-polished running band. All metalwork shares one opaque material.
export const polished = paint({
    // Fine longitudinal scouring at the crown, coarser scale on the web.
    diffuseMap: texture(128, (ctx, w, h) => withSeed(7905, () => {
        const pixels = ctx.createImageData(w, h);
        for (let x = 0; x < w; x++) {
            const wear = 1 - range(Math.abs(x - w / 2), 17, 26);
            const scratch = random(0, 9) + (x % 13 === 0 ? 18 : 0);
            for (let y = 0; y < h; y++) {
                const grain = 9 * Math.cos(x * 0.43 + 0.85 * Math.sin(y * Math.PI / 64)) + random(-21, 21);
                const c = (225 + grain) * (1 - wear) + (255 - scratch + random(-2, 2)) * wear;
                pixels.data.set([c, c, c, 255], (x + y * w) * 4);
            }
        }
        ctx.putImageData(pixels, 0, 0);
    }), 512),
    metalness: 0.9, gloss: 0.81, reflectivity: 1.36,
    glossVertexColor: true, glossVertexColorChannel: 'a',
    metalnessVertexColor: true, metalnessVertexColorChannel: 'a'
});
// A direct sun reflection on a long rail otherwise blooms across both
// flangeways. Compress just the highlight before the camera's linear pass.
polished.shaderChunksVersion = '2.25';
polished.getShaderChunks().set('endPS', `
    #ifdef LIT_SPECULAR
        dSpecularLight /= 1.0 + 2.4 * dSpecularLight;
    #endif
    #ifdef LIT_REFLECTIONS
        // The narrow crown still picks up the sky under the footplate.
        float band = smoothstep(0.61, 0.78, litArgs_gloss);
        float horizon = 1.0 - smoothstep(0.015, 0.32, abs(dReflDirW.y - 0.16));
        dReflection.rgb += band * (0.046 + horizon * 0.096) * vec3(0.91, 0.96, 1.0);
        vec3 peak = max(vec3(0.0), dReflection.rgb - 0.28);
        dReflection.rgb += peak / (1.0 + peak * 3.2) - peak;
    #endif
    ${ShaderChunks.get(app.graphicsDevice).get('endPS')}
`);
polished.shaderChunks.wgsl.set('endPS', `
    #ifdef LIT_SPECULAR
        dSpecularLight /= 1.0 + 2.4 * dSpecularLight;
    #endif
    #ifdef LIT_REFLECTIONS
        // The narrow crown still picks up the sky under the footplate.
        let band = smoothstep(0.61, 0.78, litArgs_gloss);
        let horizon = 1.0 - smoothstep(0.015, 0.32, abs(dReflDirW.y - 0.16));
        let reflectedRail = dReflection.rgb + band * (0.046 + horizon * 0.096) * vec3f(0.91, 0.96, 1.0);
        let peak = max(vec3f(0.0), reflectedRail - 0.28);
        dReflection = vec4f(reflectedRail + peak / (1.0 + peak * 3.2) - peak, dReflection.a);
    #endif
    ${ShaderChunks.get(app.graphicsDevice, 'wgsl').get('endPS')}
`);
polished.update();

const boards = [0x917563, 0x7d6254, 0x8c7266, 0x776259, 0x886955, 0x81685b, 0x70594c];
function sleeper(wood, i, z, left, right, chairs) {
    const shift = 0.027 * Math.sin(i * 2.35);
    const lo = left + shift, hi = right + shift;
    const colour = boards[(i * 3 + Math.floor(i / 5)) % boards.length];
    const half = 0.157 + 0.006 * Math.cos(i * 4.1);
    const row = i * 0.163;
    // Small bevels catch the light. The cuts in the top face give the
    // iron seats a contact shadow without adding shadow casters.
    const cuts = [lo, hi];
    for (const x of chairs) {
        for (const dx of [-0.39, -0.18, 0.18, 0.39]) {
            if (x + dx > lo && x + dx < hi) cuts.push(x + dx);
        }
    }
    cuts.sort((a, b) => a - b);
    const section = [
        [-half, -0.139, -1, 0], [-half, -0.014, -1, 0],
        [0.015 - half, 0, 0, 1], [half - 0.015, 0, 0, 1],
        [half, -0.014, 1, 0], [half, -0.139, 1, 0]
    ];
    for (let j = 0; j < cuts.length; j++) {
        const x = cuts[j];
        const shade = 0.99 - 0.43 * range(Math.min(...chairs.map((c) => Math.abs(x - c))), 0.42, 0.15);
        for (let l = 0; l < section.length; l++) {
            const [dz, h, nz, ny] = section[l];
            const k = wood.p.length / 3;
            wood.vertex(x, tieTop + h, z + dz, 0, ny, nz, colour, shade * (1 + h * 4),
                x / 4.3 + i * 0.291, row + (dz + nz * -h) / 4.3);
            if (j && l) {
                const a = k - section.length;
                wood.f.push(a - 1, a, k - 1, a, k, k - 1);
            }
        }
    }
    for (const side of [-1, 1]) {
        const x = side < 0 ? lo : hi;
        const k = wood.p.length / 3;
        for (const [dz, h] of section) {
            wood.vertex(x, tieTop + h, z + side * dz, side, 0, 0, colour, 0.83 + h * 2,
                row + dz / 3, 0.3 + h / 3);
        }
        for (let j = 1; j < 5; j++) wood.f.push(k, k + j, k + j + 1);
    }
}

// Sweep the same section through plain track, curved stock rails,
// tapered switch tongues and the V of the common crossing.
// Half-section from the centre of the crown down to the foot:
// lateral offset, height, normal angle, albedo, polish.
const half = [
    [0, 0, 0, 0xf3f5f7, 255],
    [0.034, -0.001, 5, 0xeceef1, 252],
    [0.049, -0.004, 26, 0xd5d4ce, 240],
    [0.058, -0.014, 71, 0xb7b2ac, 185],
    [0.059, -0.043, 92, 0xa5846e, 115],
    [0.05, -0.053, 134, 0x735145, 99],
    [0.023, -0.066, 112, 0x573f34, 83],
    [0.021, -0.105, 78, 0x745349, 94],
    [0.036, -0.114, 22, 0x936a52, 104],
    [0.077, -0.124, 17, 0x98745c, 117],
    [0.077, seat, 90, 0x523b33, 99]
];
const profile = [...half.slice(1).reverse().map(([x, y, a, c, k]) => [-x, y, -a, c, k]), ...half]
    .map(([x, y, a, c, k]) => [x, y, Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180), c, k]);

function rail(metal, line, from, to, { width = () => 1, guard = false, step = 0.4, origin = 16, cap = false } = {}) {
    const n = Math.ceil((to - from) / step);
    let previous;
    for (let j = 0; j <= n; j++) {
        const d = from + (to - from) * j / n;
        const x = line(d), slope = (line(d + 0.01) - line(d - 0.01)) * 50;
        const scale = Math.hypot(1, slope);
        const w = width(d) * scale;
        const first = metal.p.length / 3;
        for (const [dx, y, nx, ny, colour, finish] of profile) {
            const k = metal.p.length / 3;
            const u = 0.5 + Math.sign(dx) * (Math.abs(dx) - y) * 2.26;
            metal.vertex(x + dx * w, guard ? y * 0.92 - 0.011 : y, d - origin,
                nx / scale, ny, -slope * nx / scale, colour, guard ? 0.69 : 1, u, d / 2);
            metal.c[metal.c.length - 1] = guard ? Math.min(finish, 151) : finish;
            if (j && k > first) {
                const a = previous + (k - first);
                metal.f.push(a - 1, k - 1, a, k - 1, k, a);
            }
        }
        // End caps have separate normals and must never feed the next ring.
        previous = first;
        if (cap && ((j === 0 && cap !== 'end') || (j === n && cap !== 'start'))) {
            const end = j ? 1 : -1;
            const start = metal.p.length / 3;
            for (const [dx, y] of profile) {
                metal.vertex(x + dx * w, guard ? y * 0.92 - 0.011 : y, d - origin, 0, 0, end, 0x554138);
                metal.c[metal.c.length - 1] = 90;
            }
            // Bridge each pair of edges, including the recess under the head.
            for (let i = 0; i < half.length - 1; i++) {
                const a = start + i, b = start + profile.length - 1 - i;
                if (end < 0) {
                    metal.f.push(a, a + 1, b);
                    if (b - a > 2) metal.f.push(b, a + 1, b - 1);
                } else {
                    metal.f.push(a, b, a + 1);
                    if (b - a > 2) metal.f.push(b, b - 1, a + 1);
                }
            }
        }
    }
}

// The hexagonal heads have a slightly angled rim and a dark base.
function screw(metal, x, z) {
    const first = metal.p.length / 3;
    for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, dx = Math.cos(a), dz = Math.sin(a);
        metal.vertex(x + 0.031 * dx, seat - 0.002, z + 0.031 * dz, dx, 0, dz, 0x544d46);
        metal.vertex(x + 0.025 * dx, seat + 0.025, z + 0.025 * dz, 0.6 * dx, 0.8, 0.6 * dz, 0xc5ac90);
        const p = first + i * 2, q = first + ((i + 1) % 6) * 2;
        metal.f.push(p, p + 1, q, q, p + 1, q + 1);
        if (i > 0 && i < 5) metal.f.push(first + 1, q + 1, p + 1);
    }
}

// Cast chairs are wider at the switch to support the sliding blades.
// Keep the inner jaw below the wheel flange.
function chair(metal, x, z, left = 0.217, right = 0.217, screws = true) {
    const first = metal.c.length;
    metal.box(x + (right - left) / 2, (seat + tieTop) / 2 - 0.002, z, left + right, seat - tieTop + 0.004, 0.248, 0x555459);
    for (const s of [-1, 1]) {
        const edge = s === -1 ? left : right;
        // The slide plate is flat on the inside of a stock rail.
        if (edge < 0.26) {
            metal.box(x + s * 0.085, -0.113, z, 0.074, 0.066, 0.152, 0x756355);
            metal.box(x + s * 0.056, -0.087, z, 0.045, 0.028, 0.194, 0xb48461);
        }
        if (screws) for (const dz of [-0.069, 0.069]) screw(metal, x + s * (edge - 0.049), z + dz);
    }
    for (let i = first + 3; i < metal.c.length; i += 4) metal.c[i] = 124;
}

function joint(metal, x, z) {
    const first = metal.c.length;
    for (const s of [-1, 1]) {
        metal.box(x + s * 0.034, -0.084, z, 0.034, 0.06, 0.633, 0x665249);
        for (const dz of [-0.237, -0.106, 0.106, 0.237])
            metal.box(x + s * 0.056, -0.083, z + dz, 0.018, 0.029, 0.032, 0x93806d);
    }
    for (let i = first + 3; i < metal.c.length; i += 4) metal.c[i] = 136;
}

// Construct both roads in a common coordinate system measured from the
// toe of the switch. Mirror the finished tile for the trailing junction.
const straight = () => gauge;
const stock = (d, width) => railX(gauge, pointsZ + d, width);
const inside = (d, width) => railX(-gauge, pointsZ + d, width);
const opening = 0.235;

function blade(metal, side, width, moving) {
    const centre = side > 0 ? straight : (d) => inside(d, width);
    const pivot = moving ? centre(heel) : 0;
    const edge = (d) => {
        const taper = 0.068 * range(d, 3.8, 0);
        const throwAtTip = moving ? 0 : travel / 2;
        return centre(d) - pivot - side * taper + (throwAtTip - side * travel / 2) * (1 - d / heel);
    };
    rail(metal, edge, 0.015, heel - 0.006, {
        width: (d) => 0.14 + 0.86 * range(d, 0, 3.65), step: 0.2, origin: moving ? heel : 16, cap: true
    });
    return pivot;
}

function crossing(metal, width) {
    const branch = (d) => inside(d, width);
    // Invert the curved rail to locate the knuckle and the point of
    // the V. Only the V fills the centre, leaving both flangeways open.
    function at(separation) {
        let a = 0, b = 32;
        for (let i = 0; i < 20; i++) {
            const mid = (a + b) / 2;
            if (branch(mid) < gauge + separation) a = mid;
            else b = mid;
        }
        return (a + b) / 2;
    }
    const frog = at(0), bend = at(-opening);
    const tip = at(-0.09), fork = at(0.16);
    rail(metal, () => -gauge, 0, 32, { step: 32 });
    rail(metal, (d) => stock(d, width), 0, 32);
    rail(metal, straight, heel, bend, { step: 32 });
    rail(metal, branch, heel, bend);

    // Diverging wing rails and the matching check rail opposite each
    // wing. The flared entrances guide the backs of the wheel flanges.
    for (const side of [-1, 1]) {
        const wing = (d) => (side < 0 ? gauge : branch(d)) +
            side * (opening + 0.119 * range(d - frog, 1, 1.8));
        rail(metal, wing, bend, frog + 1.8, { step: 0.15, cap: 'end' });
        const check = (d) => (side < 0 ? -gauge : stock(d, width)) -
            side * (opening + 0.118 * range(Math.abs(d - frog), 1.42, 2.19));
        rail(metal, check, frog - 2.19, frog + 2.19, { guard: true, step: 0.15, cap: true });
    }
    rail(metal, (d) => (branch(d) + gauge) / 2, tip, fork, {
        width: (d) => 1 + (branch(d) - gauge) / 0.118, step: 0.09, cap: 'start'
    });
    rail(metal, straight, fork, 32, { step: 32 });
    rail(metal, branch, fork, 32);
    return frog;
}

// A 32 m double-track panel for the valley long shots. Keep the crowned
// section and rail seats, leaving the chair bolts for the close-ups.
export function curvedTracks() {
    const wood = new Batch(), metal = new Batch(), bed = new Batch();
    for (const x of [0, 5.6]) {
        const seats = [x - gauge, x + gauge];
        for (const line of seats) rail(metal, () => line, 0, 32, { step: 1.6 });
        for (let i = 0; i < 40; i++) {
            const z = i * 0.8 - 15.6;
            wood.box(x, tieTop - 0.07, z, 3.32, 0.14, 0.31, boards[i % boards.length]);
            for (const line of seats) wood.box(line, -0.14, z, 0.43, 0.046, 0.247, 0x56493f);
        }
        for (let i = 0; i <= 80; i++) {
            const z = i * 0.4 - 16;
            const section = [-2.56, -1.72, -1, 0, 1, 1.72, 2.56];
            for (const dx of section) {
                const k = bed.p.length / 3, prev = k - section.length;
                const edge = Math.abs(dx) > 2;
                bed.vertex(x + dx, edge ? -0.39 : -0.214, z, edge ? Math.sign(dx) * 0.21 : 0, 1, 0,
                    dx === 0 ? 0xb1a69d : 0xe9e3da, i % 2 ? 0.66 : 1, dx / 3.2, -z / 3.2);
                if (i && dx > section[0]) bed.f.push(prev - 1, k - 1, prev, prev, k - 1, k);
            }
        }
    }
    return [bend(wood).mesh(), bend(metal).mesh(), bend(bed).mesh(true)];
}

// The radial roads, movable span and exit all use the main line's actual
// running section. Keep the end faces at the cut across the pit visible.
export function depotTrack(wood, metal, x, from, to, deck = false) {
    const count = Math.round((to - from) / (deck ? 0.39 : 0.8));
    // Set the boards back from the rail ends so their outer corners
    // clear the circular coping throughout the swing.
    const setback = deck ? 0.09 : 0;
    const pitch = (to - from - 2 * setback) / count;
    for (const sign of [-1, 1]) {
        const centre = x + sign * gauge;
        rail(metal, () => centre, from, to, { step: to - from, origin: 0, cap: true });
        if (deck) wood.box(centre, -0.212, 0, 0.33, 0.15, to - from - 0.06, 0x56443a);
    }
    for (let i = 0; i < count; i++) {
        const z = from + setback + (i + 0.5) * pitch;
        const width = deck ? (Math.abs(z) > to - 0.5 ? 3.32 : 4.52) : 3.26;
        wood.box(x, deck ? -0.354 : tieTop - 0.083, z, width, deck ? 0.14 : 0.166,
            deck ? pitch - 0.014 : 0.31, boards[(i * 3) % boards.length]);
        if (!deck) {
            for (const s of [-1, 1]) {
                metal.box(x + s * gauge, -0.15, z, 0.41, 0.028, 0.24, 0x584f48);
            }
        }
    }
}

// Keep the full rail section and sleeper spacing in the distance. A seat
// replaces the jaws and screws, and the timber bevels become square edges.
export function distantTracks() {
    const wood = new Batch(), metal = new Batch();
    for (const x of [-gauge, gauge]) rail(metal, () => x, 0, 32, { step: 32 });
    const first = metal.c.length;
    for (let i = 0; i < 40; i++) {
        const z = i * 0.8 - 15.6;
        const shift = 0.027 * Math.sin(i * 2.35);
        const colour = boards[(i * 3 + Math.floor(i / 5)) % boards.length];
        wood.box(shift, tieTop - 0.07, z, 3.32, 0.14, 0.314, colour);
        for (const x of [-gauge, gauge]) metal.box(x, seat - 0.004, z, 0.434, 0.047, 0.248, 0x555459);
    }
    for (let i = first + 3; i < metal.c.length; i += 4) metal.c[i] = 124;
    return [wood.mesh(), metal.mesh()];
}

export function tracks(turnout = 0, middle = false) {
    const wood = new Batch(), metal = new Batch();
    const width = Math.abs(turnout);
    const frog = turnout ? crossing(metal, width) : 0;
    for (const s of [-1, 1]) {
        if (!turnout) {
            for (const d of [0, 16]) {
                rail(metal, () => s * gauge, d + 0.005, d + 15.995, { step: 16, cap: true });
                joint(metal, s * gauge, d - 16);
            }
        } else if (turnout < 0) {
            blade(metal, s, width, false);
        }
    }

    for (let i = 0; i < 40; i++) {
        const d = i * 0.8 + 0.4, z = d - 16;
        const centre = branchX(pointsZ + d, width);
        const outside = stock(d, width), inner = inside(d, width);
        const seats = [-gauge, outside];
        if (middle) {
            // Plain line in the middle distance shares the near sleepers.
            // Keep the jaws, joints and rail profile. Omit the bolt heads.
            for (const x of seats) chair(metal, x, z, 0.217, 0.217, false);
            continue;
        } else if (turnout && d <= heel) {
            const slide = 0.47 + centre;
            chair(metal, -gauge, z, 0.217, slide);
            chair(metal, outside, z, slide, 0.217);
        } else {
            const guard = turnout && Math.abs(d - frog) < 2.24;
            chair(metal, -gauge, z, 0.217, guard ? 0.526 : 0.217);
            chair(metal, outside, z, guard ? 0.526 : 0.217, 0.217);
            if (turnout) {
                seats.push(gauge, inner);
                if (Math.abs(d - frog) < 1.83) {
                    const span = 0.5 + Math.abs(inner - gauge) / 2;
                    chair(metal, (gauge + inner) / 2, z, span, span);
                } else {
                    chair(metal, gauge, z);
                    chair(metal, inner, z);
                }
            }
        }
        // A single through timber supports the whole crossing. Once
        // clear, the two roads resume their individual sleeper lengths.
        const end = turnout > 0 && i < 2 ? 3.79 : centre + 1.66;
        if (centre < 3.63) {
            sleeper(wood, i, z, -1.66, end, seats);
        } else {
            sleeper(wood, i, z, -1.66, 1.66, [-gauge, gauge]);
            sleeper(wood, i + 13, z, centre - 1.66, end, [inner, outside]);
        }
    }
    if (turnout < 0) {
        for (const batch of [wood, metal]) {
            for (let i = 2; i < batch.p.length; i += 3) {
                batch.p[i] *= -1;
                batch.n[i] *= -1;
            }
            batch.f.reverse();
        }
    }
    return [middle ? null : wood.mesh(), metal.mesh()];
}

export function waterPoints(parent) {
    // Each blade has its own heel pin. The stretcher translates between
    // the two timbers while the blade heels stay on the closure rails.
    const blades = [-1, 1].map((side) => {
        const tongue = new Batch();
        const pivot = blade(tongue, side, sidingX, true);
        return draw(side < 0 ? 'Switch blades' : 'Right blade', tongue.mesh(), polished, parent,
            pivot, 0, pointsZ + heel, false);
    });
    const bar = new Batch();
    bar.box(0.98, -0.108, 0, 3.95, 0.045, 0.085, 0x56493d);
    for (const x of [-0.92, 0.96, 2.77]) {
        bar.box(x, -0.097, 0, 0.102, 0.069, 0.135, 0x4e4540);
        bar.box(x, -0.061, 0, 0.062, 0.018, 0.067, 0xb69b75);
    }
    const stretcher = draw('Stretcher bar', bar.mesh(), matte, parent, 0, 0, pointsZ + 0.8, false);
    const stand = new Batch();
    stand.box(3.21, -0.121, pointsZ + 0.8, 0.895, 0.091, 1.134, 0x49443e);
    stand.box(3.21, -0.008, pointsZ + 0.8, 0.624, 0.162, 0.576, 0x302d2d);
    stand.box(3.21, 0.198, pointsZ + 0.8, 0.295, 0.322, 0.344, 0x423e38);
    for (const s of [-1, 1]) {
        for (const t of [-1, 1])
            stand.box(3.21 + s * 0.336, -0.058, pointsZ + 0.8 + t * 0.396, 0.083, 0.053, 0.079, 0x928372);
        stand.box(3.21, 0.32, pointsZ + 0.8 + s * 0.19, 0.151, 0.139, 0.076, 0xa59275);
    }
    stand.add(parent);
    const handle = new Batch();
    handle.box(0, 0.56, 0, 0.081, 1.26, 0.09, 0x29272b);
    handle.box(0, 0.83, 0, 0.38, 0.38, 0.22, 0xbe3422);
    handle.box(0, 0.83, 0, 0.39, 0.11, 0.23, 0xfff3d9);
    handle.box(0, 1.136, 0, 0.104, 0.234, 0.109, 0x867869);
    const lever = draw('Points lever', handle.mesh(), matte, parent, 3.21, 0.32, pointsZ + 0.8);
    return (t) => {
        const thrown = range(t, clearTime + 0.04, forwardTime - 0.04) - range(t, 319.2, 319.5);
        const angle = Math.asin((thrown - 0.5) * travel / heel);
        for (const blade of blades) blade.setLocalEulerAngles(0, angle * 180 / Math.PI, 0);
        stretcher.setLocalPosition((0.8 - heel) * Math.sin(angle), 0, pointsZ + 0.8);
        lever.setLocalEulerAngles(0, 0, -52 + 104 * thrown);
    };
}
