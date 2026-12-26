import { app, part, mix, range, clamp, PI, sin, cos } from './engine.js';
import { instanceBoarding } from './instancing.js';
import { breezeTime } from './weather.js';

// The hats, faces and coats share a baked mesh. Turn the head above the
// collar in model space, keeping the AO, lighting and cast shadows attached.
const rigged = new Set();
function turnHead(material) {
    if (rigged.has(material)) return;
    rigged.add(material);
    material.movesVertices = true;
    material.shaderChunksVersion = '2.25';
    material.getShaderChunks().set('litUserDeclarationVS', 'uniform float headTurn;');
    material.getShaderChunks().set(
        'litUserMainEndVS',
        `
        if (vertex_position.y > 1.53) {
            float c = cos(headTurn), s = sin(headTurn);
            mat2 turn = mat2(c, -s, s, c);
            vec3 delta = vec3(0.0);
            delta.xz = turn * vertex_position.xz - vertex_position.xz;
            vec4 shift = dModelMatrix * vec4(delta, 0.0);
            vPositionW += shift.xyz;
            gl_Position += matrix_viewProjection * shift;
            #ifdef NORMALS
                vNormalW.xz = turn * vNormalW.xz;
            #endif
        }
    `
    );
    material.setParameter('headTurn', 0);
    material.update();
}

// Swing the coat about the hips. Counter-rotate both legs by the same
// amount, so the shoes stay planted when a passenger shifts their weight.
export function waitingPose({ body, limbs }, index) {
    const mesh = body.render.meshInstances[0];
    turnHead(mesh.material);
    const facing = Math.atan2(-body.forward.x, -body.forward.z);
    const yaw = (facing * 180) / PI;
    const home = body.getLocalPosition().clone();
    const height = 0.845 * body.getLocalScale().y;
    const phase = index * 2.39;
    return (t, amount = 1) => {
        const time = breezeTime(t);
        const beat = time * (0.83 + 0.18 * cos(phase)) + phase;
        const glance = range(sin(beat), 0.19, 0.88) - range(cos(beat * 0.61 + phase), 0.56, 0.96);
        mesh.setParameter('headTurn', amount * (0.46 * glance + 0.06 * sin(1.7 * beat)));
        const lean = amount * (1.96 * sin(beat * 0.74) + 0.91 * glance);
        const c = cos((lean * PI) / 180),
            s = sin((lean * PI) / 180);
        body.setLocalPosition(
            home.x + height * s * cos(facing),
            home.y + height * (1 - c),
            home.z - height * s * sin(facing)
        );
        body.setLocalEulerAngles(0, yaw, lean);
        for (const { arm, leg, sign } of limbs) {
            leg.setLocalEulerAngles(0, 0, -lean);
            leg.setLocalPosition(0.115 * sign * c, 0.845 - sign * 0.115 * s, 0);
            arm.setLocalEulerAngles(sign * 4 * amount * sin(beat + sign), 0, -lean);
        }
    };
}

// The two sides of each passenger share meshes. Hips and shoulders keep the
// pivots authored in Blender so a stride also works when playback is scrubbed.
export function figure(name, parent, x, y, z, yaw) {
    const body = part(name, parent, x, y, z, yaw);
    // The opening passenger shares her material with the boarding party.
    // Prepare the same shader before either scene is shown.
    if (name === 'Lady') turnHead(body.render.meshInstances[0].material);
    const limbs = [];
    if (['Lady', 'Man', 'Visitor', 'Clerk', 'Porter'].includes(name)) {
        for (const sign of [-1, 1]) {
            const leg = part(name + 'Leg', body);
            const arm = part(name + 'Arm', body);
            if (sign < 0) {
                for (const limb of [leg, arm]) {
                    const pivot = limb.getLocalPosition();
                    limb.setLocalScale(-1, 1, 1);
                    limb.setLocalPosition(-pivot.x, pivot.y, pivot.z);
                }
            }
            limbs.push({ leg, arm, sign });
        }
    }
    return { body, limbs };
}

// Use distance for the walking cycle so a planted shoe stays on the paving.
export function walk({ leg, sign }, beat, length, gait = 1) {
    const step = ((sign * Math.asin(sin(beat)) * length) / PI) * gait;
    const angle = Math.asin(step / 0.753);
    const lift = 0.091 * Math.max(0, -sign * cos(beat)) ** 2 * gait;
    const sole = 0.845 - 0.753 * cos(angle) - 0.056 * sin(angle) - Math.hypot(0.096 * cos(angle), 0.21 * sin(angle));
    leg.setLocalPosition(sign * 0.115, 0.845 + lift - sole, 0);
    const degrees = (angle * 180) / PI;
    leg.setLocalEulerAngles(degrees, 0, 0);
    return degrees;
}

export function arrivals(platform, contact) {
    const walkers = [
        ['Lady', 8.44, 19.1, 1.08, 0.51],
        ['Man', 9.41, 16.3, 1.27, 0.61]
    ].map(([name, x, z, speed, length]) => {
        const { body, limbs } = figure(name, platform, x, 1.091, z, 0);
        contact(body, 0, 0.78, 0.55, 0.005);
        return (t) => {
            body.enabled = t >= 54.64 && t < 58.04;
            if (!body.enabled) return;
            const distance = (t - 54.64) * speed;
            body.setLocalPosition(x, 1.091, z + distance);
            for (const limb of limbs) {
                const swing = walk(limb, distance * PI / length, length);
                limb.arm.setLocalEulerAngles(-0.74 * swing, 0, 0);
            }
        };
    });
    return (t) => {
        for (const step of walkers) step(t);
    };
}

