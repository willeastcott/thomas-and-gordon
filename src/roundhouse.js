import { shedReflectionsWGSL } from './reflections-wgsl.js';
import { BLEND_NORMAL, CULLFACE_NONE } from 'playcanvas';
import { app, Batch, cos, draw, matte, node, paint, part, PI, random, range, rod, sin, texture, useScenery, withSeed } from './engine.js';
import { shedReflections } from './reflections.js';
import { shedFrontZ, turntableZ } from './buffers.js';
import { depotTrack, gauge, polished, timber } from './track.js';
import { figure } from './people.js';
import { inDepot, nextMorning } from './direction.js';

// The table pin is the origin of the whole set. Local -Z goes into road
// five, +Z joins the first full length of plain track on the station side.
const front = turntableZ - shedFrontZ, rear = front + 17;
const pitch = 20, rad = PI / 180;
const width = (r) => r * Math.tan(pitch * rad / 2);
const pit = 10.6, joint = Math.sqrt(pit ** 2 - gauge ** 2), ring = 9.46;
const exit = -128 - turntableZ;
const iron = 0x242729, stonework = 0xe2c69a, cream = 0xffefd0, green = 0x26554a;
const sides = [-1, 1];

// A flat facet, with planar UVs in metres. Use the same brick courses
// around the reveals, along the parapet and up the sides of the chimney.
function quad(b, a, p, q, r, colour, scale = 4) {
    const [x, y, z] = p.map((v, i) => v - a[i]);
    const [u, v, w] = r.map((n, i) => n - a[i]);
    const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
    const length = Math.hypot(nx, ny, nz);
    const k = b.p.length / 3;
    for (const [x, y, z] of [a, p, q, r]) {
        b.vertex(x, y, z, nx / length, ny / length, nz / length, colour, 1,
            (Math.abs(nx) > 0.8 * length ? z : x) / scale, (Math.abs(ny) > 0.8 * length ? z : -y) / scale);
    }
    b.f.push(k, k + 1, k + 2, k, k + 2, k + 3);
}

function brickwork() {
    const diffuseMap = texture(512, (ctx, size) => {
        ctx.fillStyle = '#b29882';
        ctx.fillRect(0, 0, size, size);
        for (let j = 0; j < 32; j++) {
            for (let i = -1; i < 16; i++) {
                const x = 32 * i + (j % 2) * 16, y = 16 * j;
                ctx.fillStyle = '#683f34';
                ctx.fillRect(x, y, 31, 15);
                const shade = random(-18, 19);
                ctx.fillStyle = 'rgb(' + [165 + shade, 84 + shade, 62 + shade].join(',') + ')';
                ctx.fillRect(x, y, 30, 13);
            }
        }
        const data = ctx.getImageData(0, 0, size, size);
        for (let i = 0; i < data.data.length; i += 4) {
            const f = random(-11, 11);
            for (let j = 0; j < 3; j++) data.data[i + j] += f;
        }
        ctx.putImageData(data, 0, 0);
    });
    return paint({ diffuseMap });
}

