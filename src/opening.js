import * as pc from 'playcanvas';
import { app, Batch, camera, col, draw, node, paint, part, PI, cos, sin, random, texture, sun, withSeed } from './engine.js';
import { figure } from './boarding.js';
import { opening, inValley } from './direction.js';
import { platformFence } from './platforms.js';
import { openingTrees } from './opening-trees.js';
import { forecourt } from './forecourt.js';

const iron = 0x292728, stone = 0xb9a68c, ivory = 0xeee4cc, green = 0x304e40;
const tau = PI * 2;

// Round members, including bicycle spokes and lamp brackets, share a mesh
// with the rest of the set. Build a ring perpendicular to the member.
function rod(batch, from, to, radius, colour = iron, top = radius, sides = 8) {
    const axis = new pc.Vec3(...to).sub(new pc.Vec3(...from)).normalize();
    const u = new pc.Vec3().cross(axis, Math.abs(axis.y) > 0.9 ? pc.Vec3.RIGHT : pc.Vec3.UP).normalize();
    const v = new pc.Vec3().cross(axis, u);
    const start = batch.p.length / 3;
    for (let i = 0; i < sides; i++) {
        const a = i * tau / sides;
        const n = u.clone().mulScalar(cos(a)).addScaled(v, sin(a));
        for (const [p, r] of [[from, radius], [to, top]]) {
            batch.vertex(p[0] + r * n.x, p[1] + r * n.y, p[2] + r * n.z, n.x, n.y, n.z, colour);
        }
        const j = start + i * 2, k = start + ((i + 1) % sides) * 2;
        batch.f.push(j, k, j + 1, k, k + 1, j + 1);
    }
}

// Reflect the local scenery without a shadow pass. Both water views are
// mutually exclusive with the side-window mirror.
export function waterReflection(set, scenery, { x, y, width, depth, near = 25, far, name, tint = [0.009, 0.017, 0.014, 0] }) {
    const layer = new pc.Layer({ name: name + ' reflection' });
    app.scene.layers.pushOpaque(layer);
    for (const component of scenery) {
        component.layers = [...component.layers, layer.id];
    }
    const fill = node(name + ' light', set);
    fill.addComponent('light', { type: 'directional', intensity: 1.65, layers: [layer.id] });
    fill.setEulerAngles(56, -47, 0);
    const mirror = node(name + ' camera', set);
    mirror.enabled = false;
    const image = new pc.Texture(app.graphicsDevice, {
        name: name + ' reflection', width: 512, height: 288, format: pc.PIXELFORMAT_SRGBA8,
        mipmaps: false, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE
    });
    mirror.addComponent('camera', {
        priority: -6, layers: [layer.id], clearColor: col('8091a6'), nearClip: near, farClip: far,
        renderTarget: new pc.RenderTarget({ colorBuffer: image, depth: true })
    });
    const water = new Batch();
    water.box(x, y - 0.05, 0, width, 0.1, depth, 0x11202b);
    const surface = paint({ useLighting: false, useSkybox: false });
    surface.shaderChunksVersion = '2.25';
    surface.getShaderChunks().set('emissivePS', `
        uniform sampler2D pond;
        uniform vec4 railBreeze;
        uniform vec4 waterTint;
        void getEmission() {
            vec4 screen = matrix_viewProjection * vec4(vPositionW, 1.0);
            vec2 uv = 0.5 + screen.xy / screen.w * vec2(0.5, -0.5);
            vec2 p = vPositionW.xz;
            float t = railBreeze.x;
            // Oblique, less regular ripples for the flowing water.
            p += waterTint.w * vec2(p.y*0.47 + 0.32*sin(p.y*2.7+t), -p.x*0.57);
            float wave = sin(p.x*7.0 + 1.4*sin(p.y*1.6+t) + t*1.6) + 0.6*sin(dot(p,vec2(17.0,2.8))-t);
            float ripple = sin(p.x*3.1 + p.y*1.9 + wave*0.52 - t*0.7);
            // Shelter the near reeds so their reflections meet the stalks.
            float chop = mix(0.23 + 0.77 * smoothstep(20.0, 48.0, screen.w), 1.0, waterTint.w);
            uv += vec2(ripple*0.003, wave*0.009) * chop;
            vec3 reflected = texture2D(pond, uv).rgb;
            dEmission = reflected * (0.31 + (0.035*wave + 0.049*ripple) * (1.0-0.44*waterTint.w)) + waterTint.rgb;
        }
    `);
    surface.setParameter('pond', image);
    surface.setParameter('waterTint', new Float32Array(tint));
    surface.update();
    water.add(set, surface, false);
    return (enabled = true) => {
        mirror.enabled = enabled;
        if (!enabled) return;
        const { x, y: eye, z } = camera.getPosition();
        const f = camera.forward;
        mirror.setPosition(x, 2 * y - eye, z);
        mirror.lookAt(x + f.x, 2 * y - eye - f.y, z + f.z);
        mirror.camera.fov = camera.camera.fov;
    };
}

