import { Batch, draw, node, paint, part, PI, cos, sin, abs, random, range, texture, withSeed } from './engine.js';
import { arc, bend, valleyZ } from './curve.js';
import { chase, inValley } from './direction.js';
import { waterReflection } from './opening.js';
import { curvedTracks, timber, polished } from './track.js';

const span = 16, end = 4.5 * span, spring = -8.85, water = -23.6;
const west = -3.48, east = 9.08;
const limestone = [0xdec399, 0xc3aa86, 0xd1b488, 0xc7ab83, 0xe7d2ab, 0xdbc8a7];
const pick = (items) => items[Math.floor(random(0, items.length))];

// Dressed stone in irregular courses. The same small map wraps around
// the piers, along the spandrels and into the barrel of each arch.
function masonry() {
    const diffuseMap = texture(512, (ctx, n) => {
        ctx.fillStyle = '#79746c';
        ctx.fillRect(0, 0, n, n);
        for (let y = 0; y < n; y += 32) {
            for (let x = -random(8, 80); x < n;) {
                const w = Math.round(random(44, 99)), c = Math.floor(random(159, 211));
                ctx.fillStyle = 'rgb(' + (c + 13) + ',' + (c + 5) + ',' + (c - 8) + ')';
                ctx.fillRect(x, y, w - 2, 30);
                ctx.fillStyle = '#fff6db55';
                ctx.fillRect(x, y, w - 2, 2);
                ctx.fillStyle = '#453f3544';
                ctx.fillRect(x, y + 27, w - 2, 3);
                x += w;
            }
        }
        const img = ctx.getImageData(0, 0, n, n);
        for (let i = 0; i < img.data.length; i += 4) {
            const grain = random(-23, 23);
            for (let j = 0; j < 3; j++) img.data[i + j] += grain;
        }
        ctx.putImageData(img, 0, 0);
    });
    return paint({ diffuseMap, gloss: 0.045 });
}