// A shallow segmental arch. The brick soffit follows the opening, with
// individually cut voussoirs proud of the wall and a projecting key.
const jamb = 2.31, spring = 4.54, rise = 0.97;
const crown = (x) => spring + rise * (1 - (x / jamb) ** 2);
function entrance(wall, trim) {
    const w = width(front);
    for (const s of sides) {
        const x = s * (w + jamb) / 2;
        wall.box(x, 3.04, -front - 0.28, w - jamb, 6.62, 0.56, 0xfffaf2);
        trim.box(x, 0.17, -front - 0.255, w - jamb + 0.043, 0.87, 0.63, 0x544e4a);
        for (const y of [0.63, spring]) trim.box(x, y, -front - 0.24, w - jamb + 0.06, 0.15, 0.72, stonework);
    }
    const count = 19;
    for (let i = 0; i < count; i++) {
        const x = (2 * i / count - 1) * jamb, r = x + 2 * jamb / count;
        const a = crown(x), b = crown(r);
        quad(wall, [x, a, -front], [r, b, -front], [r, 6.35, -front], [x, 6.35, -front], 0xfffffa);
        quad(wall, [x, a, -front - 0.56], [r, b, -front - 0.56], [r, b, -front], [x, a, -front], 0x8e8377);
        quad(trim, [r, b, -front - 0.56], [x, a, -front - 0.56], [x, 6.35, -front - 0.56], [r, 6.35, -front - 0.56], 0x593932);
        const key = i === 9, h = key ? 0.284 : 0.245, z = -front + (key ? 0.128 : 0.071);
        const lo = [x + 0.007, a, z], hi = [r - 0.007, b, z];
        const left = [x * 1.081 + 0.006, a + h, z], right = [r * 1.081 - 0.006, b + h, z];
        quad(trim, lo, hi, right, left, key ? cream : i % 2 ? 0xc48159 : 0xbf734d);
        quad(trim, [x, a, -front], [r, b, -front], hi, lo, 0x704830);
        quad(trim, left, right, [right[0], b + h, -front], [left[0], a + h, -front], 0xb48164);
    }
    trim.box(0, 6.34, -front - 0.24, 2 * w, 0.12, 0.71, 0x713e2e);
    trim.box(0, 6.47, -front - 0.21, 2 * w + 0.02, 0.14, 0.86, stonework);
    // Moulded piers straddle the joints between neighbouring arches.
    const pier = new Batch();
    const depth = front / cos(rad * pitch / 2);
    pier.box(0, 3.15, -depth + 0.11, 0.55, 6.86, 0.54, 0x994836);
    for (const [y, h, w, c] of [[0.21, 0.92, 0.67, 0x494647], [0.73, 0.14, 0.72, stonework],
        [spring, 0.19, 0.69, stonework], [6.36, 0.18, 0.72, 0x683629], [6.57, 0.26, 0.82, stonework]]) {
        pier.box(0, y, -depth + 0.115, w, h, w, c);
    }
    rod(pier, [-0.29, -0.22, -depth + 0.36], [-0.29, 6.35, -depth + 0.36], 0.056, iron);
    for (const y of [1.32, 3.55, 5.79]) pier.box(-0.29, y, -depth + 0.353, 0.14, 0.083, 0.17, 0x373b36);
    return pier;
}

const doorLight = { cols: 4, rows: 2, w: 1.92, h: 1.54, y: 3.31, z: 0 };
const backLight = { cols: 6, rows: 4, w: 4.14, h: 3.24, y: 3.64, z: -rear + 0.14 };
const shopLight = { cols: 4, rows: 5, w: 2.76, h: 3.4, y: 3.56, z: 0.14 };

// Leave actual reveals through the masonry, including the backs of the open bays.
function windowWall(b, x, z, width, depth, base, top, colour, { w, h, y }) {
    const bottom = y - h / 2, head = y + h / 2;
    b.box(x, (base + bottom) / 2, z, width, bottom - base, depth, colour);
    b.box(x, (head + top) / 2, z, width, top - head, depth, colour);
    for (const s of sides) b.box(x + s * (width + w) / 4, y, z, (width - w) / 2, h, depth, colour);
}

function frame(b, x, { w, h, y, z, cols, rows }, colour, bar = 0.072) {
    for (const s of sides) {
        b.box(x + s * w / 2, y, z, bar, h + bar, 0.14, colour);
        b.box(x, y + s * h / 2, z, w, bar, 0.152, colour);
    }
    // Narrower glazing bars let the light through at an oblique angle.
    for (let i = 1; i < cols; i++) b.box(x + (i / cols - 0.5) * w, y, z, bar * 0.72, h, 0.073, colour);
    for (let j = 1; j < rows; j++) b.box(x, y + (j / rows - 0.5) * h, z, w, bar * 0.72, 0.081, colour);
}

