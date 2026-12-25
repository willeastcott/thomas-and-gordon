import * as pc from 'playcanvas';
import { app, Batch, camera, col, draw, node, paint, part, PI, cos, sin, random, texture } from './engine.js';
import { figure } from './boarding.js';
import { opening } from './direction.js';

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

// A small second view reflects only the bank and the turning mill. It never
// renders at the same time as the coach mirror and needs no shadow pass.
function millReflection(set, mill, vegetation) {
    const layer = new pc.Layer({ name: 'Mill reflection' });
    app.scene.layers.pushOpaque(layer);
    for (const component of [...mill.findComponents('render'), vegetation.render]) {
        component.layers = [...component.layers, layer.id];
    }
    const fill = node('Pond light', set);
    fill.addComponent('light', { type: 'directional', intensity: 1.65, layers: [layer.id] });
    fill.setEulerAngles(56, -47, 0);
    const mirror = node('Pond camera', set);
    const image = new pc.Texture(app.graphicsDevice, {
        name: 'Pond reflection', width: 512, height: 288, format: pc.PIXELFORMAT_SRGBA8,
        mipmaps: false, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE
    });
    mirror.addComponent('camera', {
        priority: -6, layers: [layer.id], clearColor: col('8091a6'), nearClip: 25, farClip: 90,
        renderTarget: new pc.RenderTarget({ colorBuffer: image, depth: true })
    });
    const water = new Batch();
    water.box(-125, -1.18, 0, 80, 0.1, 115, 0x11202b);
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
            float wave = sin(p.x*7.0 + 1.4*sin(p.y*1.6+t) + t*1.6) + 0.6*sin(dot(p,vec2(17.0,2.8))-t);
            float ripple = sin(p.x*3.1 + p.y*1.9 + wave*0.52 - t*0.7);
            uv += vec2(ripple*0.003, wave*0.009);
            vec3 reflected = texture2D(pond, uv).rgb;
            dEmission = reflected * (0.31 + 0.035*wave + 0.049*ripple) + vec3(0.009,0.017,0.014);
        }
    `);
    surface.setParameter('pond', image);
    surface.update();
    water.add(set, surface, false);
    return () => {
        const { x, y, z } = camera.getPosition();
        const f = camera.forward;
        mirror.setPosition(x, -2.26 - y, z);
        mirror.lookAt(x + f.x, -2.26 - y - f.y, z + f.z);
        mirror.camera.fov = camera.camera.fov;
    };
}

function millPond(set, grass, leaf) {
    const mill = node('Windmill', set, -80, -0.5, 13);
    // The foreshortened sails turn just in front of the wooden smock.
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
    rod(tower, [0, 11.08, 0], [0, 11.08, 3.06], 0.4);
    for (let j = 0; j < 5; j++) tower.box(0, 0.13 + j * 0.48, 3.44, 1.33, 0.03, 0.06, 0x514134);
    tower.box(0, 0.24, 3.93, 2.01, 0.236, 1.14, 0x74624b);
    tower.box(0, 0.13, 4.25, 2.26, 0.15, 1.44, 0x6b5b4d);
    tower.add(mill);
    for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        const point = (r, w) => [r * cos(a) - w * sin(a), r * sin(a) + w * cos(a), 0];
        rod(sails, point(0, 0), point(8.82, 0), 0.105, 0x91674a);
        rod(sails, point(1.46, 1.26), point(8.82, 1.26), 0.061, 0xb59875);
        for (let j = 0; j < 17; j++) {
            const r = 1.56 + j * 0.44;
            sails.box(...point(r, 0.63), i % 2 ? 1.18 : 0.44, i % 2 ? 0.44 : 1.18, 0.107,
                j % 3 ? 0xead8b9 : 0xf7e9d4);
        }
    }
    sails.blob(0, 0, 0, 0.41, 0.41, 0.35, iron, 0);
    const rotor = sails.add(mill);
    rotor.setLocalPosition(0, 11.08, 3.22);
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
    const reflect = millReflection(set, mill, cover.add(set, leaf));
    // Clumps at different distances give the pond a near bank, islets and a
    // broken reflection of the sky. Each stalk has a different lean.
    const reeds = new Batch();
    for (let j = 0; j < 80; j++) {
        const x = random(-126, -98), z = random(-16, 16);
        const height = random(0.48, 1.8);
        reeds.blob(x, -1.27, z, 0.74, 0.169, 0.7, 0x473825);
        for (let k = 0; k < 34; k++) {
            const dx = random(-0.8, 0.8), dz = random(-0.8, 0.8);
            const y = -1.1 + height * random(0.6, 1.26);
            const p = [x + dx, y, z + dz];
            const c = [0x9e5727, 0x977435, 0x725229, 0xad6d32, 0x596830][k % 5];
            rod(reeds, [x + dx * 0.4, -1.18, z + dz * 0.5], p, 0.036, c, 0.005, 3);
            if (k % 5 === 0) rod(reeds, p, [p[0], y + 0.27, p[2]], 0.054, 0x753f1d, 0.042, 5);
        }
    }
    for (let j = 0; j < 140; j++) {
        const x = random(-132, -105), z = random(-16, 16);
        for (let i = 0; i < 6; i++) {
            reeds.blob(x + random(-0.9, 0.9), -1.112, z + random(-0.76, 0.76),
                0.24, 0.023, 0.21, i % 2 ? 0x536024 : 0x647433, 0.21, 3, 7);
        }
    }
    reeds.add(set, leaf);
    return (t) => {
        // The reference advances a quarter turn in 55 frames at 25 fps.
        rotor.setLocalEulerAngles(0, 0, 11 - (90 * 25 / 55) * t);
        reflect();
    };
}

function bicycle(b, x, y, z) {
    const point = (u, v) => [x + u, y + v, z];
    for (const cx of [-0.62, 0.62]) {
        for (let i = 0; i < 32; i++) {
            const p = (a) => point(cx + 0.392 * cos(a), 0.395 + 0.392 * sin(a));
            rod(b, p(tau * i / 32), p(tau * (i + 1) / 32), 0.028, iron, 0.028, 5);
            if (i % 2 === 0) rod(b, point(cx, 0.395), p(tau * i / 32), 0.004, 0x7d7a70, 0.004, 3);
        }
    }
    const rear = point(0.62, 0.395), crank = point(0.07, 0.35), seat = point(0.23, 0.97);
    const fork = point(-0.47, 0.92);
    for (const [a, end] of [[rear, seat], [rear, crank], [crank, seat], [crank, fork],
        [seat, fork], [point(-0.62, 0.395), point(-0.42, 1.19)], [point(-0.42, 1.19), point(-0.6, 1.19)]]) {
        rod(b, a, end, 0.027);
    }
    b.box(...point(0.23, 1.01), 0.32, 0.084, 0.15, 0x4c3021);
    b.box(...point(-0.6, 1.19), 0.048, 0.05, 0.49, iron);
}

// Finer leaves and branches overhang the camera on the bridge.
function bough(parent, x, y, z, direction, length) {
    const foliage = new Batch();
    const tip = [x + direction * length, y + 1.4, z - 1.2];
    rod(foliage, [x, y, z], tip, 0.15, 0x47372b, 0.02);
    for (let i = 0; i < 38; i++) {
        const t = i / 38;
        const start = [x + direction * t * length, y + t * 1.4, z - t * 1.2];
        const [u, v, w] = [start[0] + direction * random(0.5, 1.8),
            start[1] + random(-0.96, 0.89), start[2] + random(-1, 1)];
        rod(foliage, start, [u, v, w], 0.036, 0x503b28, 0.012, 5);
        for (let j = 0; j < 44; j++) {
            const hue = [0x234121, 0x456331, 0x556532, 0x3e5820][j % 4];
            foliage.blob(u + random(-0.47, 0.47), v + random(-0.32, 0.32), w + random(-0.58, 0.58),
                random(0.1, 0.21), random(0.031, 0.08), 0.17, hue, 0.22, 3, 5);
        }
    }
    foliage.add(parent);
}

function bridge(set, tree) {
    const stonework = new Batch();
    stonework.box(-2.8, 6.69, 13.42, 39, 0.88, 6, 0x80584b);
    stonework.box(-2.8, 7.61, 10.64, 39, 1.09, 0.48, 0x796a55);
    for (let i = -22; i < 22; i++) {
        for (let j = 0; j < 6; j++) {
            stonework.box(i * 0.82 + j % 2 * 0.41, 7.213 + j * 0.17, 10.892, 0.8, 0.155, 0.048,
                [0xac9072, 0x917455, 0x9e7954][(i + 30 + j * 2) % 3]);
        }
        stonework.box(i * 0.82, 8.21, 10.64, 0.813, 0.17, 0.64, stone);
    }
    for (const x of [-10.8, 5.5]) stonework.box(x, 2.8, 13.42, 2.8, 7.1, 5.97, 0x79644a);
    const boy = new Batch();
    for (const s of [-1, 1]) {
        boy.box(0.096 * s, 0.295, 0, 0.118, 0.55, 0.134, 0xd7ac89);
        boy.box(0.096 * s, 0.065, -0.035, 0.141, 0.13, 0.24, iron);
        boy.box(0.096 * s, 0.175, 0, 0.122, 0.113, 0.14, 0x354155);
        boy.box(0.096 * s, 0.592, 0, 0.168, 0.306, 0.22, 0x3d3530);
        rod(boy, [0.163 * s, 1.06, 0], [0.25 * s, 1.14, -0.47], 0.073, 0x36485b);
        boy.blob(0.25 * s, 1.155, -0.51, 0.073, 0.071, 0.089, 0xd7a482);
    }
    boy.box(0, 0.919, 0, 0.365, 0.47, 0.234, 0x405169);
    boy.blob(0, 1.31, -0.08, 0.158, 0.185, 0.167, 0xbf6d36, 0.04);
    boy.blob(0, 1.444, -0.08, 0.177, 0.085, 0.204, 0x334052, 0.04);
    boy.add(set).setLocalPosition(-2.66, 7.134, 11.223);
    bicycle(stonework, -0.89, 7.14, 11.15);
    stonework.add(set);
    part('SignalBox', set, 7.35, -0.38, -9.3).setLocalScale(1.05, 0.89, 1.46);
    for (const s of [-1, 1]) {
        for (let j = 0; j < 8; j++) tree(s * random(14, 20) - 2, -21 - j * 10, random(0.86, 1.42));
    }
    tree(-14, 1.32, 1.32);
    tree(-14.9, 8.5, 1.42);
    tree(15, 7.4, 1.45);
    bough(set, -10.1, 10.45, 7.5, 1, 4.25);
    bough(set, 6.4, 11.62, 10.3, -1, 4.2);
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
    for (let i = 0; i < 3; i++) b.box(0, 0.84 + i * 0.296, 2.496, 2.45, 0.062, 0.047, 0x64241b);
    b.box(0, 1.06, -2.04, 2.13, 0.89, 1.38, red);
    b.box(0, 1.8, -1.96, 2.09, 0.683, 1.22, 0x293539);
    b.box(0, 2.18, -1.96, 2.23, 0.15, 1.39, red);
    for (const s of [-1, 1]) {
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
    truck.setLocalPosition(14.15, -0.33, -2.28);
    truck.setLocalEulerAngles(0, -26, 0);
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
    walls.box(-6.48, 0.28, 0, 8.86, 1.48, 39.9, 0xffffff);
    yard.box(-6.48, 1.055, 0, 9.01, 0.114, 40.1, 0xbaac96);
    for (const s of [-1, 1]) {
        const ramp = new Batch();
        ramp.box(0, -0.697, 0, 8.94, 1.39, 5.85, 0x988976);
        const slope = ramp.add(set);
        slope.setLocalPosition(-6.48, 0.354, s * 22.88);
        slope.setLocalEulerAngles(15 * s, 0, 0);
        for (let i = 0; i < 15; i++) yard.box(-2.218, 1.127, s * (0.66 + 1.33 * i), 0.49, 0.054, 1.32, ivory);
    }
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
    for (const [x, z] of [[10.3, -1.2], [9, -32], [-1.87, 26]]) lamp(yard, x, z);
    lorry(set);
    for (let j = 0; j < 460; j++) {
        const x = random(5.3, 19.8), z = random(-9, 10);
        yard.blob(x, -0.337, z, 0.074, 0.049, 0.106, j % 2 ? 0x816655 : 0xbda288, 0.18, 3, 5);
    }
    yard.add(set);
    const apron = new Batch();
    apron.box(9.93, -0.62, -6, 15.51, 0.567, 76, 0xbda68e);
    const gravel = texture(256, (g, n) => {
        const map = g.createImageData(n, n);
        for (let i = 0; i < map.data.length; i += 4) {
            map.data.fill(random(172, 255), i, i + 3);
            map.data[i + 3] = 255;
        }
        g.putImageData(map, 0, 0);
    });
    apron.add(set, paint({ diffuseMap: gravel }), false);
    for (let j = 0; j < 21; j++) tree(random(-35, -22), j * 5 - 65, random(0.82, 1.35));
    tree(-10.2, 24.5, 1.63);
    tree(-10.2, 30.1, 1.25);
    for (let j = 0; j < 8; j++) tree(random(-18, -9), -29 - 6 * j, random(0.7, 1.1));
    const border = new Batch();
    for (let j = 0; j < 130; j++) {
        const z = random(-85, 40);
        border.blob(-13.7, 0.11, z, 2.23, random(0.7, 2.2), 1.91,
            j % 3 ? 0x44552d : 0x657944, 0.29, 4, 8);
    }
    border.add(set);
}

// The sets share one railway line, with each cut changing the surroundings.
export function titleSets({ ties, steel, polished, timber, grass, leaf, treeTypes, ballast }) {
    const stage = node('Opening railway', app.root, 0, 0, opening.track);
    const pond = node('Mill pond', stage), overpass = node('Overbridge', stage), platform = node('Ffarquhar', stage);
    const trees = (parent) => (x, z, scale) => {
        const mesh = treeTypes[Math.floor(random(0, treeTypes.length))];
        draw('Elm', mesh, leaf, parent, x, -0.34, z).setLocalScale(scale, scale * random(0.9, 1.3), scale);
    };
    const rotate = millPond(pond, grass, leaf);
    bridge(overpass, trees(overpass));
    station(platform, trees(platform));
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
    const density = fog.density;
    return (t) => {
        stage.enabled = t >= 0 && t < opening.end;
        fog.density = stage.enabled ? (t < opening.bridge ? 0.0028 : 0.0039) : density;
        if (!stage.enabled) return;
        pond.enabled = t < opening.bridge;
        ground.enabled = !pond.enabled;
        overpass.enabled = t >= opening.bridge && t < opening.station;
        platform.enabled = t >= opening.station;
        if (pond.enabled) rotate(t);
    };
}