function millPond(set, grass, leaf) {
    const mill = node('Windmill', set, -80, -0.5, 13.31);
    mill.setLocalEulerAngles(0, -139, 0);
    const tower = new Batch(), sails = new Batch();
    const column = (y, h, r, top, colour) => rod(tower, [0, y, 0], [0, y + h, 0], r, colour, top, 12);
    column(-0.2, 3.34, 3.38, 3.28, 0x896557);
    column(3.14, 0.59, 3.55, 2.64, 0x423431);
    for (let i = 0; i < 38; i++) {
        const r = 2.64 - i * 0.018;
        column(3.73 + i * 0.21, 0.21, r, r - 0.018, [0x553229, 0x59352a, 0x5d392f][i % 3]);
    }
    column(11.71, 1.15, 2.12, 0, 0x423633);
    for (const s of [-1, 1]) {
        tower.box(0, 1.27, 3.29 * s, 1.56, 2.64, 0.16, stone);
        tower.box(0, 1.2, 3.39 * s, 1.34, 2.4, 0.08, green);
        for (const y of [5.1, 8.5]) {
            const x = s * (2.68 - (y - 3.7) * 0.09);
            tower.box(x, y, 0, 0.18, 1.19, 0.93, stone);
            tower.box(x + s * 0.105, y, 0, 0.06, 1.02, 0.79, 0x252423);
        }
    }
    // The shaft rises out of the mill. Its fixed inclination is separate
    // from the spin so the upper sail leans back throughout the turn.
    const pitch = 21;
    const hub = [0, 11.39, 3.12];
    const rise = Math.tan(pitch * PI / 180);
    rod(tower, [0, hub[1] - hub[2] * rise, 0], hub, 0.36);
    for (let j = 0; j < 5; j++) tower.box(0, 0.13 + j * 0.48, 3.44, 1.33, 0.03, 0.06, 0x514134);
    tower.box(0, 0.24, 3.93, 2.01, 0.236, 1.14, 0x74624b);
    tower.box(0, 0.13, 4.25, 2.26, 0.15, 1.44, 0x6b5b4d);
    tower.add(mill);
    for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        const point = (r, w) => [r * cos(a) - w * sin(a), r * sin(a) + w * cos(a), 0];
        rod(sails, point(0, 0), point(8.88, 0), 0.095, 0x91674a, 0.065);
        rod(sails, point(1.4, 1.26), point(8.88, 1.26), 0.056, 0xdec8a5);
        // Leave sky visible between the shutters as the sail turns.
        for (let j = 0; j < 16; j++) {
            const r = 1.62 + j * 0.454;
            sails.box(...point(r, 0.63), i % 2 ? 1.24 : 0.34, i % 2 ? 0.34 : 1.24, 0.048,
                j % 3 ? 0xe7d3b1 : 0xf7e9d4);
        }
        for (const r of [1.4, 3.21, 5.03, 6.85, 8.86]) rod(sails, point(r, 0), point(r, 1.26), 0.044, 0xffefd7);
    }
    sails.blob(0, 0, 0, 0.41, 0.41, 0.35, iron, 0);
    const shaft = node('Windshaft', mill, ...hub);
    shaft.setLocalEulerAngles(-pitch, 0, 0);
    const rotor = sails.add(shaft);
    const bank = new Batch(), cover = new Batch();
    bank.box(-23, -1.08, 0, 126, 1.4, 220, 0xffffff);
    const track = new Batch();
    track.box(0, -0.29, 0, 4.52, 0.435, 220, 0x645443);
    track.add(set, undefined, false);
    for (let i = 0; i < 84; i++) {
        const z = random(-42, 42);
        bank.blob(random(-96, -86), -1.93, z, random(3, 10), random(1.12, 2.06), 5, 0xffffff);
        cover.blob(random(-96, -89), -0.63, z, 2.4, random(0.28, 1.3), 2.5, i % 2 ? 0x617331 : 0x42633b);
    }
    bank.add(set, grass, false);
    for (let i = 0; i < 245; i++) {
        const z = random(-51, 51);
        cover.blob(random(-92, -83), 0.09, z, 0.84, random(0.4, 1.15), 0.82,
            [0x6a6c38, 0x406132, 0x406346, 0x926038][i % 4], 0.32, 4, 7);
    }
    // Clumps at different distances give the pond a near bank, islets and a
    // broken reflection of the sky. Each stalk has a different lean.
    const reeds = new Batch(), pads = new Batch();
    for (let j = 0; j < 80; j++) {
        const x = random(-126, -98), z = random(-16, 16);
        const height = random(0.48, 1.8);
        pads.blob(x, -1.27, z, 0.74, 0.169, 0.7, 0x473825);
        for (let k = 0; k < 34; k++) {
            const dx = random(-0.8, 0.8), dz = random(-0.8, 0.8);
            const y = -1.1 + height * random(0.6, 1.26);
            const p = [x + dx, y, z + dz];
            const c = [0x9e5727, 0x977435, 0x725229, 0xad6d32, 0x596830][k % 5];
            rod(reeds, [x + dx * 0.4, -1.13, z + dz * 0.5], p, 0.036, c, 0.005, 3);
            if (k % 5 === 0) rod(reeds, p, [p[0], y + 0.27, p[2]], 0.054, 0x753f1d, 0.042, 5);
        }
    }
    for (let j = 0; j < 140; j++) {
        const x = random(-132, -105), z = random(-16, 16);
        for (let i = 0; i < 6; i++) {
            pads.blob(x + random(-0.9, 0.9), -1.112, z + random(-0.76, 0.76),
                0.24, 0.023, 0.21, i % 2 ? 0x536024 : 0x647433, 0.21, 3, 7);
        }
    }
    pads.add(set, leaf);
    const rushes = draw('Reeds', reeds.mesh(), leaf, set);
    const reflect = waterReflection(set, [...mill.findComponents('render'), cover.add(set, leaf).render, rushes.render],
        { x: -125, y: -1.13, width: 80, depth: 115, near: 8, far: 90, name: 'Pond', tint: [0.003, 0.005, 0.009, 0] });
    return (t) => {
        // The reference advances a quarter turn in 55 frames at 25 fps.
        rotor.setLocalEulerAngles(0, 0, 18 - (90 * 25 / 55) * t);
        reflect();
    };
}