// Four small variations of a soot film. The edges collect more dirt and
// the streaks run down to the putty. Pack gloss, tint and opacity into one map.
function oldGlass() {
    const film = texture(256, (ctx, size) => {
        const pixels = ctx.createImageData(size, size);
        const cell = size / 2;
        const streaks = Array.from({ length: size }, () => random(-1, 1));
        for (let y = 0; y < size; y++) {
            const v = (y % cell + 0.5) / cell;
            for (let x = 0; x < size; x++) {
                const u = (x % cell + 0.5) / cell;
                const edge = Math.min(u, 1 - u, v, 1 - v);
                const runs = streaks[x] + 0.65 * streaks[x >> 2] + 0.6 * sin(x * 0.24 + y * 0.013);
                const dirt = range(edge, 0.22, 0.025) * 0.45 + v ** 5 * 0.28 +
                    runs * (0.03 + 0.06 * v) + 0.07 * sin(0.13 * x + 0.07 * y) + random(-0.09, 0.09);
                const i = (y * size + x) * 4;
                pixels.data[i] = 247 - dirt * 110;
                pixels.data[i + 1] = 239 - dirt * 87;
                pixels.data[i + 3] = 186 + dirt * 98;
            }
        }
        ctx.putImageData(pixels, 0, 0);
    });
    const glass = paint({
        diffuseMap: film, diffuseMapChannel: 'ggg',
        gloss: 0.97, glossMap: film, glossMapChannel: 'r',
        opacity: 0.96, opacityMap: film, opacityMapChannel: 'a', opacityFadesSpecular: false,
        reflectivity: 3.7, blendType: BLEND_NORMAL, depthWrite: false,
        cull: CULLFACE_NONE, twoSidedLighting: true
    });
    glass.shaderChunksVersion = '2.25';
    shedReflections(app.graphicsDevice, glass.getShaderChunks());
    shedReflectionsWGSL(app.graphicsDevice, glass.shaderChunks.wgsl);
    useScenery(glass);
    glass.update();
    return glass;
}

// One double-sided sheet per light. Draw the back windows before the
// closed doors, then the open leaves nearest the camera, in a single batch.
function glaze(set, windows) {
    const b = new Batch();
    for (const { light, x, angle = 0, tx = 0, tz = 0 } of windows) {
        const { cols, rows, w, h, y, z } = light;
        const c = cos(angle * rad), s = sin(angle * rad);
        for (let i = 0; i < cols; i++) {
            for (let j = 0; j < rows; j++) {
                const k = b.p.length / 3;
                const u0 = Math.floor(random(0, 2)), v0 = Math.floor(random(0, 2));
                const tint = random(0.83, 1.12);
                // Small variations in the seating of the individual panes.
                const yaw = angle * rad + random(-0.018, 0.018), tilt = random(-0.016, 0.016);
                for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
                    const px = x + ((i + u) / cols - 0.5) * w;
                    b.vertex(tx + c * px + s * z, y + (0.5 - (j + v) / rows) * h, tz + c * z - s * px,
                        sin(yaw), tilt, cos(yaw), 0x3c5961, tint, (u0 + u) / 2, (v0 + v) / 2);
                }
                b.f.push(k, k + 1, k + 2, k, k + 2, k + 3);
            }
        }
    }
    draw('Roundhouse glass', b.mesh(), oldGlass(), set, 0, 0, 0, false);
}

