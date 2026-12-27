import { CULLFACE_NONE } from 'playcanvas';
import { Batch, draw, node, paint, range, sin, cos, PI, max } from './engine.js';
import { breezeTime } from './weather.js';

// A pair of tapered panels meet at the wrist. The outer flight feathers
// trail the upstroke and straighten as the wing bears down.
function panel(sections) {
    const mesh = new Batch();
    for (const [x, y, front, rear, colour] of sections) {
        const i = mesh.p.length / 3;
        mesh.vertex(x, y, front, 0, 0.99, 0.11, colour);
        mesh.vertex(x, y + 0.015, front * 0.61 + rear * 0.39, 0, 1, 0, colour);
        mesh.vertex(x, y - 0.014, rear, 0, 0.99, -0.14, colour);
        if (i) for (const k of [i, i + 1]) mesh.f.push(k - 3, k, k + 1, k - 3, k + 1, k - 2);
    }
    return mesh.mesh();
}

export function gulls() {
    const feathers = paint({ cull: CULLFACE_NONE, twoSidedLighting: true, gloss: 0.13 });
    const white = 0xfffcf4,
        silver = 0xbfcbd0,
        ink = 0x303648;
    const upper = panel([
        [0, 0, 0.08, -0.13, silver],
        [0.19, 0.027, 0.126, -0.093, silver],
        [0.31, 0, 0.135, -0.055, silver]
    ]);
    const lower = panel([
        [0, 0, 0.135, -0.055, silver],
        [0.19, -0.018, 0.056, -0.097, silver],
        [0.27, -0.026, -0.018, -0.119, ink],
        [0.377, -0.043, -0.122, -0.139, ink]
    ]);
    const model = new Batch();
    model.blob(0, 0, 0, 0.095, 0.105, 0.241, white, 0);
    model.blob(0, 0.048, -0.058, 0.102, 0.079, 0.186, silver, 0);
    model.blob(0, 0.008, -0.232, 0.103, 0.024, 0.15, white, 0);
    model.blob(0, 0.097, 0.15, 0.075, 0.084, 0.095, white, 0);
    model.blob(0, 0.089, 0.251, 0.025, 0.022, 0.068, 0xe7a42c, 0);
    for (const s of [-1, 1]) model.blob(s * 0.067, 0.117, 0.178, 0.011, 0.012, 0.011, ink, 0, 4, 6);
    const body = model.mesh();
    const feet = new Batch();
    for (const s of [-1, 1]) {
        feet.box(s * 0.038, -0.037, 0, 0.015, 0.083, 0.016, 0xdb8729);
        feet.box(s * 0.038, -0.079, 0.013, 0.039, 0.014, 0.054, 0xe7a42c);
    }
    const legs = feet.mesh();
    const flock = node('Gulls');
    const birds = [666.07, 668.07, 670.07, 672.07].map((z, i) => {
        const bird = draw('Gull', body, feathers, flock, 0, 0, 0);
        const feet = draw('Feet', legs, feathers, bird, 0, -0.079, 0);
        const wings = [-1, 1].map((sign) => {
            const joint = node('Shoulder', bird, 0.063 * sign, 0.054, 0);
            joint.setLocalScale(sign, 1, 1);
            const arm = draw('Wing', upper, feathers, joint, 0, 0, 0);
            const tip = draw('Primaries', lower, feathers, arm, 0.31, 0, 0);
            return { joint, arm, tip };
        });
        const size = 0.9 + 0.08 * sin(i * 5);
        bird.setLocalScale(size, size, size);
        return (t) => {
            const delay = 0.055 * sin(breezeTime(0) + i * 7.7);
            const elapsed = t - 271.57 - 0.174 * i - delay;
            const age = max(0, elapsed);
            const lift = range(elapsed, -0.11, 0.14);
            const soar = range(age, 1.42, 2.45);
            const phase = age * (22.8 + 1.7 * cos(i)) + 0.42;
            const along = age * (3.3 + i * 0.21) + 0.87 * age * age;
            const away = age * (0.46 + 0.28 * i) + (0.93 + 0.67 * i) * age * age;
            const rise = (age * (4.42 + 0.44 * cos(i * 3))) / (1 + age * 0.18) - 0.044 * sin(phase * 2) * lift;
            bird.setLocalPosition(-2.96 - away, 1.1855 + 0.165 * size + rise, z + along);
            bird.setLocalEulerAngles(-24 * lift + 19 * soar, -8 - 41 * range(age, 0, 1.68), 17 * sin(age * 1.73));
            feet.setLocalEulerAngles(84 * lift, 0, 0);
            for (const { joint, arm, tip } of wings) {
                joint.setLocalEulerAngles(0, 81 * (1 - lift), 0);
                arm.setLocalEulerAngles(0, 0, -9 + lift * (23 + 43 * cos(phase) * (1 - soar)));
                tip.setLocalEulerAngles(0, 0, -12 + lift * (20 * sin(phase) - 13) * (1 - soar));
                tip.setLocalScale(0.22 + 0.78 * lift, 1, 1);
            }
        };
    });
    return (t) => {
        flock.enabled = t > 267 && t < 277;
        if (flock.enabled) for (const fly of birds) fly(t);
    };
}