function bicycle(b, x, y, z) {
    const point = (u, v) => [x + u * 1.12, y + v * 1.12, z + u * 0.12 - 0.115 * v];
    for (const cx of [-0.62, 0.62]) {
        for (let i = 0; i < 32; i++) {
            const p = (a) => point(cx + 0.392 * cos(a), 0.395 + 0.392 * sin(a));
            rod(b, p(tau * i / 32), p(tau * (i + 1) / 32), 0.025, iron, 0.025, 6);
            if (i % 2 === 0) rod(b, point(cx, 0.395), p(tau * i / 32), 0.004, 0x7d7a70, 0.004, 3);
        }
        const [u, v, w] = point(cx, 0.395);
        rod(b, [u, v, w - 0.06], [u, v, w + 0.06], 0.047, 0x817766);
    }
    const rear = point(0.62, 0.395), crank = point(0.07, 0.35), seat = point(0.23, 0.97);
    const fork = point(-0.47, 0.92);
    for (const [a, end] of [[rear, seat], [rear, crank], [crank, seat], [crank, fork],
        [seat, fork], [point(-0.62, 0.395), point(-0.42, 1.19)], [point(-0.42, 1.19), point(-0.6, 1.19)]]) {
        rod(b, a, end, 0.027);
    }
    b.box(...point(0.23, 1.01), 0.32, 0.084, 0.15, 0x4c3021);
    b.box(...point(-0.6, 1.19), 0.048, 0.05, 0.49, iron);
    for (const sign of [-1, 1]) {
        const [u, v, w] = point(-0.6, 1.19);
        rod(b, [u, v, w + 0.22 * sign], [u + 0.16, v + 0.03, w + 0.24 * sign], 0.032, 0x513227);
        const foot = point(0.07 + 0.11 * sign, 0.35 - 0.118 * sign);
        foot[2] += 0.095 * sign;
        rod(b, crank, foot, 0.019, 0x817766);
        b.box(...foot, 0.07, 0.032, 0.123, iron);
    }
}

