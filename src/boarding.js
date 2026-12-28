import { app, part, mix, range, clamp, PI, sin, cos } from './engine.js';
import { instanceBoarding } from './instancing.js';
import { figure, swingHem, waitingPose, walk } from './people.js';
import { distantExpress, inDepot, nextMorning } from './direction.js';
import { visibleInteriors } from './scene-detail.js';

export function arrivals(platform, contact) {
    const walkers = [
        ['rose', 8.44, 19.1, 1.08, 0.51],
        ['navy', 9.41, 16.3, 1.27, 0.61]
    ].map(([name, x, z, speed, length]) => {
        const person = figure(name, platform, x, 1.091, z);
        const { body, limbs } = person;
        contact(body, 0, 0.78, 0.55, 0.005);
        return (t) => {
            body.enabled = t >= 54.64 && t < 58.04;
            if (!body.enabled) return;
            const distance = (t - 54.64) * speed;
            body.setLocalPosition(x, 1.091, z + distance);
            for (const limb of limbs) {
                const swing = walk(limb, distance * PI / length, length);
                if (limb.sign > 0) swingHem(person, swing);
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
// Each block belongs to a coach. Stage pairs, individual travellers and a
// family independently of the door spacing. The porter passes behind them.
// Outfit, distance across platform, offset along it from door, yaw, scale,
// opening delay, hand luggage, direction of the companion in the close-up.
const party = [
    ['navy',   -3.49,  0.84,  17, 1.02, 0.35],
    ['ochre',  -4.25, -0.92, 153, 0.89, 0.12, true],
    ['teal',   -4.16,  1.04,  34, 0.98, 0.31],
    ['moss',   -3.39, -0.33, 187, 0.79, 0.06],
    ['tweed',  -3.51,  0.45,   5, 1.06, 0.17, true],

    ['violet', -3.75,  0.38, 151, 0.92, 0.02],
    ['navy',   -3.50,  0.24,  24, 1.01, 0.49, false, -1],
    ['rose',   -3.88, -0.47, 116, 0.95, 0.19, true, 1],
    ['grey',   -4.56,  1.21,  46, 1.04, 0.37],
    ['teal',   -3.54, -0.78, 168, 0.94, 0.14],

    ['tweed',  -3.38,  0.06,  86, 0.94, 0.56],
    ['ochre',  -4.37,  0.91,  12, 0.96, 0.08],
    ['violet', -4.71, -0.57, 134, 0.87, 0.28],
    ['moss',   -3.66,  1.17,  21, 1.03, 0.22, true],
    ['rose',   -4.48, -0.48, 120, 0.92, 0.38]
];

export function boarding(coaches, contact, berth) {
    const groups = [];
    const parties = coaches.map(() => []);
    const waiting = [];
    const doors = [];
    for (const [i, coach] of coaches.entries()) {
        for (const [j, z] of bays.entries()) {
            const index = i * bays.length + j;
            // The broad saloon door is modelled one bay behind the
            // centre door in Blender. Both types pivot with their glass.
            const saloon = j % 2 === 1;
            const type = saloon ? 'CoachSaloonDoor' : 'CoachDoor';
            const door = part(type, coach, 0, 0, z + (saloon ? doorPitch : 0));
            part(type + 'Glass', door).setLocalPosition(0, 0, 0);
            const [outfit, startX, waitZ, yaw, size, delay, bag, companion] = party[index];
            const platformZ = berth.cz + i * 13.41 + z;
            const person = figure(outfit, app.root, startX, 1.091, platformZ + waitZ, yaw, size, bag);
            const { body, limbs, skirt } = person;
            parties[i].push(body);
            doors.push(door);
            const shadow = contact(body, 0.025, 0.78, 0.56, 0.005);
            const direction = index % 3 === 0 ? -1 : 1;
            const start = 190.31 + delay;
            // Line up outside the swing of the door, then step straight in.
            const approach = Math.hypot(-3.12 - startX, waitZ);
            const bearing = 90 + Math.atan2(waitZ, -3.12 - startX) * 180 / PI;
            const distance = approach + 2.64;
            const strides = Math.round(distance / ((skirt ? 0.44 : 0.49) * size));
            const pose = waitingPose(person, index, companion);
            // A quieter platform on the previous day, before the express
            // passengers gather. Restore the whole party on a direct seek.
            const early = [0, 2, 4, 7, 10, 11, 13].includes(index);
            waiting.push((t, amount) => {
                body.enabled = !inDepot(t) && (early || t >= nextMorning);
                if (body.enabled) pose(t, amount);
            });
            groups.push((t) => {
                const elapsed = t - start;
                // The leaf swings away from the waiting passenger, holds
                // until they clear the sill, then eases into the jamb.
                const open = range(elapsed, 0, 0.81) - range(elapsed, 2.84, 3.69);
                door.setLocalEulerAngles(0, -97 * open, 0);
                const walk = clamp((elapsed - 0.4) / 2.59);
                const travel = mix(walk, range(walk, 0, 1), 0.59);
                const along = travel * distance;
                const x = mix(startX, -3.12, clamp(along / approach)) + Math.max(0, along - approach);
                const turn = range(x, -1.03, -0.52);
                const sit = range(elapsed, 2.95, 3.58);
                const gait = range(walk, 0, 0.13) * (1 - range(walk, 0.84, 1));
                const phase = travel * strides * PI;
                const wave = sin(phase) * gait;
                const swing = (0.58 * wave + (0.42 * Math.asin(wave) * 2) / PI) * (skirt ? 15 : 18);
                swingHem(person, swing);
                const step = stepHeight(x);
                const bounce = 0.015 * gait * cos(phase) ** 2 - 0.018 * wave ** 2;
                const height = 1.091 + step + bounce - sit * (0.845 * size + 1.3 - 1.805);
                const inside = x > -1.05;
                const parent = inside ? coach : app.root;
                if (body.parent !== parent) body.reparent(parent);
                const across = waitZ * (1 - range(along, 0, approach + 0.13)) - direction * 0.26 * sit;
                const heading = mix(yaw, bearing, range(elapsed, -0.23, 0.51));
                body.setLocalPosition(x, height, (inside ? z : platformZ) + across);
                body.setLocalEulerAngles(
                    0,
                    mix(heading, 90, range(along, approach * 0.48, approach + 0.13)) - 90 * direction * turn + wave * 2.7,
                    0
                );
                shadow.enabled = x < -2.66;
                if (shadow.enabled) shadow.setLocalPosition(0, (0.005 - bounce) / size, 0.025);
                for (const { leg, arm, sign, loaded } of limbs) {
                    // Plant the support shoe and lift the other over the coping
                    // and metal step. Adjust for the rotation of the oval shoe.
                    const stride = sign * swing;
                    const angle = (stride * PI) / 180,
                        c = cos(angle),
                        s = sin(angle);
                    const toe = x + size * (0.056 * c - 0.753 * s);
                    const sole = 0.845 - 0.753 * c - 0.056 * s - Math.hypot(0.096 * c, 0.21 * s);
                    const lift = Math.max(0, -sign * cos(phase)) ** 2 * gait * 0.094;
                    const offset = (stepHeight(toe) - step + lift - bounce) / size - sole;
                    leg.setLocalPosition(0.115 * sign, 0.845 + offset * (1 - sit), 0);
                    leg.setLocalEulerAngles(stride - 27 * sit, 0, 0);
                    arm.setLocalEulerAngles((loaded ? -0.22 : -0.84) * stride - 18 * sit, 0, 0);
                }
            });
        }
    }
    // Include the other platforms and the depot once all the sets exist.
    instanceBoarding(doors);
    // Reset the idle rig on crossing the cue in either direction, including
    // a seek straight from the concourse into a moving carriage.
    let last, interiors,
        doorsHidden = false,
        onPlatform = false;
    return (t) => {
        // Only the platform side has separate hinged doors and glazing.
        if (doorsHidden !== distantExpress) {
            doorsHidden = distantExpress;
            for (const door of doors) door.enabled = !doorsHidden;
        }
        // Hold the crowd for Gordon's "please", then fit the whole door
        // and walking action between the cut to the platform and the signal.
        const time = 190 + Math.max(0, Math.min(4.86, (t - 191.67) * 1.5));
        if (onPlatform && t >= 190) for (const pose of waiting) pose(t, 0);
        if (time !== last || (onPlatform && t >= 190)) for (const pose of groups) pose(time);
        // Disable the whole seated rig, including luggage, for every camera
        // and the sun. Restore it on a cut or a seek back through boarding.
        if (t >= 190 && (onPlatform || interiors !== visibleInteriors)) {
            interiors = visibleInteriors;
            for (const [i, party] of parties.entries()) {
                for (const body of party) body.enabled = i < interiors;
            }
        }
        onPlatform = t < 190;
        if (onPlatform) for (const pose of waiting) pose(t, 1 - range(t, 189.4, 190));
        last = time;
    };
}

function stepHeight(x) {
    return range(x, -2.55, -2.36) * 0.051 + range(x, -2.02, -1.8) * 0.16;
}