function roof(wall, trim) {
    // All the way to the back wall the roof widens with the fan.
    const w = width(front), back = width(rear);
    windowWall(wall, 0, -rear, 2 * back, 0.48, -0.3, 6.42, 0x6a6158, backLight);
    frame(trim, 0, backLight, iron);
    // Cinder-stained flags continue past the doors to the back wall.
    // The wedge covers the grass and supports the recessed sleepers.
    quad(trim, [-w, -0.204, -front], [w, -0.204, -front],
        [back, -0.204, -rear], [-back, -0.204, -rear], 0x46413f);
    for (const s of sides) {
        const a = [s * w, 6.25, -front], b = [s * back, 6.25, -rear];
        const c = [0, 7.84, -rear], d = [0, 7.84, -front];
        const slab = s > 0 ? [d, a, b, c] : [a, d, c, b];
        // The slate courses broaden towards the back of each wedge.
        const edge = (r, u) => [s * width(r) * u, 7.84 - 1.59 * u, -r];
        for (let i = 0; i < 16; i++) {
            const u = (s > 0 ? i : 16 - i) / 16, v = u + s / 16;
            quad(trim, edge(front, u), edge(front, v), edge(rear, v), edge(rear, u), i % 2 ? 0x465059 : 0x4c565f);
        }
        quad(trim, ...slab.reverse().map(([x, y, z]) => [x, y - 0.11, z]), 0x251f20);
        for (const radius of [front, rear]) {
            const x = s * width(radius);
            rod(trim, [x, 6.29, -radius], [0, 7.85, -radius], 0.085, 0x37393a);
        }
        for (const r of [front + 0.9, front + 6, rear - 2]) {
            rod(trim, [s * width(r), 6.15, -r], [0, 7.58, -r], 0.092, iron);
            rod(trim, [s * width(r), 6.15, -r], [0, 6.15, -r], 0.068, iron);
            rod(trim, [s * width(r) * 0.48, 6.87, -r], [0, 6.15, -r], 0.05, iron);
        }
    }
    for (const radius of [front, rear]) {
        // Butt the gable up to the lintel without doubling its front face.
        const x = width(radius) * (7.84 - 6.35) / 1.59;
        quad(wall, [-x, 6.35, -radius], [x, 6.35, -radius], [0.015, 7.84, -radius], [-0.015, 7.84, -radius], 0xddddda);
    }
    // A circular cast vent sits just below each ridge.
    const zFace = -front + 0.05;
    trim.blob(0, 6.985, zFace, 0.364, 0.364, 0.078, stonework, 0, 10, 16);
    trim.blob(0, 6.985, zFace + 0.044, 0.293, 0.293, 0.077, iron, 0, 10, 16);
    for (let j = -2; j <= 2; j++) {
        trim.box(0, 6.985 + j * 0.1, zFace + 0.117, 0.52 - 0.034 * j ** 2, 0.033, 0.046, 0x48554f);
    }
    // A louvred ridge ventilator and a cast smoke jack above the funnel.
    trim.box(0, 7.96, -front - 9.5, 1.48, 0.99, 12.6, iron);
    for (let i = 0; i < 4; i++) trim.box(0, 7.73 + i * 0.16, -front - 9.5, 1.58, 0.074, 12.7, 0x5a5a52);
    trim.box(0, 8.53, -front - 9.5, 1.91, 0.18, 13.02, 0x333941);
    const z = -front - 1.25;
    rod(trim, [0, 5.79, z], [0, 6.51, z], 0.74, iron, 0.35, 14);
    rod(trim, [0, 6.5, z], [0, 8.79, z], 0.35, iron, 0.35, 14);
    rod(trim, [0, 8.69, z], [0, 8.88, z], 0.43, 0x393839, 0.43, 14);
    rod(trim, [0, 8.89, z], [0, 9.17, z], 0.55, iron, 0.002, 14);
}

const leafLength = jamb - 0.024;
function door(s) {
    const b = new Batch();
    const length = leafLength;
    const colour = [0x2a5a50, 0x2d6053, 0x306257, 0x2f5c55];
    for (let i = 0; i < 13; i++) {
        const d = (i + 0.5) * length / 13;
        const plank = (lo, hi) => b.box(-s * d, (lo + hi) / 2, 0, length / 13 - 0.007, hi - lo, 0.108, colour[i % 4]);
        const cut = i > 0 && i < 12;
        if (cut) plank(0.04, doorLight.y - doorLight.h / 2);
        const start = b.p.length;
        plank(cut ? doorLight.y + doorLight.h / 2 : 0.04, 4.56);
        // Saw each plank to the actual curve at both edges.
        for (let k = start; k < b.p.length; k += 3) {
            if (b.p[k + 1] > 4.5) b.p[k + 1] = crown(jamb + s * b.p[k]) - 0.034;
        }
    }
    const mid = -s * length / 2;
    for (const x of [-s * 0.086, -s * (length - 0.086)]) b.box(x, 2.35, 0, 0.132, 4.57, 0.179, green);
    for (const y of [0.23, 2.1, 4.46]) {
        b.box(mid, y, 0, length, 0.154, 0.185, green);
        b.box(mid * 0.66, y, 0.109, 1.53, 0.078, 0.051, iron);
        b.box(0, y, 0.087, 0.111, 0.29, 0.13, iron);
        for (const x of [0.2, 0.72, 1.35]) b.box(-s * x, y, 0.144, 0.035, 0.037, 0.022, 0x96836a);
    }
    rod(b, [-s * 0.11, 0.3, -0.07], [-s * 2.14, 2.07, -0.07], 0.079, 0x397564, 0.079, 4);
    frame(b, mid, doorLight, 0x68907d, 0.058);
    b.box(-s * 2.08, 1.49, 0.099, 0.064, 0.39, 0.099, iron);
    return b.mesh();
}