// Coursed rubble with a recessed mortar bed. Chamfer each exposed edge
// separately so a low sun picks out worn corners and uneven stone faces.
function parapet(set) {
    const wall = new Batch();
    const colours = [0x977044, 0x896447, 0x8e694e, 0x745744, 0x95714e, 0x75634e, 0x917456];
    const block = (x, y, w, h, back, face, colour) => {
        const c = () => random(0.009, 0.036);
        const outline = [[c(), 0], [w - c(), 0], [w, c()], [w, h - c()],
            [w - c(), h], [c(), h], [0, h - c()], [0, c()]];
        const first = wall.p.length / 3;
        for (const [z, bevel] of [[back, 0], [face - 0.022, 0], [face, 0.016]]) {
            for (const [u, v] of outline) {
                const px = x + u + bevel * (1 - 2 * u / w);
                const py = y + v + bevel * (1 - 2 * v / h);
                const nx = Math.sign(u - w / 2), ny = Math.sign(v - h / 2);
                const k = wall.p.length / 3;
                wall.vertex(px, py, z, nx * (bevel ? 0.09 : 0.65), ny * (bevel ? 0.16 : 0.74),
                    bevel ? 0.98 : 0.2, colour, random(0.9, 1.06), px / 2, (py - z * 0.67) / 2);
                if (k >= first + 8) {
                    const next = k + ((k - first) % 8 === 7 ? -7 : 1);
                    wall.f.push(k - 8, next - 8, k, next - 8, next, k);
                }
            }
        }
        const start = first + 16;
        for (let i = 1; i < 7; i++) wall.f.push(start, start + i, start + i + 1);
    };
    const levels = [7.21, 7.38, 7.57, 7.73, 7.95, 8.11, 8.30];
    wall.box(-2.8, 7.75, 10.64, 39, 1.1, 0.48, 0xb5a089);
    for (let row = 0; row < levels.length; row++) {
        const cap = row === levels.length - 1;
        const h = cap ? 0.20 : levels[row + 1] - levels[row];
        for (let x = -22.3; x < 16.7;) {
            const w = cap ? random(0.69, 1.26) : random(0.23, 0.73);
            const c = cap ? 0xa39a8b : colours[Math.floor(random(0, colours.length))];
            block(x, levels[row], w - 0.013, h - random(0.008, 0.023), cap ? 10.32 : 10.84,
                (cap ? 10.96 : 10.92) + random(-0.012, 0.018), c);
            x += w;
        }
    }
    wall.box(-5.33, 7.864, 10.69, 0.715, 1.30, 0.588, 0xa6977f);
    for (let i = 0; i < 7; i++) {
        block(-5.71, 7.22 + i * 0.188, 0.76, 0.175, 10.39, 11.024, colours[(i * 3) % 7]);
    }
    block(-5.77, 8.53, 0.88, 0.194, 10.28, 11.07, 0x988d7e);
    const grain = texture(256, (g, n) => {
        const pixels = g.createImageData(n, n);
        for (let i = 0; i < n * n; i++) {
            const u = (i % n) * tau / n, v = Math.floor(i / n) * tau / n;
            const stain = 9 * sin(3 * u + 2 * cos(v * 5)) + 7 * cos(13 * v + 3 * sin(7 * u));
            pixels.data.fill(230 + stain + random(-31, 31), i * 4, i * 4 + 3);
            pixels.data[i * 4 + 3] = 255;
        }
        g.putImageData(pixels, 0, 0);
    });
    wall.add(set, paint({ diffuseMap: grain }));
}

