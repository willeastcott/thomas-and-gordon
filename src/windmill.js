import { Batch, node, paint, texture, PI, cos, sin, random, rod } from './engine.js';

const tau = PI * 2;
const tar = 0x332b28, slate = 0x4a4240, stone = 0xc3aa8b, cream = 0xf2e5cf;

// Wrap one running bond around both tapered walls. The mortar and variation
// between fired bricks mip down together as the camera moves.
function brickwork() {
    const bricks = texture(512, (ctx, n) => {
        ctx.fillStyle = '#95786a';
        ctx.fillRect(0, 0, n, n);
        const w = n / 12, h = n / 28;
        for (let row = 0; row < 28; row++) {
            for (let i = 0; i < 12; i++) {
                const x = (i - 0.5 * (row % 2)) * w, y = row * h;
                const f = random(0.73, 1.18);
                ctx.fillStyle = `rgb(${149 * f} ${78 * f} ${57 * f})`;
                for (const u of x < 0 ? [x, x + n] : [x]) ctx.fillRect(u, y, w - 1.9, h - 1.8);
            }
        }
        for (let i = 0; i < 4200; i++) {
            ctx.fillStyle = i % 2 ? '#f5c29522' : '#2c1a1244';
            ctx.fillRect(random(0, n), random(0, n), random(1, 8), random(1, 4));
        }
    });
    return paint({ diffuseMap: bricks, gloss: 0.08 });
}

// The profile carries its own normals so the slate catches the light on
// the slope and the projecting eaves shade a darker band below.
function lathe(batch, profile, repeats = 1) {
    for (let j = 1; j < profile.length; j++) {
        const [y, r, colour, low = 1] = profile[j - 1];
        const [top, end, , high = 1] = profile[j];
        const slope = Math.atan2(r - end, top - y);
        const first = batch.p.length / 3;
        const count = 40;
        for (let i = 0; i <= count; i++) {
            const a = tau * i / count, x = sin(a), z = cos(a);
            for (const [h, radius, shade] of [[y, r, low], [top, end, high]]) {
                batch.vertex(x * radius, h, z * radius, x * cos(slope), sin(slope), z * cos(slope),
                    colour, shade, repeats * i / count, h / 4.12);
            }
            if (!i) continue;
            const k = first + 2 * i;
            batch.f.push(k - 2, k, k - 1, k - 1, k, k + 1);
        }
    }
}

function tower(mill) {
    const wall = new Batch(), trim = new Batch();
    lathe(wall, [[-0.18, 3.38, 0xfff4e3, 0.45], [0.71, 3.35, 0xfff4e3], [2.78, 3.29, 0xfff4e3], [3.15, 3.28, 0, 0.57]], 5);
    lathe(wall, [[3.71, 2.64, 0xccbab3, 0.69], [4.23, 2.596, 0xd7c9bd], [11.22, 1.996, 0xcbbdb7], [11.68, 1.956, 0, 0.57]], 3);
    wall.add(mill, brickwork());
    lathe(trim, [[0, 3.44, tar], [0.4, 3.44, 0x846957], [0.49, 3.36]]);
    lathe(trim, [[3, 3.26, tar], [3.07, 3.57, 0x82736a], [3.16, 3.57, slate],
        [3.61, 2.81, tar], [3.72, 2.8, 0x887568], [3.8, 2.63]]);
    // The rotating cap sits above a timber curb and a shallow drip edge.
    lathe(trim, [[11.43, 1.96, tar], [11.51, 2.07, 0x79675c], [11.66, 2.07, tar],
        [11.72, 2.22, 0x635b55], [11.81, 2.2, 0x383538], [12.13, 1.99, slate],
        [12.43, 1.6, slate], [12.66, 1.12, slate], [12.88, 0.39, tar], [13.05, 0.15, tar], [13.32, 0.04, tar], [13.34, 0]]);
    for (let i = 0; i < 24; i++) {
        const a = tau * i / 24;
        const at = (r, y) => [r * sin(a), y, r * cos(a)];
        rod(trim, at(3.55, 3.16), at(2.78, 3.64), 0.024, 0x67564c, 0.026, 4);
        rod(trim, at(2.19, 11.81), at(1.61, 12.43), 0.03, 0x514b45, 0.028, 4);
        rod(trim, at(1.61, 12.43), at(0.39, 12.88), 0.028, 0x514b45, 0.02, 4);
    }

    // Deep reveals, divided lights and projecting stone sills.
    for (const y of [5.24, 8.53, 10.74]) {
        const x = 2.64 - (y - 3.71) * 0.0857;
        const h = y > 10 ? 0.72 : 1.08;
        trim.box(x - 0.012, y, 0, 0.2, h + 0.21, 0.94, tar);
        trim.box(x + 0.094, y, 0, 0.04, h, 0.78, 0x233039);
        for (const s of [-1, 1]) {
            trim.box(x + 0.13, y, s * 0.403, 0.13, h, 0.085, stone);
            trim.box(x + 0.123, y + s * h * 0.51, 0, 0.21, 0.104, 0.98, stone);
        }
        trim.box(x + 0.148, y, 0, 0.046, h, 0.054, cream);
        trim.box(x + 0.151, y, 0, 0.046, 0.057, 0.77, cream);
        trim.box(x + 0.151, y - h * 0.5 - 0.114, 0, 0.36, 0.104, 1.08, 0x967964);
    }
    trim.box(0, 1.56, 3.31, 1.86, 2.52, 0.26, tar);
    trim.box(0, 2.86, 3.38, 2.02, 0.19, 0.37, stone);
    for (const side of [-1, 1]) trim.box(side * 0.857, 1.56, 3.36, 0.144, 2.5, 0.24, stone);
    for (let i = 0; i < 9; i++) trim.box((i - 4) * 0.172, 1.56, 3.46, 0.164, 2.33, 0.08, i % 3 ? 0x36554a : 0x314b41);
    for (const y of [0.71, 2.38]) trim.box(-0.49, y, 3.512, 0.74, 0.102, 0.049, tar);
    trim.box(0.58, 1.49, 3.56, 0.12, 0.21, 0.11, 0xae8755);
    for (let i = 0; i < 3; i++) trim.box(0, 0.43 - i * 0.134, 3.78 + i * 0.45, 2.1 + i * 0.14, 0.18, 0.45, 0x938271);
    // A cartwheel leans against the brick skirt beside the door.
    const wheel = a => [-1.77 + cos(a) * 0.72, 0.86 + sin(a) * 0.72, 3.22 - 0.18 * sin(a)];
    for (let i = 0; i < 20; i++) {
        rod(trim, wheel(tau * i / 20), wheel(tau * (i + 1) / 20), 0.062, tar, 0.062, 5);
        if (i % 2 === 0) rod(trim, [-1.77, 0.86, 3.22], wheel(tau * i / 20), 0.042, 0x805939, 0.035, 4);
    }
    rod(trim, [-1.77, 0.86, 3.1], [-1.77, 0.86, 3.48], 0.145, 0x594132);
    return trim;
}