const doorPitch = 2.764;
const bays = [-2, -1, 0, 1, 2].map((bay) => bay * doorPitch);
const offsets = [0.35, 0.12, 0.44, 0.06, 0.29, 0, 0.39, 0.19, 0.52, 0.14, 0.26, 0.08, 0.47, 0.22, 0.38];

export function boarding(coaches, contact, berth) {
    const groups = [];
    const waiting = [];
    const moving = [];
    for (const [i, coach] of coaches.entries()) {
        for (const [j, z] of bays.entries()) {
            const index = i * bays.length + j;
            // The broad saloon door is modelled one bay behind the
            // centre door in Blender. Both types pivot with their glass.
            const saloon = j % 2 === 1;
            const type = saloon ? 'CoachSaloonDoor' : 'CoachDoor';
            const door = part(type, coach, 0, 0, z + (saloon ? doorPitch : 0));
            part(type + 'Glass', door).setLocalPosition(0, 0, 0);
            // Both the waiting shot and the boarding shot frame neighbouring
            // doors of the middle coach. Keep each pair visually distinct.
            const lady = [0, 3, 5, 7, 9, 11, 12, 14].includes(index);
            const { body, limbs } = figure(lady ? 'Lady' : 'Man', app.root, 0, 0, 0, 90);
            moving.push(door);
            for (const { arm, leg } of limbs) moving.push(arm, leg);
            const size = (lady ? 0.922 : 0.983) + 0.029 * sin(index * 3.85);
            body.setLocalScale(size, size, size);
            const shadow = contact(body, 0.025, 0.78, 0.56, 0.005);
            const startX = -3.68 + 0.16 * sin(5.43 * index);
            const waitZ = 0.25 * cos(4.17 * index);
            const platformZ = berth.cz + i * 13.41 + z;
            const direction = index % 3 === 0 ? -1 : 1;
            const start = 190.31 + offsets[index];
            body.setLocalPosition(startX, 1.091, platformZ + waitZ);
            body.setLocalEulerAngles(0, 90 + waitZ * 48, 0);
            waiting.push(waitingPose({ body, limbs }, index));
            groups.push((t) => {
                const elapsed = t - start;
                // The leaf swings away from the waiting passenger, holds
                // until they clear the sill, then eases into the jamb.
                const open = range(elapsed, 0, 0.81) - range(elapsed, 2.84, 3.69);
                door.setLocalEulerAngles(0, -97 * open, 0);
                const walk = clamp((elapsed - 0.4) / 2.59);
                const travel = mix(walk, range(walk, 0, 1), 0.59);
                const x = mix(startX, -0.48, travel);
                const turn = range(x, -1.03, -0.52);
                const sit = range(elapsed, 2.95, 3.58);
                const gait = range(walk, 0, 0.13) * (1 - range(walk, 0.84, 1));
                const phase = travel * 7 * PI;
                const wave = sin(phase) * gait;
                const step = stepHeight(x);
                const bounce = 0.015 * gait * cos(phase) ** 2 - 0.018 * wave ** 2;
                const height = 1.091 + step + bounce - sit * (0.845 * size + 1.3 - 1.805);
                const inside = x > -1.05;
                const parent = inside ? coach : app.root;
                if (body.parent !== parent) body.reparent(parent);
                const across = waitZ * (1 - range(walk, 0, 0.48)) - direction * 0.26 * sit;
                body.setLocalPosition(x, height, (inside ? z : platformZ) + across);
                body.setLocalEulerAngles(
                    0,
                    90 - 90 * direction * turn + wave * 2.7 + waitZ * 48 * (1 - range(walk, 0, 0.25)),
                    0
                );
                shadow.enabled = x < -2.66;
                if (shadow.enabled) shadow.setLocalPosition(0, (0.005 - bounce) / size, 0.025);
                for (const { leg, arm, sign } of limbs) {
                    // Plant the support shoe and lift the other over the coping
                    // and metal step. Adjust for the rotation of the oval shoe.
                    const stride = sign * (0.58 * wave + (0.42 * Math.asin(wave) * 2) / PI) * (lady ? 15 : 18);
                    const angle = (stride * PI) / 180,
                        c = cos(angle),
                        s = sin(angle);
                    const toe = x + size * (0.056 * c - 0.753 * s);
                    const sole = 0.845 - 0.753 * c - 0.056 * s - Math.hypot(0.096 * c, 0.21 * s);
                    const lift = Math.max(0, -sign * cos(phase)) ** 2 * gait * 0.094;
                    const offset = (stepHeight(toe) - step + lift - bounce) / size - sole;
                    leg.setLocalPosition(0.115 * sign, 0.845 + offset * (1 - sit), 0);
                    leg.setLocalEulerAngles(stride - 27 * sit, 0, 0);
                    arm.setLocalEulerAngles(-0.84 * stride - 18 * sit, 0, 0);
                }
            });
        }
    }
    instanceBoarding(moving);
    // Reset the idle rig on crossing the cue in either direction, including
    // a seek straight from the concourse into a moving carriage.
    let last,
        onPlatform = false;
    return (t) => {
        // Hold the crowd for Gordon's "please", then fit the whole door
        // and walking action between the cut to the platform and the signal.
        const time = 190 + Math.max(0, Math.min(4.86, (t - 191.67) * 1.5));
        if (onPlatform && t >= 190) for (const pose of waiting) pose(t, 0);
        if (time !== last || (onPlatform && t >= 190)) for (const pose of groups) pose(time);
        onPlatform = t < 190;
        if (onPlatform) for (const pose of waiting) pose(t, 1 - range(t, 189.4, 190));
        last = time;
    };
}

function stepHeight(x) {
    return range(x, -2.55, -2.36) * 0.051 + range(x, -2.02, -1.8) * 0.16;
}