function bridge(set, tree, bough) {
    const stonework = new Batch();
    stonework.box(-2.8, 6.69, 13.42, 39, 0.88, 6, 0x955e55);
    withSeed(3501, () => parapet(set));
    const flags = [0x938a7c, 0x898274, 0x999083, 0x918479];
    for (let i = -26; i <= 20; i++) {
        stonework.box(i * 0.82, 7.166, 11.283, 0.808, 0.106, 0.78, flags[(i + 28) % 4]);
    }
    for (const x of [-10.8, 5.5]) stonework.box(x, 2.8, 13.42, 2.8, 7.1, 5.97, 0x79644a);
    const boy = new Batch();
    // Round off the turned wooden limbs where they meet at an angle.
    const joint = ([x, y, z], r, colour) => {
        for (let i = 0; i < 6; i++) {
            const a = i * PI / 6, b = (i + 1) * PI / 6;
            rod(boy, [x, y + r * cos(a), z], [x, y + r * cos(b), z], r * sin(a), colour, r * sin(b), 12);
        }
    };
    for (const s of [-1, 1]) {
        const leg = 0.116 * s;
        rod(boy, [leg, 0.135, 0], [leg, 0.685, 0], 0.066, 0xdeb18e, 0.084, 12);
        rod(boy, [leg, 0.082, -0.136], [leg, 0.082, 0.032], 0.078, iron, 0.081, 12);
        joint([leg, 0.082, 0.032], 0.082, iron);
        joint([leg, 0.082, -0.136], 0.079, iron);
        rod(boy, [leg, 0.095, 0], [leg, 0.284, 0], 0.07, 0x353039, 0.079, 12);
        rod(boy, [leg, 0.557, 0], [leg, 0.923, -0.018], 0.105, 0x332c28, 0.128, 12);
        const shoulder = [0.162 * s, 1.332, -0.067], elbow = [0.276 * s, 1.265, -0.297];
        joint(shoulder, 0.103, 0x344055);
        joint(elbow, 0.083, 0x344055);
        rod(boy, shoulder, elbow, 0.101, 0x344055, 0.081);
        rod(boy, elbow, [0.238 * s, 1.354, -0.557], 0.079, 0x3f5069, 0.066);
        boy.blob(0.238 * s, 1.346, -0.586, 0.073, 0.064, 0.098, 0xe7b690, 0.04);
    }
    rod(boy, [0, 0.891, -0.008], [0, 1.354, -0.083], 0.239, 0x394659, 0.213, 14);
    rod(boy, [0, 1.303, -0.083], [0, 1.438, -0.114], 0.219, 0x394659, 0.107, 14);
    rod(boy, [0, 1.424, -0.11], [0, 1.47, -0.13], 0.125, ivory, 0.115);
    boy.blob(0, 1.578, -0.157, 0.162, 0.176, 0.168, 0xb65320, 0.04);
    boy.blob(0, 1.72, -0.168, 0.179, 0.091, 0.197, 0x323d53, 0.035);
    boy.add(set).setLocalPosition(-2.735, 7.221, 11.303);
    bicycle(stonework, -1.156, 7.244, 11.349);
    stonework.add(set);
    part('SignalBox', set, 7.65, -0.34, -15.21).setLocalScale(0.946, 0.818, 1.35);
    for (const s of [-1, 1]) {
        for (let j = 0; j < 8; j++) tree(s * random(14, 20) - 2, -21 - j * 10, random(0.86, 1.42));
    }
    tree(-14, 1.32, 1.32);
    tree(-14.9, 8.5, 1.42);
    tree(15, 7.4, 1.45);
    bough(set, -10.1, 10.45, 7.5, 1, 4.25);
    bough(set, 6.4, 9.71, 9.5, -1, 5.07);
    bough(set, -10.6, 7.85, 8.67, 1, 4.07);
    bough(set, 7.4, 11.64, 15.06, -1, 7.45);
}

function cutting(set, tree, grass, leaf) {
    // Let the line disappear into the trees beyond the tail of the train.
    for (let i = -4; i <= 4; i++) tree(6 * i, -109 + sin(i) * 2.5, 1.22);
    const bank = new Batch(), hedge = new Batch();
    for (let i = 0; i < 24; i++) {
        hedge.blob(i * 1.63 - 20, 0.31, -105, 2, 1.48, 2, 0x415733);
    }
    for (const sign of [-1, 1]) {
        const centre = sign < 0 ? -5.6 : 0;
        for (let i = 0; i < 28; i++) {
            const z = 5 - i * 4;
            const byCabin = sign > 0 && z > -25 && z < -5;
            const h = random(1.7, 3.8);
            bank.blob(centre + sign * (byCabin ? 19 : 14), -2.52, z, 10, h + 2.3, 10, 0xf3eed8);
            for (let j = 0; j < 7; j++) {
                const x = centre + sign * (byCabin ? random(10.6, 14) : random(3.96, 7.5));
                hedge.blob(x, 0.02, z + random(-2, 2), 1.29, random(0.56, 1.94), 1.53,
                    [0x38582b, 0x607338, 0x566939, 0x3e613c][j % 4], 0.32, 4, 8);
            }
        }
    }
    bank.add(set, grass, false);
    hedge.add(set, leaf);
    // Telegraph poles and ceramic insulators mark the approach to the box.
    const poles = new Batch();
    for (let i = 0; i < 5; i++) {
        const z = -13.1 - i * 18;
        rod(poles, [3.58, -0.4, z], [3.58, 5.11, z], 0.09, 0x533f30, 0.063);
        for (const h of [4.51, 4.93]) {
            poles.box(3.58, h, z, 1.08, 0.078, 0.084, 0x594334);
            for (const s of [-1, 1]) {
                const x = 3.58 + s * 0.42;
                rod(poles, [x, h, z], [x, h + 0.179, z], 0.058, ivory);
            }
        }
    }
    poles.add(set);
}