function sweeps(parent) {
    const sails = new Batch();
    for (let i = 0; i < 4; i++) {
        const a = i * PI / 2;
        const point = (r, w, z = 0) => [r * cos(a) - w * sin(a), r * sin(a) + w * cos(a), z];
        // The shutters are set at a steeper angle at the root than the tip.
        // Leave real gaps between boards and make the support ribs continuous.
        const twist = r => 0.22 - r * 0.018;
        const at = (r, w) => point(r, w, (w - 0.6) * twist(r));
        rod(sails, point(0, 0, -0.076), point(8.93, 0, -0.076), 0.158, 0x805637, 0.081, 6);
        for (const w of [0.07, 0.72, 1.4]) {
            rod(sails, at(1.44, w), at(8.89, w), 0.056, 0xffedd2, 0.042, 5);
        }
        for (let j = 0; j < 16; j++) {
            const r = 1.46 + j * 0.463;
            const k = sails.p.length / 3;
            const colour = [0xfff1d8, 0xf6e6c6, 0xefe1c9][j % 3];
            for (const [u, w] of [[0, 0.085], [0.346, 0.085], [0.346, 1.38], [0, 1.38]]) {
                const n = -twist(r);
                sails.vertex(...at(r + u, w), -n * sin(a), n * cos(a), 1, colour, u ? 1 : 0.91);
            }
            sails.f.push(k, k + 1, k + 2, k, k + 2, k + 3);
            if (j % 4 === 0) rod(sails, at(r - 0.04, 0), at(r - 0.04, 1.42), 0.052, cream, 0.044, 5);
        }
        rod(sails, at(8.86, 0), at(8.86, 1.42), 0.067, cream, 0.054, 5);
        for (const d of [0.55, 1.22]) rod(sails, point(d, 0, -0.08), point(d + 0.117, 0, -0.08), 0.173, tar);
    }
    rod(sails, [0, 0, -0.34], [0, 0, 0.18], 0.44, tar, 0.42, 16);
    rod(sails, [0, 0, 0.18], [0, 0, 0.29], 0.42, 0x8c694d, 0.27, 16);
    rod(sails, [0, 0, 0.29], [0, 0, 0.34], 0.27, tar, 0, 16);
    return sails.add(parent);
}

export function windmill(set) {
    const mill = node('Windmill', set, -80, -0.5, 13.31);
    mill.setLocalEulerAngles(0, -139, 0);
    const trim = tower(mill);
    const pitch = 21;
    const hub = [0, 11.39, 3.12];
    const rise = Math.tan(pitch * PI / 180);
    rod(trim, [0, hub[1] - hub[2] * rise, 0], hub, 0.36);
    trim.box(0, 10.94, 1.95, 1.27, 1.05, 0.61, tar);
    trim.box(0, 11.49, 2.01, 1.39, 0.12, 0.73, slate);
    trim.add(mill);
    const shaft = node('Windshaft', mill, ...hub);
    shaft.setLocalEulerAngles(-pitch, 0, 0);
    const rotor = sweeps(shaft);
    return { mill, rotor };
}