// The corner workshops flank the fan. Brick pilasters and tall, small-pane
// iron windows break up the long walls at each end of the shed.
function workshops(outer, set, windows) {
    const trim = new Batch(), stores = new Batch();
    const l = front / cos(rad * pitch / 2), r = rear / cos(rad * pitch / 2);
    for (const s of sides) {
        trim.box(s * (l + r) / 2, 6.29, 0.08, r - l, 0.21, 0.62, stonework);
        trim.box(s * (l + r) / 2, 0.16, 0.05, r - l, 0.94, 0.51, 0x564f49);
        for (let j = 0; j < 4; j++) {
            const x = s * (l + (j + 0.5) * (r - l) / 4);
            windowWall(outer, x, 0.03, (r - l) / 4, 0.42, -0.28, 6.28, 0xf6f1ed, shopLight);
            outer.box(x + s * (r - l) / 8, 3.08, 0.19, 0.44, 6.45, 0.47, 0xe9ddd5);
            frame(trim, x, shopLight, 0xa39e88);
            windows.push({ light: shopLight, x });
            for (const y of [1.73, 5.38]) trim.box(x, y, 0.32, 3.15, 0.193, 0.29, stonework);
        }
        // A small timber coal staith, kept clear of the sweep of the bridge.
        const x = s * 16;
        for (let j = 0; j < 5; j++) {
            const y = -0.07 + 0.31 * j;
            for (const z of [1.45, 4.85]) stores.box(x, y, z, 5.46, 0.292, 0.16, 0x765741);
            for (const sign of sides) stores.box(x + 2.64 * sign, y, 3.15, 0.17, 0.286, 3.23, 0x694e37);
        }
        for (let j = -2; j <= 2; j++) trim.box(x + j * 1.29, 0.63, 4.97, 0.19, 1.86, 0.18, iron);
        trim.box(x, 0.301, 3.15, 5.13, 1.21, 3.19, 0x232326);
        part('MineralLoad', set, x, -1.37, 3.15, s * 90).setLocalScale(1.13, 1, 0.84);
    }
    trim.add(set);
    stores.add(set, timber);
}

function fan(set, detail, brick) {
    const wall = new Batch(), trim = new Batch(), wood = new Batch(), rails = new Batch();
    const pier = entrance(wall, trim).mesh();
    roof(wall, trim);
    depotTrack(wood, rails, 0, -rear + 0.4, -joint - 0.027);
    const masonry = wall.mesh(), details = trim.mesh(), ties = wood.mesh(), track = rails.mesh();
    const leaves = sides.map(door);
    const windows = [], closedDoors = [], openDoors = [];
    const signs = new Batch();
    function place(mesh, angle, material = matte, x = 0, z = 0) {
        draw('Roundhouse bay', mesh, material, set, x, 0, z).setLocalEulerAngles(0, angle, 0);
    }
    for (let i = -4; i <= 4; i++) {
        const angle = -i * pitch, a = angle * rad;
        const rotate = (x, z) => [x * cos(a) + z * sin(a), z * cos(a) - x * sin(a)];
        place(masonry, angle, brick);
        place(details, angle);
        windows.push({ light: backLight, x: 0, angle });
        // Keep the permanent way in the same instancing and reflection
        // groups as the main line. Only the buildings go into the windows.
        draw('Sleepers', ties, timber, detail, 0, 0, 0, false).setLocalEulerAngles(0, angle, 0);
        draw('Rails', track, polished, detail, 0, 0, 0, false).setLocalEulerAngles(0, angle, 0);
        place(pier, angle + pitch / 2);
        // The tall leaves fold clear of the running plate on either side.
        const open = i === 0 ? 93 : i === -3 ? 77 : i === 2 ? 32 : 0;
        for (const [j, s] of sides.entries()) {
            const [tx, tz] = rotate(s * jamb, -front + 0.064);
            const yaw = angle + s * open;
            place(leaves[j], yaw, matte, tx, tz);
            (open ? openDoors : closedDoors).push({ light: doorLight, x: -s * leafLength / 2, angle: yaw, tx, tz });
        }
        const start = signs.p.length / 3;
        for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) {
            const [x, z] = rotate((u - 0.5) * 0.68, -front + 0.076);
            signs.vertex(x, 6.05 + (0.5 - v) * 0.47, z, sin(a), 0, cos(a), 0xffffff, 1, (i + 4 + u) / 9, v);
        }
        signs.f.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    place(pier, -90);
    const plates = texture(1152, (ctx, w, h) => {
        ctx.fillStyle = '#142522';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = ctx.fillStyle = '#ffedca';
        ctx.lineWidth = 3;
        ctx.font = 'bold 73px "Times New Roman", serif';
        ctx.textAlign = 'center';
        for (let i = 0; i < 9; i++) {
            ctx.strokeRect(i * 128 + 6, 6, 116, h - 12);
            ctx.fillText(i + 1, 64 + i * 128, h - 20);
        }
    }, 96);
    signs.add(detail, paint({ diffuseMap: plates }), false);
    const outer = new Batch();
    workshops(outer, detail, windows);
    withSeed(1840, () => glaze(set, [...windows, ...closedDoors, ...openDoors]));
    // Tapered brick stack with a corbelled cap behind the workshops.
    const x = -13, z = -34;
    for (let i = 0; i < 4; i++) {
        const point = (n, r, y) => [x + r * cos(n * PI / 2 + PI / 4), y, z + r * sin(n * PI / 2 + PI / 4)];
        quad(outer, point(i + 1, 1.94, 0), point(i, 1.94, 0), point(i, 1.08, 13), point(i + 1, 1.08, 13), 0xe7d2c8);
    }
    for (const [y, w, h, c] of [[11.8, 1.84, 0.18, 0x804d3f], [12.4, 1.78, 0.31, 0xfff0da],
        [12.86, 1.95, 0.42, 0xf3d9ce], [13.12, 2.07, 0.17, 0x634842]]) outer.box(x, y, z, w, h, w, c);
    outer.add(set, brick);
}