// A double-headed swan-neck lamp in the station yard.
function lamp(b, x, z) {
    rod(b, [x, -0.5, z], [x, 7.92, z], 0.102, iron, 0.056);
    rod(b, [x, -0.35, z], [x, 0.84, z], 0.184, iron, 0.125);
    for (const s of [-1, 1]) {
        const point = (a) => [x, 7.02 + 0.64 * sin(a), z + s * 0.745 * (1 - cos(a))];
        for (let i = 0; i < 12; i++) rod(b, point(i * PI / 12), point((i + 1) * PI / 12), 0.044);
        const end = z + s * 1.49;
        rod(b, [x, 6.99, end], [x, 7.19, end], 0.364, iron, 0.083, 18);
        b.blob(x, 6.975, end, 0.24, 0.153, 0.24, ivory, 0);
    }
}

function lorry(set) {
    const b = new Batch(), red = 0x9a3625;
    b.box(0, 0.61, 0, 2.24, 0.38, 4.93, iron);
    b.box(0, 1.15, 0.59, 2.44, 0.87, 3.78, red);
    b.box(0, 0.51, 2.5, 2.29, 0.13, 0.18, iron);
    b.box(0, 0.663, 2.513, 0.54, 0.165, 0.042, 0x221f1b);
    for (let i = 0; i < 3; i++) b.box(0, 0.84 + i * 0.296, 2.496, 2.45, 0.062, 0.047, 0x64241b);
    b.box(0, 1.06, -2.04, 2.13, 0.89, 1.38, red);
    b.box(0, 1.8, -1.96, 2.09, 0.683, 1.22, 0x293539);
    b.box(0, 2.18, -1.96, 2.23, 0.15, 1.39, red);
    for (const s of [-1, 1]) {
        b.box(0.94 * s, 0.65, 2.51, 0.19, 0.14, 0.09, 0xc54326);
        for (const z of [-1.22, 0.49, 2.39]) b.box(1.235 * s, 1.15, z, 0.062, 0.89, 0.08, 0x71291d);
        for (const y of [0.944, 1.216, 1.491]) b.box(1.223 * s, y, 0.58, 0.012, 0.026, 3.75, 0x71291d);
        for (const z of [-1.4, -2.52]) b.box(s * 1.033, 1.8, z, 0.11, 0.74, 0.102, red);
        for (const z of [-1.88, 1.64]) {
            b.blob(s * 1.085, 0.452, z, 0.26, 0.5, 0.5, iron, 0, 12, 16);
            b.blob(s * 1.295, 0.452, z, 0.061, 0.226, 0.226, 0x805046, 0);
        }
    }
    for (let i = 0; i < 240; i++) {
        const x = random(-1, 1), z = random(-1.67, 1.67);
        b.blob(x, 1.58 + (1 - x * x) * (1 - z * z / 2.8) * 0.56, 0.59 + z,
            0.191, 0.175, 0.224, [0x716757, 0x978c7d, 0xb5ab9b][i % 3], 0.26, 3, 5);
    }
    const truck = b.add(set);
    truck.setLocalPosition(18.35, -0.33, 10.5);
    truck.setLocalEulerAngles(0, -8, 0);
}

function nameBoard(set, x, y, z, width) {
    const tex = texture(512, (ctx) => {
        ctx.fillStyle = '#e6d3ac';
        ctx.fillRect(0, 0, 512, 96);
        ctx.fillStyle = '#344439';
        ctx.fillRect(5, 5, 502, 86);
        ctx.fillStyle = '#fff6db';
        ctx.font = 'bold 48px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('FFARQUHAR', 256, 65);
    }, 96);
    const board = new Batch();
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        board.vertex(x, y + (v - 0.5) * width * 96 / 512, z - (u - 0.5) * width, 1, 0, 0, 0xffffff, 1, u, 1 - v);
    }
    board.f.push(0, 1, 2, 0, 2, 3);
    board.add(set, paint({ diffuseMap: tex }));
}

