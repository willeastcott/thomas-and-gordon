import { Batch, node, draw, part, matte, PI, cos, sin, range, clamp } from './engine.js';
import { figure } from './boarding.js';
import { breezeTime } from './weather.js';

function wheelset() {
    const axle = new Batch();
    axle.box(0, 0, 0, 0.91, 0.07, 0.07, 0x383638);
    for (const sign of [-1, 1]) {
        const x = sign * 0.42;
        // A turned rim around a solid wheel, with a brass axle cap.
        for (const [radius, half, color] of [
            [0.169, 0.034, 0x2d2926],
            [0.127, 0.041, 0x972d26],
            [0.048, 0.054, 0xd5a656]
        ]) {
            const start = axle.p.length / 3;
            for (let i = 0; i < 20; i++) {
                const y = cos((i * PI) / 10),
                    z = sin((i * PI) / 10);
                for (const s of [-1, 1]) {
                    axle.vertex(x + s * half, y * radius, z * radius, 0, y, z, color);
                    axle.vertex(x + s * half, y * radius, z * radius, s, 0, 0, color);
                }
                const a = start + i * 4,
                    b = start + ((i + 1) % 20) * 4;
                axle.f.push(a, b, a + 2, b, b + 2, a + 2);
                if (i > 0 && i < 19) axle.f.push(start + 1, b + 1, a + 1, start + 3, a + 3, b + 3);
            }
        }
    }
    return axle.mesh();
}

// The clear aisle runs behind the benches and cast-iron canopy pillars.
export function luggageBarrow(town, contact) {
    const cart = node('Luggage barrow', town);
    const { body, limbs } = figure('Porter', cart, 0, 0, 0, 0);
    const head = part('PorterHead', body);
    part('PorterSmile', head, 0, -1.539, 0).setLocalScale(1, 0.16, 1);
    contact(cart, 1.37, 1.28, 2.45, 0.006);
    contact(cart, 0, 0.69, 0.88, 0.005);
    const load = new Batch();
    const green = 0x285447;
    load.box(0, 0.366, 1.375, 0.92, 0.099, 1.71, green);
    load.box(0, 1.197, 0.468, 0.972, 0.061, 0.059, 0x815438);
    for (const s of [-1, 1]) {
        load.box(s * 0.422, 0.758, 0.496, 0.061, 0.907, 0.067, green);
        load.box(s * 0.298, 0.26, 1.374, 0.09, 0.164, 1.422, green);
        load.box(s * 0.421, 0.524, 2.197, 0.058, 0.29, 0.06, green);
    }
    load.box(0, 0.68, 2.19, 0.904, 0.062, 0.057, green);
    for (const [z, y, w, h, color] of [
        [0.983, 0.64, 0.791, 0.45, 0x8e4629],
        [1.777, 0.708, 0.81, 0.583, 0x384759],
        [0.935, 1.042, 0.691, 0.328, 0xbb792f]
    ]) {
        load.box(0, y, z, w, h, 0.675, color);
        for (const s of [-1, 1]) {
            load.box(0, y, z + s * 0.207, w + 0.016, h + 0.018, 0.049, 0x522d20);
            load.box(s * (0.005 + w / 2), y + h * 0.13, z, 0.028, 0.042, 0.136, 0xc49953);
        }
    }
    draw('Suitcases', load.mesh(), matte, cart, 0, 0, 0);
    const mesh = wheelset();
    const wheels = [0.777, 1.96].map((z) => draw('Barrow axle', mesh, matte, cart, 0, 0.169, z));
    return (t) => {
        // Vary the porter's arrival slightly, never his path across the set.
        const distance = clamp((t - 86.9 + 0.75 * sin(breezeTime(0))) / 56) * 69;
        cart.setLocalPosition(-6.923, 1.091, distance - 31);
        const gait = range(distance, 0, 0.46) * range(distance, 69, 68.54);
        const beat = (distance * PI) / 0.612;
        head.setLocalEulerAngles(2 + 1.4 * cos(beat * 2) * gait, 18 * range(sin(t * 0.91), 0.16, 0.86), 0);
        for (const axle of wheels) axle.setLocalEulerAngles(((distance / 0.169) * 180) / PI, 0, 0);
        for (const { arm, leg, sign } of limbs) {
            arm.setLocalEulerAngles(-56, 0, 0);
            const step = ((sign * Math.asin(sin(beat)) * 0.612) / PI) * gait;
            const angle = Math.asin(step / 0.753);
            const lift = 0.091 * Math.max(0, -sign * cos(beat)) ** 2 * gait;
            const sole =
                0.845 - 0.753 * cos(angle) - 0.056 * sin(angle) - Math.hypot(0.096 * cos(angle), 0.21 * sin(angle));
            leg.setLocalPosition(sign * 0.115, 0.845 + lift - sole, 0);
            leg.setLocalEulerAngles((angle * 180) / PI, 0, 0);
        }
    };
}