function well(set, detail, stone, brick) {
    const floor = new Batch(), rim = new Batch(), lining = new Batch();
    // Build the yard outwards from a real hole in the terrain. There is
    // no horizontal ground plane through the bridge or the central bearing.
    const bottom = -1.99, n = 120;
    for (let j = 0; j < n; j++) {
        const a = 2 * PI * j / n, b = 2 * PI * (j + 1) / n;
        const point = (r, y, t) => [r * sin(t), y, r * cos(t)];
        const band = (batch, r, h, next, y, c) =>
            quad(batch, point(r, h, a), point(r, h, b), point(next, y, b), point(next, y, a), c, 3.2);
        // Close the circle on a square edge at the next lineside tile.
        const edge = (t) => point(exit / Math.max(Math.abs(sin(t)), Math.abs(cos(t))), -0.366, t);
        quad(floor, edge(a), edge(b), point(16, -0.227, b), point(16, -0.227, a), 0xcac1b6, 3.2);
        band(floor, 16, -0.227, pit + 0.41, -0.228, 0xb9afa8);
        // Dark, oil-stained cinders beside the bearing and the ring rail.
        band(floor, pit, bottom, ring, bottom, 0x4c4947);
        band(floor, ring, bottom, 1, bottom, 0x716966);
        band(lining, pit, -0.21, pit, bottom, 0xbcaaa2);
        const c = [0x9c9081, 0xc0ad98, 0xad9d8e, 0xb19e88][j % 4];
        band(rim, pit + 0.48, -0.156, pit - 0.03, -0.156, c);
        band(rim, pit - 0.03, -0.156, pit - 0.03, -0.33, 0x827668);
        band(rim, pit + 0.48, -0.29, pit + 0.48, -0.156, 0x837464);
        // Rail for the carrying wheels and its continuous concrete bed.
        for (const [w, h, y, colour] of [[0.32, -1.84, bottom, 0x71685e], [0.078, -1.7, -1.84, 0x514037]]) {
            band(rim, ring + w, h, ring - w, h, w < 0.1 ? 0xbcbab1 : 0x998e81);
            band(rim, ring - w, h, ring - w, y, colour);
            band(rim, ring + w, y, ring + w, h, colour);
        }
    }
    rod(rim, [0, -2.04, 0], [0, -1.26, 0], 1.37, 0x706459, 1.37, 32);
    rim.box(0, -1.25, 0, 2.21, 0.23, 2.21, 0x353330);
    draw('Ballast', floor.mesh(true), stone, set, 0, 0, 0, false);
    lining.add(detail, brick, false);
    rim.add(detail);
}