function stationPlatform(set, walls, yard) {
    const end = 20.05, ramp = 5.65, level = 1.112;
    platformFence(set, { start: -end, end, back: -10.8, wall: [-8.2, 15.2], level, ramp });

    // Keep the same cross-section through the level platform and both ramps.
    function section(z, length, stones) {
        walls.box(-6.48, 0.28, z, 8.86, 1.48, length, 0xffffff);
        yard.box(-6.48, level - 0.057, z, 9.01, 0.114, length, 0xbaac96);
        const pitch = length / stones;
        for (let i = 0; i < stones; i++) {
            const centre = z - length / 2 + (i + 0.5) * pitch;
            yard.box(-2.218, level + 0.015, centre, 0.49, 0.054, pitch - 0.01, ivory);
        }
    }

    // Shear the slopes down to the fence foot. Project brick UVs from
    // the finished height so the mortar courses stay horizontal.
    const grade = (level + 0.4) / ramp;
    const scale = 1 / Math.hypot(1, grade);
    for (const sign of [-1, 1]) {
        const firstWall = walls.p.length, firstSlab = yard.p.length;
        section(sign * (end + ramp / 2), ramp, 4);
        for (const [batch, first] of [[walls, firstWall], [yard, firstSlab]]) {
            for (let i = first; i < batch.p.length; i += 3) {
                batch.p[i + 1] -= grade * (sign * batch.p[i + 2] - end);
                if (batch.n[i + 1]) {
                    batch.n[i + 1] *= scale;
                    batch.n[i + 2] = sign * grade * batch.n[i + 1];
                }
                if (batch === walls && batch.n[i]) batch.uv[i / 3 * 2] = batch.p[i + 1] / 4;
            }
        }
    }
    section(0, end * 2, 30);
}

function station(set, tree) {
    const walls = new Batch(), yard = new Batch();
    const brick = texture(512, (ctx, n) => {
        ctx.fillStyle = '#ae8870';
        ctx.fillRect(0, 0, n, n);
        for (let i = 0; i < 32; i++) {
            for (let j = -1; j < 16; j++) {
                ctx.fillStyle = ['#9e5138', '#b06349', '#ac5e41', '#af6245'][Math.floor(random(0, 4))];
                ctx.fillRect(i * 16, j * 32 + (i % 2) * 16, 14.8, 30.8);
            }
        }
    });
    stationPlatform(set, walls, yard);
    walls.box(-9.45, 3.452, 3.5, 6.39, 4.704, 23.4, 0xffffff);
    for (const s of [-1, 1]) {
        const roof = new Batch();
        roof.box(0, 0, 0, 4.02, 0.208, 24.44, 0x594e51);
        for (let i = 0; i < 18; i++) roof.box(-1.9 + i * 0.223, 0.112, 0, 0.04, 0.044, 24.4, 0x706463);
        const side = roof.add(set);
        side.setLocalPosition(-9.45 + s * 1.725, 6.53, 3.5);
        side.setLocalEulerAngles(0, 0, -s * 28);
        for (let i = 0; i < 14; i++)
            walls.box(-9.45, 5.858 + i * 0.116, 3.5 + s * 11.59, 6.35 - i * 0.435, 0.117, 0.187, 0xfffffe);
        walls.box(-9.45, 7.53, 3.5 + s * 7.21, 0.884, 2.3, 1.48, 0xffffff);
        yard.box(-9.45, 8.658, 3.5 + s * 7.21, 0.994, 0.163, 1.59, 0x784132);
        for (const k of [-1, 1]) rod(yard, [-9.45, 8.7, 3.5 + s * 7.21 + k * 0.42],
            [-9.45, 9.25, 3.5 + s * 7.21 + k * 0.42], 0.193, 0x8c4a2f);
    }
    walls.add(set, paint({ diffuseMap: brick }));
    for (const offset of [-9.52, -6.86, -4.13, 4.13, 6.86, 9.52]) {
        const z = offset + 3.5;
        yard.box(-6.209, 2.924, z, 0.16, 2.04, 1.48, 0x293a37);
        for (let j = -1; j < 2; j++) {
            yard.box(-6.105, 2.924, z + j * 0.75, 0.11, 2.159, 0.094, ivory);
            yard.box(-6.091, 2.924 + j * 1.02, z, 0.13, 0.103, 1.59, ivory);
        }
        yard.box(-6.057, 1.84, z, 0.31, 0.11, 1.75, stone);
        if (Math.abs(offset) > 8) part('Bench', set, -5.28, 1.12, z - Math.sign(offset), 90);
    }
    yard.box(-6.217, 2.51, 3.5, 0.192, 2.798, 3.29, green);
    for (let i = -1; i < 2; i++) yard.box(-6.061, 2.51, 3.5 + i * 1.65, 0.171, 2.88, 0.16, ivory);
    yard.box(-6.068, 3.93, 3.5, 0.212, 0.13, 3.45, ivory);
    nameBoard(set, -6.184, 4.798, 3.5, 5.82);
    nameBoard(set, -3.251, 3.43, 16.8, 3.6);
    for (const s of [-1, 1]) yard.box(-3.33, 2.43, 16.8 + s * 1.24, 0.13, 2.67, 0.13, green);
    part('Driver', set, -4.57, 1.12, 2.66, 94);
    figure('Lady', set, -4.6, 1.12, 4, 136);
    for (const [x, z] of [[15.74, 13.7], [9, -32], [-1.87, 26]]) lamp(yard, x, z);
    lorry(set);
    withSeed(3105, () => forecourt(set, yard, rod));
    yard.add(set);
    for (let j = 0; j < 21; j++) tree(random(-35, -22), j * 5 - 65, random(0.82, 1.35));
    tree(-13.1, 24.5, 1.56);
    tree(-11.45, 31.1, 1.25);
    tree(-12.9, 18.9, 1.27);
    for (let j = 0; j < 8; j++) tree(random(-18, -9), -29 - 6 * j, random(0.7, 1.1));
    const border = new Batch();
    for (let j = 0; j < 130; j++) {
        const z = random(-85, 14);
        border.blob(-13.7, 0.11, z, 2.23, random(0.7, 2.2), 1.91,
            j % 3 ? 0x44552d : 0x657944, 0.29, 4, 8);
    }
    border.add(set);
}