function viaduct(set) {
    const stone = new Batch(), trim = new Batch();
    // In the straightened coordinates of the bridge, +s is forward.
    function quad(batch, points, normal, colour, light = 1) {
        const i = batch.p.length / 3;
        for (const [x, y, s] of points) {
            batch.vertex(x, y, s, ...normal, colour, light);
        }
        batch.f.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    function wall(batch, sign, offset, points, colour, light) {
        const x = (sign > 0 ? east : west) + offset * sign;
        if (sign < 0) points.reverse();
        quad(batch, points.map(([s, y]) => [x, y, s]), [sign, 0, 0], colour, light);
    }
    for (let bay = -4; bay <= 4; bay++) {
        const mid = bay * span;
        const rim = (angle, r) => [mid + r * sin(angle), spring + r * cos(angle)];
        const count = 29;
        for (let i = 0; i < count; i++) {
            const a = PI * (i / count - 0.5), b = a + PI / count;
            const p = rim(a, 6.63), q = rim(b, 6.63);
            const c = pick(limestone), key = i === (count - 1) / 2;
            const outer = key ? 7.7 : 7.37;
            for (const sign of [-1, 1]) {
                wall(stone, sign, 0, [p, [p[0], -0.37], [q[0], -0.37], q], 0xe1d1b3);
                // Projecting voussoirs, with a deeper central keystone.
                wall(trim, sign, key ? 0.19 : 0.106,
                    [rim(a + 0.002, 6.62), rim(a + 0.002, outer), rim(b - 0.002, outer), rim(b - 0.002, 6.62)],
                    key ? 0xf6e2b9 : c, 0.94);
            }
            const angle = (a + b) / 2;
            quad(stone, [[west - 0.1, p[1], p[0]], [east + 0.1, p[1], p[0]],
                [east + 0.1, q[1], q[0]], [west - 0.1, q[1], q[0]]],
                [0, -cos(angle), -sin(angle)], 0xc6b7a4, 0.77);
        }
    }
    for (let s = -end; s <= end; s += span) {
        const foot = -25.5;
        const profile = [[s - 2.01, foot], [s - 1.37, spring], [s + 1.37, spring], [s + 2.01, foot]];
        for (const sign of [-1, 1]) {
            wall(stone, sign, 0, profile.slice(), 0xd5c9ad);
            wall(stone, sign, 0, [[s - 1.37, spring], [s - 1.37, -0.37],
                [s + 1.37, -0.37], [s + 1.37, spring]], 0xe1d1b3);
            const z = s + sign * 1.37, base = s + sign * 2.01;
            const face = [[west, spring, z], [west, foot, base], [east, foot, base], [east, spring, z]];
            quad(stone, sign > 0 ? face : face.reverse(), [0, 0.038, sign], 0xc7baa4, 0.89);
            const side = sign > 0 ? east : west;
            stone.box(side, -4.74, s, 0.45, 7.79, 1.35, 0xe6d6ba);
            trim.box(side, -1.08, s, 0.77, 0.3, 1.63, 0xddc69e);
            trim.box(side, -8.54, s, 0.84, 0.26, 1.64, 0xb9a382);
        }
        trim.box(2.8, spring - 0.28, s, 13.41, 0.45, 3.2, 0xb8a285);
        trim.box(2.8, spring - 0.61, s, 13.15, 0.21, 3.06, 0x97836d);
        stone.box(2.8, -23.7, s, 13.8, 4.15, 4.54, 0xb7ac98);
        trim.box(2.8, -21.54, s, 14.06, 0.29, 4.79, 0x938776);
    }
    // A continuous deck over the arch barrels. Segment everything along
    // the track before bending it, including the shadow line under the coping.
    for (let s = -end - 4; s < end + 4; s++) {
        trim.box(2.8, -0.505, s + 0.5, 12.62, 0.28, 1, 0x817464);
        for (const x of [west, east]) {
            stone.box(x, 0.045, s + 0.5, 0.45, 0.87, 1, 0xe3d3b6);
            trim.box(x, -0.49, s + 0.5, 0.88, 0.27, 1, 0xd9bf98);
            trim.box(x, -0.723, s + 0.5, 0.62, 0.19, 1, 0x97795c);
            trim.box(x, 0.54, s + 0.5, 0.62, 0.14, 0.993, pick(limestone));
        }
    }
    for (const sign of [-1, 1]) {
        stone.box(2.8, -6.48, (end + 2.7) * sign, 12.47, 12.11, 3.25, 0xd4c4ae);
    }
    for (let i = 0; i < stone.p.length; i += 3) {
        const x = stone.p[i], y = stone.p[i + 1], s = stone.p[i + 2];
        const j = 2 * (i / 3);
        stone.uv[j] = (abs(stone.n[i]) > 0.5 ? s : x) / 5.6;
        stone.uv[j + 1] = (abs(stone.n[i + 1]) > 0.71 ? s : y) / 5.6;
    }
    draw('Viaduct', bend(stone).mesh(), masonry(), set, 0, 0, 0);
    bend(trim).add(set);
}

// The river meanders across the bottom of the valley. Keep the abutments
// embedded in the hills and the final approach level under both roads.
const stream = (x) => 6 * sin((x - 3) * 0.068) + 2 * sin(x * 0.13);
function ground(x, s) {
    const bank = abs(s - stream(x)), verge = abs(x - 2.8);
    const hills = 5 * sin(x * 0.051 + s * 0.045) + 3 * cos(s * 0.13 - x * 0.086);
    const rough = 0.49 * sin(x * 0.45) * cos(s * 0.42) + 0.53 * cos(s * 0.29 - x * 0.135);
    const slope = range(bank, 10, 106);
    const valley = water - 1.4 + (3.3 + rough) * range(bank, 4, 10)
        + slope * (21 + hills) + range(verge, 31, 98) * range(bank, 14, 68) * (15 + hills);
    const approach = range(abs(s), 55, 75) * range(verge, 36, 7);
    return valley + approach * (-0.366 - valley);
}

function landscape(set, grass) {
    const terrain = new Batch();
    const nx = 126, ns = 224;
    for (let i = 0; i <= ns; i++) {
        const s = -180 + i * 2;
        for (let j = 0; j <= nx; j++) {
            const x = -174 + j * 2.25;
            const y = ground(x, s);
            const a = (ground(x - 1, s) - ground(x + 1, s)) / 2;
            const b = (ground(x, s - 1) - ground(x, s + 1)) / 2;
            const f = 1 / Math.hypot(a, 1, b);
            const k = terrain.p.length / 3;
            const shade = 0.8 + 0.113 * sin(0.13 * s) + 0.071 * cos(0.094 * x + 0.16 * s);
            terrain.vertex(x, y, s, a * f, f, b * f, y < water + 1 ? 0xe6cbaa : 0xf5ffed, shade);
            if (i && j) terrain.f.push(k - nx - 2, k - 1, k - nx - 1, k - nx - 1, k - 1, k);
        }
    }
    bend(terrain).add(set, grass, false);
    const peaks = new Batch();
    for (let i = 0; i < 44; i++) {
        const a = i * 2.4, r = random(215, 260) + 60 * range(cos(a), 0, 0.62);
        peaks.blob(r * cos(a), -18, r * sin(a), random(51, 84), random(32, 54),
            random(42, 73), pick([0x748e78, 0x819981, 0x7d9663, 0x52736c]), 0.076, 10, 18);
    }
    peaks.add(set, undefined, false);
}

function lineside(set, { leaf, woodland }) {
    function tree(x, s, scale) {
        const point = arc(s, x);
        const variant = random();
        woodland.plant(set, point.x, ground(x, s) - 0.4, point.z, scale,
            scale * random(0.89, 1.39), random(-180, 180), variant);
    }
    const copses = new Batch();
    for (let i = 0; i < 60; i++) {
        const x = random(-130, 58), s = random(-145, 215);
        if (abs(x - 2.8) < 24 || (x > 0 && abs(s) < 62)) continue;
        const c = pick([0x415f39, 0x658442, 0x748f48, 0x4c7642, 0x577546]);
        for (let j = 0; j < 30; j++) {
            const a = x + random(-11, 11), b = s + random(-8, 8);
            if (abs(b - stream(a)) < 10) continue;
            const p = arc(b, a), r = random(1.3, 3.35);
            // Low scrub next to the line, taller woodland up the valley.
            const height = 0.8 + 0.92 * range(abs(a - 2.8), 18, 55);
            const y = ground(a, b) + 0.4;
            copses.blob(p.x, y, p.z, r * 0.61, r * height * 0.61, r * 0.61, c, 0.24, 5, 7, 0.16);
            woodland.thicket(set, p.x, y, p.z, r, r * height, j);
        }
    }
    copses.add(set, leaf, false);
    for (const sign of [-1, 1]) {
        for (let i = 0; i < 19; i++) tree(random(-58, -11), sign * random(14, 74), random(0.44, 1));
        for (let i = 0; i < 8; i++) tree(random(14, 31), sign * random(18, 68), random(0.32, 0.51));
        for (let i = 0; i < 5; i++) tree(random(44, 49), sign * random(30, 55), random(0.48, 0.9));
        for (let i = 0; i < 14; i++) {
            const x = sign === 1 ? 11 : -5.4, s = 84 + 16 * i;
            const p = arc(s, x);
            woodland.hedge(set, p.x, ground(x, s) - 0.38, p.z, p.yaw * 180 / PI);
            if (i < 9) tree(x + sign * random(4, 11), s + random(-6, 6), random(0.65, 1.14));
        }
    }
    for (const [x, s] of [[-36, 82], [-53, 73], [-41, -52], [-34, 128], [-39, 139]]) {
        const p = arc(s, x);
        part('House', set, p.x, ground(x, s) - 0.81, p.z, random(-35, 35));
    }
}

function riverSurface(image) {
    const surface = paint({ useLighting: false, useSkybox: false });
    surface.shaderChunksVersion = '2.25';
    surface.getShaderChunks().set('emissivePS', `
        uniform sampler2D pond;
        uniform vec4 railBreeze;
        void getEmission() {
            vec4 screen = matrix_viewProjection * vec4(vPositionW, 1.0);
            vec2 uv = 0.5 + screen.xy / screen.w * vec2(0.5, -0.5);
            vec2 p = vPositionW.xz;
            float t = railBreeze.x;
            // Oblique, less regular ripples for the flowing water.
            p += vec2(p.y*0.47 + 0.32*sin(p.y*2.7+t), -p.x*0.57);
            float wave = sin(p.x*7.0 + 1.4*sin(p.y*1.6+t) + t*1.6) + 0.6*sin(dot(p,vec2(17.0,2.8))-t);
            float ripple = sin(p.x*3.1 + p.y*1.9 + wave*0.52 - t*0.7);
            uv += vec2(ripple*0.003, wave*0.009);
            vec3 reflected = texture2D(pond, uv).rgb;
            dEmission = reflected * (0.31 + (0.035*wave + 0.049*ripple) * 0.56) + vec3(0.005, 0.067, 0.097);
        }
    `);
    surface.shaderChunks.wgsl.set('emissivePS', `
        var pond: texture_2d<f32>;
        var pondSampler: sampler;
        uniform railBreeze: vec4f;
        fn getEmission() {
            let screen = uniform.matrix_viewProjection * vec4f(vPositionW, 1.0);
            var uv = 0.5 + screen.xy / screen.w * 0.5;
            var p = vPositionW.xz;
            let t = uniform.railBreeze.x;
            // Oblique, less regular ripples for the flowing water.
            p += vec2f(p.y*0.47 + 0.32*sin(p.y*2.7+t), -p.x*0.57);
            let wave = sin(p.x*7.0 + 1.4*sin(p.y*1.6+t) + t*1.6) + 0.6*sin(dot(p,vec2f(17.0,2.8))-t);
            let ripple = sin(p.x*3.1 + p.y*1.9 + wave*0.52 - t*0.7);
            uv += vec2f(ripple*0.003, -wave*0.009);
            let reflected = textureSample(pond, pondSampler, uv).rgb;
            dEmission = reflected * (0.31 + (0.035*wave + 0.049*ripple) * 0.56) + vec3f(0.005, 0.067, 0.097);
        }
    `);
    surface.setParameter('pond', image);
    surface.update();
    return surface;
}

function riverbanks(set) {
    const banks = new Batch();
    for (const sign of [-1, 1]) {
        for (let i = 0; i < 520; i++) {
            const x = random(-74, 46), s = stream(x) + sign * random(5.1, 8.3);
            const h = ground(x, s);
            if (h < water - 0.55) continue;
            const p = arc(s, x), r = random(0.12, 0.66);
            banks.blob(p.x, h, p.z, r * 1.4, r * 0.74, r,
                pick([0x887963, 0x827b71, 0x676863, 0xac9f87]), 0.27, 3, 5);
            if (h < water + 0.18 || random() < 0.44) continue;
            banks.blob(p.x, h + 0.1, p.z, r, r * 1.34, r * 1.1, pick([0x868238, 0x678441, 0x547038]), 0.27, 4, 6);
        }
    }
    banks.add(set);
}

function meadows(set) {
    const walls = new Batch(), sheep = new Batch();
    // Drape the coping and wall together over the sloping fields.
    function wall(x, s, dx, ds, length) {
        for (let i = 0; i < length; i++, x += dx, s += ds) {
            walls.box(x, -0.07, s, dx ? 1 : 0.5, 1.57, ds ? 1 : 0.5, pick([0x827864, 0x776b59, 0x867b65]));
            for (const j of [-0.25, 0.25])
                walls.box(x + dx * j, 0.74, s + ds * j, dx ? 0.49 : 0.55, random(0.17, 0.32), ds ? 0.49 : 0.55, 0xad9d81);
        }
    }
    wall(29, -59, 0, 1, 48);
    wall(29, 13, 0, 1, 119);
    wall(9, 47, 1, 0, 20);
    wall(-30, 17, 0, 1, 102);
    wall(-60, 58, 1, 0, 30);
    wall(-29, 58, 1, 0, 26);
    wall(-59, -35, 1, 0, 45);
    for (let i = 0; i < walls.p.length; i += 3) {
        walls.p[i + 1] += ground(walls.p[i], walls.p[i + 2]);
    }
    for (const x of [-3.34, 8.94]) {
        for (let s = 76; s <= 212; s += 2) {
            walls.box(x, 0.19, s, 0.145, 1.28, 0.145, 0x745338);
            for (const h of [0.15, 0.58]) walls.box(x, h, s + 1, 0.086, 0.12, 2, 0x97795a);
        }
    }
    bend(walls).add(set);
    for (const [x, s] of [[17, 31], [21, -25], [-19, 51], [25, 82]]) {
        for (let i = 0; i < 8; i++) {
            const a = x + random(-4, 4), b = s + random(-7, 7);
            const p = arc(b, a), y = ground(a, b), angle = random(0, 2 * PI);
            const body = (side, along, h, w, height, d, colour) => {
                sheep.blob(p.x + side * cos(angle) + along * sin(angle), y + h,
                    p.z - side * sin(angle) + along * cos(angle), w, height, d, colour, 0.07, 4, 7);
            };
            const fleece = pick([0xf2eed9, 0xe9dfc2, 0xfffaeb]);
            body(0, 0, 0.59, 0.42, 0.42, 0.42, fleece);
            body(0, 0.32, 0.61, 0.38, 0.39, 0.38, fleece);
            body(0, 0.63, i % 3 ? 0.38 : 0.82, 0.19, 0.24, 0.19, 0x393631);
            for (const sign of [-1, 1]) for (const leg of [-0.14, 0.44])
                body(0.16 * sign, leg, 0.16, 0.075, 0.31, 0.075, 0x504839);
        }
    }
    sheep.add(set);
}

export async function buildValley(props) {
    // Share construction with the playing introduction. Give each section
    // a local seed so yielding never consumes the main line's random stream.
    await new Promise(requestAnimationFrame);
    const set = node('Valley', undefined, 0, 0, valleyZ);
    const [ties, rails, ballast] = curvedTracks();
    for (let s = -144; s <= 240; s += 32) {
        const p = arc(s);
        const panel = node('Curved track', set, p.x, 0, p.z);
        panel.setLocalEulerAngles(0, p.yaw * 180 / PI, 0);
        draw('Sleepers', ties, timber, panel, 0, 0, 0, false);
        draw('Rails', rails, polished, panel, 0, 0, 0, false);
        draw('Ballast', ballast, props.stone, panel, 0, 0, 0, false);
    }
    const bridge = node('Valley masonry', set);
    withSeed(238711, () => viaduct(bridge));
    const reflect = waterReflection(set, bridge.findComponents('render'),
        { x: 0, y: water, width: 360, depth: 40, far: 190, name: 'River', material: riverSurface });
    await new Promise(requestAnimationFrame);
    withSeed(2297, () => landscape(set, props.grass));
    await new Promise(requestAnimationFrame);
    withSeed(5306, () => lineside(set, props));
    await new Promise(requestAnimationFrame);
    withSeed(259, () => riverbanks(set));
    withSeed(8716, () => meadows(set));
    return (t) => {
        set.enabled = inValley(t);
        reflect(set.enabled && t < chase);
    };
}