// The same hills close the horizon on both sets. Fill the space occupied
// by the turntable with meadow when viewing the line from Knapford.
function backdrop(grass) {
    const landscape = node('Western hills', app.root, 0, 0, turntableZ);
    const hills = new Batch();
    const lawn = (left, right, back, end) => {
        quad(hills, [left, -0.366, end], [right, -0.366, end], [right, -0.366, back], [left, -0.366, back], 0xffffff);
    };
    lawn(-175, 175, -150, -exit);
    lawn(-175, -exit, -exit, exit);
    lawn(exit, 175, -exit, exit);
    for (let i = -4; i <= 4; i++) {
        hills.blob(i * 25, -6.5, -74 - random(0, 24), 43, random(21, 38), 39, 0xf2f1e7, 0.084, 8, 14);
    }
    hills.add(landscape, grass, false);
    const field = new Batch();
    quad(field, [-exit, -0.366, exit], [exit, -0.366, exit],
        [exit, -0.366, -exit], [-exit, -0.366, -exit], 0xffffff);
    const meadow = field.add(landscape, grass, false);
    return (z, depot) => {
        landscape.enabled = Math.abs(z - turntableZ) < 225;
        meadow.enabled = !depot;
    };
}

function turntable(set) {
    const bridge = node('Turntable', set);
    const steel = new Batch(), deck = new Batch(), rails = new Batch();
    depotTrack(deck, rails, 0, -joint + 0.041, joint - 0.041, true);
    for (const s of sides) {
        // Riveted plate girders, with the walking boards outboard of the rails.
        const x = s * 1.61;
        steel.box(x, -0.87, 0, 0.14, 0.88, 20.55, 0x394947);
        for (const y of [-0.46, -1.31]) steel.box(x, y, 0, 0.33, 0.09, 20.62, 0x253332);
        for (let j = -8; j <= 8; j++) {
            const z = j * 1.23;
            steel.box(x + s * 0.114, -0.88, z, 0.093, 0.809, 0.102, 0x58625c);
            if (s > 0) steel.box(0, -0.54, z, 4.44, 0.22, 0.126, 0x323d3e);
            for (const y of [-0.61, -0.84, -1.13]) steel.box(x + s * 0.166, y, z, 0.039, 0.059, 0.059, 0x918777);
        }
        steel.box(0, -0.76, 10.24 * s, 3.64, 0.62, 0.22, 0x9d3e2f);
        for (const end of sides) {
            const z = end * Math.sqrt(ring ** 2 - x ** 2);
            rod(steel, [x - 0.127, -1.32, z], [x + 0.127, -1.32, z], 0.38, iron, 0.38, 12);
            steel.box(x + 0.13 * s, -1.29, z, 0.16, 0.24, 0.36, 0x494848);
        }
        // Low safety rails leave the cab steps clear. Uprights and deck
        // travel together, including the locking lever at the far end.
        const rail = s * 2.17;
        steel.box(rail, -0.255, 0, 0.12, 0.2, 19.91, green);
        for (let j = -6; j <= 6; j++) {
            const z = j * 1.63;
            steel.box(rail, -0.067, z, 0.13, 0.22, 0.144, iron);
            rod(steel, [rail, -0.16, z], [rail, 0.868, z], 0.043, 0x43554e);
        }
        for (const y of [0.35, 0.86]) rod(steel, [rail, y, -9.83], [rail, y, 9.83], 0.038, cream);
        steel.box(s * 1.98, 0, -s * 9.36, 0.31, 0.54, 0.44, green);
        rod(steel, [s * 1.95, 0.16, -s * 9.36], [s * 1.95, 1.07, -s * 9.1], 0.046, iron);
        steel.blob(s * 1.95, 1.07, -s * 9.1, 0.088, 0.104, 0.088, 0xb92f21, 0, 4, 8);
    }
    deck.add(bridge, timber);
    steel.add(bridge);
    draw('Turntable rails', rails.mesh(), polished, bridge, 0, 0, 0, false);
    return bridge;
}