// The sets share one railway line, with each cut changing the surroundings.
export function titleSets({ ties, steel, polished, timber, grass, leaf, ballast }) {
    const stage = node('Opening railway', app.root, 0, 0, opening.track);
    const pond = node('Mill pond', stage), overpass = node('Overbridge', stage), platform = node('Ffarquhar', stage);
    const { trees, bough } = withSeed(6293, () => openingTrees(rod, leaf));
    const rotate = millPond(pond, grass, leaf);
    withSeed(5615, () => bridge(overpass, trees(overpass), bough));
    withSeed(1358, () => station(platform, trees(platform)));
    withSeed(2669, () => cutting(overpass, trees(overpass), grass, leaf));
    const landscape = new Batch();
    landscape.box(0, -0.825, 0, 210, 0.918, 296, 0xffffff);
    const hills = new Batch();
    for (let j = 0; j < 24; j++) {
        hills.blob(random(-74, 24), -8, random(-163, -134), 34, random(11, 19), 20, 0x668042);
    }
    const ground = node('Station meadow', stage);
    landscape.add(ground, grass, false);
    hills.add(ground, undefined, false);
    for (let j = -3; j < 2; j++) {
        for (const x of [0, -5.6]) {
            const tile = node('Opening track', x ? overpass : ground, x, 0, 32 * j);
            ballast(tile, tile, 0, 0);
            draw('Sleepers', ties, timber, tile, 0, 0, 0, false);
            draw('Rails', steel, polished, tile, 0, 0, 0, false);
        }
    }
    const fog = app.scene.fog;
    const { shadowDistance, cascadeDistribution } = sun.light;
    let trackOffset = 5.6;
    const density = fog.density;
    return (t) => {
        stage.enabled = t >= 0 && t < opening.end;
        // This camera looks all the way down the cutting. Keep the first
        // cascade tight on the parapet and the far edge beyond the trees.
        const valley = inValley(t);
        const onBridge = (t >= opening.bridge && t < opening.station) || valley;
        const offset = valley ? 0 : onBridge ? -5.6 : 5.6;
        if (trackOffset !== offset) {
            trackOffset = offset;
            sun.light.shadowDistance = onBridge ? 148 : shadowDistance;
            sun.light.cascadeDistribution = onBridge ? 0.96 : cascadeDistribution;
            grass.setParameter('secondTrackX', offset);
        }
        fog.density = valley ? 0.0038 : stage.enabled ? (onBridge ? 0.0074 : t < opening.bridge ? 0.0028 : 0.0039) : density;
        if (!stage.enabled) return;
        pond.enabled = t < opening.bridge;
        ground.enabled = !pond.enabled;
        overpass.enabled = onBridge;
        platform.enabled = t >= opening.station;
        if (pond.enabled) rotate(t);
    };
}