function approaches(set, detail, stone, woodland) {
    const wood = new Batch(), rails = new Batch(), ash = new Batch(), stops = new Batch();
    for (const x of [-5.6, 0, 5.6]) {
        const from = x ? 13.77 : joint + 0.027;
        const to = exit + (x < 0 ? 3.2 : 0);
        depotTrack(wood, rails, x, from, to - 0.005);
        const z = x ? from - 0.46 : pit + 0.43;
        quad(ash, [x - 1.77, -0.212, to], [x + 1.77, -0.212, to],
            [x + 1.77, -0.212, z], [x - 1.77, -0.212, z], 0xe7dcd5, 3.2);
        for (const s of sides) {
            const a = x + s * 1.77, b = x + s * 2.45;
            const face = [[a, -0.212, to], [b, -0.38, to], [b, -0.38, z], [a, -0.212, z]];
            quad(ash, ...(s < 0 ? face.reverse() : face), 0xb5aea7, 3.2);
        }
        if (!x) continue;
        for (const s of sides) {
            const r = x + gauge * s;
            stops.box(r, 0.42, from + 0.86, 0.19, 1.12, 0.29, iron);
            rod(stops, [r, 0, from], [r, 0.92, from + 0.85], 0.133, iron, 0.133, 4);
            stops.box(r, 0.96, from + 1.13, 0.61, 0.35, 0.15, cream);
        }
        stops.box(x, 0.96, from + 1.01, 3.13, 0.41, 0.19, 0xb73827);
    }
    draw('Sleepers', wood.mesh(), timber, detail, 0, 0, 0, false);
    draw('Rails', rails.mesh(), polished, detail, 0, 0, 0, false);
    draw('Ballast', ash.mesh(true), stone, detail, 0, 0, 0, false);
    stops.add(detail);
    const tree = woodland.trees(set);
    for (let i = -10; i <= 10; i++) {
        const angle = i * 0.17, r = random(38, 48);
        tree(sin(angle) * r, -cos(angle) * r, random(1.13, 1.76));
    }
    for (const s of sides) {
        tree(s * 23, 8, 1.28);
        tree(s * 26, 13, 1.13);
    }
}

function operator(set) {
    // A paved refuge and operating stand between the two middle roads.
    const stand = new Batch();
    const x = -2.04, z = -11.6;
    for (let j = -2; j <= 2; j++)
        stand.box(x - j * 0.078, -0.18, z - j * 0.442, 0.83, 0.18, 0.43, 0x928779);
    stand.box(x, 0.042, z + 0.52, 0.42, 0.26, 0.42, iron);
    rod(stand, [x, 0.17, z + 0.52], [x, 1.14, z + 0.52], 0.148, green, 0.095);
    rod(stand, [x, 1.19, z + 0.32], [x, 1.19, z + 0.62], 0.097, iron);
    stand.add(set);
    const rim = new Batch();
    const handle = (a) => [0.32 * cos(a), 0.32 * sin(a), 0];
    for (let i = 0; i < 16; i++) {
        const a = i * PI / 8;
        rod(rim, handle(a), handle(a + PI / 8), 0.036, 0x983f2c);
        if (i % 4 === 0) rod(rim, handle(a), [0, 0, 0], 0.025, iron);
    }
    const wheel = draw('Handwheel', rim.mesh(), matte, set, x, 1.19, z + 0.37);
    const { limbs, head } = figure('staff', set, x, -0.086, z - 0.105);
    // Keep both hands on the rim through the travel of the control.
    // Once the lock drops, the operator looks up towards the road.
    return (t, turn) => {
        const angle = 40 * turn - 20;
        wheel.setLocalEulerAngles(0, 0, angle);
        for (const { arm, sign } of limbs) arm.setLocalEulerAngles(-66 - sign * sin(angle * rad) * 37, 0, 0);
        const watch = range(t, 116.32, 117.12);
        head.setLocalEulerAngles(13 - 21 * watch, 14 + 56 * watch, 0);
    };
}

export function roundhouse({ stone, woodland, grass }) {
    const set = node('Roundhouse', app.root, 0, 0, turntableZ);
    const detail = node('Yard machinery', set);
    const brick = brickwork();
    well(set, detail, stone, brick);
    const horizon = backdrop(grass);
    fan(set, detail, brick);
    approaches(set, detail, stone, woodland);
    const bridge = turntable(detail);
    const operate = operator(detail);
    return (t, z) => {
        const depot = inDepot(t);
        horizon(z, depot);
        set.enabled = depot;
        if (!depot) return;
        // The empty bridge finishes turning before the clock insert.
        // Sample the angle from the recording so seeking never leaves
        // the rails out of register when Thomas starts for the station.
        const turn = t >= nextMorning ? 1 - range(t, nextMorning - 0.8, 116.53) : 0;
        bridge.setLocalEulerAngles(0, pitch * turn, 0);
        operate(t, turn);
    };
}
