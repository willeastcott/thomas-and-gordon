import * as pc from 'playcanvas';
import { lidAngle } from './water.js';
import { cylinderSteam, steamDepth } from './drains.js';
import { opening, reveal, runUp, nextMorning, onSiding, alongside } from './direction.js';
import { boarding } from './boarding.js';
import { breezeTime, gust } from './weather.js';
import { approach, bump, coupling, pickupZ, thomasStroke, tenderStroke } from './buffers.js';
import { chassis, curveTravel, drinkZ, pointsZ, clearTime, forwardTime } from './siding.js';
import { carrying, gear, links, rest, drivingRadius } from './motion.js';
import { app, camera, node, part, paint, texture, col, random, min, max, sin, cos, abs, PI, range } from './engine.js';

const bridgeSpeed = 17;
// These edits change the position of a train discontinuously. Velocity
// samples and the steam already in the air must belong to the same take.
const takes = [0, opening.bridge, opening.station, opening.end, 44.41, 64.25, reveal, nextMorning, 179, alongside];
const takeStart = (t) => takes.findLast((start) => start <= t) ?? -Infinity;
const sampleStep = (t, start) => t < start + 0.01 ? 0.01 : -0.01;
const vapour = texture(128, (g, s) => {
    for (let i = 0; i < 87; i++) {
        const a = random(0, PI * 2),
            d = random(0, 0.333) * s,
            r = random(0.087, 0.21) * s;
        const x = s / 2 + d * cos(a),
            y = s / 2 + d * sin(a);
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,.39)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
});
const shadowTex = texture(128, (g, s) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#000');
    grad.addColorStop(0.63, '#000b');
    grad.addColorStop(1, '#0000');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
});
const planeMaterial = (tex, colour, opacity) =>
    paint({
        diffuseVertexColor: false,
        useLighting: false,
        useSkybox: false,
        emissive: col(colour),
        diffuse: col('000000'),
        opacityMap: tex,
        opacityMapChannel: 'a',
        opacity,
        blendType: pc.BLEND_NORMAL,
        depthWrite: false,
        cull: pc.CULLFACE_NONE
    });
const occluder = planeMaterial(shadowTex, '0b0c1a', 0.91);
function plane(parent, m, x, y, z, w, d) {
    const e = node('Billow', parent, x, y, z);
    e.addComponent('render', { type: 'plane', castShadows: false, receiveShadows: false, material: m });
    e.setLocalScale(w, 1, d);
    return e;
}
export function contact(parent, z, w, d, height = -0.076) {
    return plane(parent, occluder, 0, height, z, w, d);
}
// A rotating billboard can extend far below its centre. Clip the chimney
// particles at the lip and let their cross-section grow above the opening.
// The cylinder drains use separate billows lower down on the engine.
const steamOpacity = `
    ${steamDepth}
    uniform vec4 chimneyMouth;
    uniform float softDistance;
    uniform float material_opacity;
    uniform float material_alphaDitherScale;
    void getOpacity() {
        dAlpha = material_opacity * texture2D({STD_OPACITY_TEXTURE_NAME}, {STD_OPACITY_TEXTURE_UV}).a;
        dAlpha *= steamFade(softDistance);
        if (chimneyMouth.w > 0.0) {
            vec3 delta = vPositionW - chimneyMouth.xyz;
            float rise = max(0.0, delta.y);
            float radius = chimneyMouth.w + rise*(0.28 + 0.6*rise);
            float mask = 1.0-smoothstep(radius*0.68, radius, length(delta.xz));
            float clear = smoothstep(-0.002, 0.024, delta.y);
            mask = mix(mask, 1.0, smoothstep(0.30,0.83,rise));
            dAlpha *= clear * mask;
        }
    }
`;
// Sample the suspension at either the display time or a puff's release time.
function ride(t, big, z, speed) {
    const travel = !big && t >= forwardTime ? z + curveTravel(z) : z;
    const angle = (travel / (big ? drivingRadius : 0.695)) % (2 * PI);
    const bounce = big && t > 93.4 && t < 94.2 ? 0.152 * sin((PI * (t - 93.4)) / 0.8) : 0;
    const lift = bounce + 0.009 * sin(angle * 2) * min(1, abs(speed)) + 0.004 * sin(t * 7);
    const roll = 0.123 * cos(angle) * min(1, abs(speed) / 5);
    return { angle, lift, roll };
}

// Reconstruct each release from the audio clock, including after a seek.
// For a shot that opens in motion, extend its initial velocity backwards
// to populate the trail without borrowing any positions from the last set.
function release(big, lip, side, born, start) {
    const t = max(born, start);
    const dt = sampleStep(t, start);
    const p = positions(t), q = positions(t + dt);
    const z = big ? p.gz : p.z;
    const speed = ((big ? q.gz : q.z) - z) / dt;
    const { lift, roll } = ride(t, big, z, speed);
    const dx = side ? side * (big ? 1.71 : 1.38) : -lip.y * sin(roll / degrees);
    const dz = side ? (big ? 4.24 : 2) : lip.z;
    const yaw = big ? 0 : p.yaw || 0;
    const turn = big ? 0 : ((q.yaw || 0) - yaw) / dt;
    const ox = dx * cos(yaw) + dz * sin(yaw);
    const oz = dz * cos(yaw) - dx * sin(yaw);
    const vx = (big ? 0 : (q.x - p.x) / dt) + turn * oz;
    const vz = speed - turn * ox;
    const x = (big ? p.gx : p.x) + ox + vx * (born - t);
    const y = side ? 0.83 : lip.y * cos(roll / degrees) + lift;
    const [windX, windZ] = gust(born, z);
    const whistle = !big && ((t > 91.65 && t < 95) || (t > 129 && t < 131));
    const strong = whistle || (t > 221.8 && t < 229) || (!big && t > 303 && t < 316);
    const asleep = expressions(t)[big ? 'G' : 'T'] === 'doze';
    const pressure = strong ? 1.4 : asleep ? 0.1 : abs(speed) > 0.4 ? 1.13 : 0.64;
    return {
        born, start, breeze: breezeTime(0), x, y, z: z + oz + vz * (born - t), vx, vz,
        windX: windX + side * cos(yaw), windZ: windZ - side * sin(yaw),
        strong, pressure, vent: strong || abs(speed) > 1.3
    };
}

function exhaust(tag, body) {
    const big = tag === 'G';
    const lip = new pc.Vec3(0, big ? 4.911 : 4.769, big ? 4.85 : 2.125);
    const centre = new pc.Vec3();
    const mouth = new Float32Array([0, 0, 0, big ? 0.251 : 0.195]);
    const freeSteam = new Float32Array(4);
    const puffs = Array.from({ length: big ? 42 : 66 }, (_, i) => {
        const mat = planeMaterial(vapour, 'fffaf0', 0.38);
        mat.shaderChunksVersion = '2.25';
        mat.getShaderChunks().set('opacityPS', steamOpacity);
        mat.setParameter('chimneyMouth', i < 34 ? mouth : freeSteam);
        mat.update();
        return { mat, e: plane(app.root, mat, 0, 0, 0, 1, 1), source: null };
    });
    return (t, active) => {
        if (!active) {
            for (const { e } of puffs) e.enabled = false;
            return;
        }
        body.getWorldTransform().transformPoint(lip, centre);
        mouth[0] = centre.x;
        mouth[1] = centre.y;
        mouth[2] = centre.z;
        const titles = t >= 0 && t < opening.end;
        const bridge = t >= opening.bridge && t < opening.station;
        const start = takeStart(t);
        const stop = titles && t > 28.7;
        const life = 2.2;
        puffs.forEach((puff, i) => {
            const { mat, e } = puff;
            if (i >= 42 && !stop) {
                e.enabled = false;
                return;
            }
            const jet = i >= 34;
            const trail = bridge && !jet;
            const offset = jet ? (i - 34) / (stop ? 32 : 8) : i / 34;
            const phase = t / life + offset;
            const id = Math.floor(phase);
            const born = (id - offset) * life;
            const last = puff.source;
            if (!last || last.born !== born || last.start !== start || last.breeze !== breezeTime(0)) {
                puff.source = release(big, lip, jet ? (i % 2 ? 1 : -1) : 0, born, start);
            }
            const { x, y, z, vx, vz, windX, windZ, strong, pressure, vent } = puff.source;
            e.enabled = !jet || stop || vent;
            if (!e.enabled) return;
            const a = phase - id;
            const h = a * life,
                seed = i * 31 + id * 57;
            const v = jet ? (stop ? 0.39 : 1.26) : trail ? 3.45 : strong ? 3.99 : 2.32;
            const size = jet
                ? 0.37 + (stop ? 4.62 : 1.95) * Math.sqrt(a) + 0.15 * sin(seed)
                : 2.16 * mouth[3] + Math.sqrt(a) * (trail ? 5.55 : 4.09) * range(h, 0, 0.54) + a * 0.25 * sin(seed);
            // Air drag quickly dissipates the initial horizontal momentum.
            // Nothing the locomotive does after release can move this puff.
            const carry = h - distance(h, 0.07, 0.39);
            const drift = jet ? h : h * range(h, 0.13, 0.61);
            e.setPosition(
                x + vx * carry + drift * windX + ((sin(h * 2 + seed) * drift) / life) * 0.79,
                y + h * v + sin(h * 3 + seed) * a * 0.52,
                z + vz * carry + drift * (windZ - (stop && jet ? 6.7 : 0)) + (drift / life) * 0.43 * cos(seed)
            );
            e.setLocalScale(stop && jet ? size * 1.7 : size, 1, size);
            e.setRotation(camera.getRotation());
            e.rotateLocal(90, 0, seed * 29 + h * 27);
            let opacity = titles ? 0.068 : jet ? 0.225 : 0.48;
            if (trail) {
                // Stop the plume at the leading edge of the bridge deck.
                const underBridge = range(e.getLocalPosition().z - opening.track, 7.6, 10.4);
                opacity = 0.61 * (1 - underBridge);
            }
            if (jet && stop) opacity = 0.81 * range(t, 28.7 + h, 29.1 + h) * (1 - range(t, 30, 31.7) * 0.72);
            mat.setParameter('softDistance', min(0.76, 0.23 * size));
            mat.opacity = opacity * pressure * (1 - a) ** 1.5 * (0.89 + 0.108 * sin(seed));
            mat.update();
        });
    };
}
const degrees = 180 / PI;
function wheelset(name, base) {
    const axle = part(name, base);
    part('Tyre' + name, axle).setLocalPosition(0, 0, 0);
    return axle;
}
function outsideMotion(base) {
    part('Gframe', base);
    part('GearGuides', base);
    const vent = cylinderSteam(base);
    const trucks = carrying.map(([, radius], i) => ({ axle: wheelset('Gcarry' + i, base), radius }));
    const sides = rest.map((pose, i) =>
        Object.entries(links(pose)).map(([key, [, rotation]]) => ({
            key,
            rotation,
            entity: part('Gear' + key + i, base)
        }))
    );
    return (t, angle, distance, speed) => {
        vent(t);
        for (const { axle, radius } of trucks) axle.setLocalEulerAngles((distance / radius) * degrees, 0, 0);
        // Back onto the coaches, then move the die block into forward gear.
        // Shorten the stroke at speed without changing the length of any rod.
        const reverse = range(t, 178, 179) - range(t, 186.2, 188.5);
        const cutoff = 0.297 - 0.495 * reverse - 0.15 * range(abs(speed), 6, 23);
        sides.forEach((side, i) => {
            const pose = links(gear(angle, i, cutoff));
            for (const { key, entity, rotation } of side) {
                const [[aft, up], tilt] = pose[key];
                entity.setLocalPosition(0, up, -aft);
                entity.setLocalEulerAngles((tilt - rotation) * degrees, 0, 0);
            }
        });
    };
}
function locomotive(tag) {
    const big = tag === 'G';
    const base = node(tag),
        body = node('Springs', base);
    part(big ? 'Gordon' : 'Thomas', body);
    part(tag + 'Whistle', body);
    if (big) part('GordonGlass', body);
    const buffers = part(big ? 'TenderBuffer' : 'TBuffer', body);
    const lid = big ? null : part('TLid', body);
    const wheels = Array.from({ length: big ? 3 : 6 }, (_, i) => wheelset(tag + 'w' + i, base));
    const rods = big ? [] : [0, 1].map((i) => part('Tr' + i, base));
    const motion = big ? outsideMotion(base) : null;
    const eyes = ['L', 'R'].map((id) => part(tag + 'eye' + id, body));
    const masks = { grin: part(tag + 'grin', body) };
    function addExpressions() {
        const moods = ['tired', 'sour', 'smug', 'doze', 'gasp'];
        if (!big) moods.push('exhausted', 'yawn');
        for (const mood of moods) masks[mood] = part(tag + mood, body);
    }
    contact(base, 0, 4.24, big ? 17 : 10.7);
    if (big) contact(base, -9.6, 4.38, 10.5);
    const chimney = exhaust(tag, body);
    function animate(t, x, z, speed, mood, look, lift, active, yaw = 0) {
        base.enabled = active;
        if (!active) return chimney(t, false);
        // The cap swings back about the hinge once Thomas is under the crane.
        lid?.setLocalEulerAngles(lidAngle(t), 0, 0);
        buffers.setLocalPosition(0, 0, big ? tenderStroke(t) * 0.5 : -thomasStroke(t) * 0.5);
        const { angle, lift: heave, roll } = ride(t, big, z, speed);
        base.setLocalPosition(x, 0, z);
        if (!big) base.setLocalEulerAngles(0, yaw * degrees, 0);
        body.setLocalPosition(0, heave, 0);
        body.setLocalEulerAngles(0, 0, roll);
        chimney(t, true);
        wheels.forEach((w) => w.setLocalEulerAngles(angle * degrees, 0, 0));
        motion?.(t, angle, z, speed);
        rods.forEach((rod, i) => {
            const a = -1.118 - (i * PI) / 2;
            const dy = 0.331 * (sin(a + angle) - sin(a)),
                dz = 0.331 * (cos(a) - cos(a + angle));
            rod.setLocalPosition(0, dy, dz);
        });
        for (const [key, e] of Object.entries(masks)) e.enabled = key === mood;
        eyes.forEach((e, i) => {
            e.enabled = mood !== 'doze';
            if (mood === 'yawn') {
                // The opening sits above the eye pivot. Hold both pupils at
                // the midpoint between the raised lower lid and upper arch.
                e.setLocalEulerAngles(-24.3, 0, 0);
                return;
            }
            const glance = (range(t % 7, 3.54, 3.78) - range(t % 7, 5.08, 5.33)) * 5.2;
            const aim = big ? 10.3 + lift + (mood === 'gasp' ? 6 : 0) : lift;
            e.setLocalEulerAngles(-aim + sin(t * 0.72) * 1.84, look + glance + (i ? -0.92 : 0.92), 0);
        });
    }
    return { animate, addExpressions };
}

export const OFFSET = 3.85 + 13.41 * 3 + 13.425;
// Buffer-to-buffer length of the four-wheel stock in tools/teak.py.
const teakLength = 11.1;
export const finish = 1229.5;
// Integral of a cubic smoothstep speed ramp. All rolling stock uses the
// same distance curve so buffer faces stay together even across seeks.
function distance(t, start, end) {
    const u = (t - start) / (end - start);
    return u <= 0 ? 0 : u >= 1 ? t - (start + end) * 0.5 : (end - start) * u ** 3 * (1 - u * 0.5);
}
function run(t) {
    return -8.5 + 11 * distance(t, 221, 249) + 13 * distance(t, 248, 266) - 24 * distance(t, 292.8, 304.2);
}
export function positions(t) {
    let x = 5.6,
        yaw = 0,
        z = 84,
        gx = 0,
        gz = 81,
        cx = 5.6,
        cz = -30;
    if (t < 0) {
        z = 82;
        gz = 80.6;
    } else if (t < opening.end) {
        // The three opening sets share track coordinates, away from Knapford.
        // Brake smoothly into the platform and stop with the two coaches alongside.
        z = opening.track;
        if (t < opening.bridge) z += -57 + 9.1 * t;
        else if (t < opening.station) z += -59 + bridgeSpeed * (t - opening.bridge);
        else z += 11.6 - 13.4 * distance(28.55 - t, 0, 5);
        return { x: 0, z, gx, gz, cx: 0, cz: z - 3.85 - teakLength / 2 };
    } else if (t < 44.41) {
        z = 54 + 9 * range(t, 31, 45);
    } else if (t < 64.25) {
        z = 5 + (t - 44) * 2.65;
        cz = z - 3.85 - 6.705;
    } else if (t < reveal) {
        z = 45 + 15.5 * range(t, 65, 73.96);
    } else if (t < nextMorning) {
        // The dead-end goods road is left of the through line. Line up
        // the two faces, allowing for Gordon's longer smokebox.
        gx = -5.6;
        gz = 80.5;
        x = 0;
        z = gz - 20 + 23 * range(t, 86.2, 93.71) + 32 * range(t, 101.53, 108);
    } else if (t < 179) {
        x = cx = 0;
        gx = 5.6;
        gz = 1;
        const push = 0.85 * (1 - (1 - min(1, max(0, (t - bump) / 1.78))) ** 3);
        // After the bump Thomas propels all three coaches out of the yard.
        // His cab passes the platform ramp on “fussed into the station”.
        const rest = pickupZ + push + (-8.5 - pickupZ - 0.85) * range(t, 145.67, 178);
        const compression = thomasStroke(t);
        z = rest - approach(t, 123.53, bump, 46, 2.7) + 0.55 * compression;
        cz = rest + 10.555 - 0.45 * compression;
    } else if (t < 314.5) {
        x = cx = 0;
        gx = 0;
        z = run(t);
        cz = z + 10.555;
        gz = z + OFFSET + approach(t, 181.36, coupling, 9, 1.55) - tenderStroke(t);
    } else {
        // Back on the straight until even the front buffers are clear.
        // Wait for the blades to move, then take the diverging road.
        x = gx = cx = 0;
        const clear = pointsZ - 5;
        z = finish + (clear - finish) * range(t, 314.62, clearTime);
        if (t >= forwardTime) {
            // At the cut Thomas is still rolling. Brake for one second
            // to bring his face level with Gordon's longer smokebox.
            const stop = finish + OFFSET + 3;
            z = t < alongside
                ? clear + 18 * distance(t, forwardTime, 317.47)
                : stop - 5 * distance(alongside + 1 - t, 0, 1) + (drinkZ - stop) * range(t, 332.18, 339.82);
            ({ x, yaw } = chassis(z));
        }
        gz = finish + OFFSET + 16 * (distance(t, 319.74, 335.12) - distance(t, 335.75, 338.5));
        cz = gz - OFFSET + 10.555;
    }
    return { x, z, yaw, gx, gz, cx, cz };
}
function expressions(t) {
    let T = 'grin',
        G = 'smug',
        tx = -3,
        gx = 11,
        ty = 0,
        gy = -3;
    if (t >= 64 && t < reveal) {
        T = 'smug';
        tx = -3 - 21 * range(t, 69.86, 73.46);
    }
    if (onSiding(t)) {
        T = t < 101.51 ? 'smug' : 'grin';
        G = t < 85.8 ? 'tired' : t < 93.42 ? 'doze' : t < 96.2 ? 'gasp' : t < 110.42 ? 'sour' : 'smug';
        // Gordon only looks towards Thomas when the whistle wakes him.
        gx = t < 93.42 ? 0 : 21;
        tx = -22;
        ty = 7;
    }
    if (t >= nextMorning && t < 179) {
        T = t < 123.89 ? 'doze' : t < 131.83 ? 'yawn' : t < 140.9 ? 'sour' : t < 145 ? 'gasp' : t < 169 ? 'tired' : 'sour';
        tx = t > 162 ? 19 : -3;
        ty = t < 135 ? 1 : 6;
        G = 'sour';
        gx = -19;
    }
    if (t >= 179 && t < 248) {
        G = t < 188 ? 'smug' : t < 218 ? 'grin' : 'sour';
        tx = 7 + 16 * (range(t, 209.08, 209.56) - range(t, 215.7, 216.15));
        gx = -11;
        T = t < 240 ? 'grin' : 'smug';
    }
    if (t >= 248) {
        T =
            t < 251
                ? 'smug'
                : t < 262
                  ? 'gasp'
                  : t < 284
                    ? 'sour'
                    : t < 289
                      ? 'gasp'
                      : t < 303.12
                        ? 'tired'
                        : t < 340
                          ? 'exhausted'
                          : t < 348.15
                            ? 'doze'
                            : 'grin';
        G = t < 262 ? 'smug' : 'grin';
        // Hold the panting casting from the stop to the water crane.
        // Follow Gordon, then let the gaze fall on “He had no breath.”
        ty = t < 303.12 ? 9 : -4;
        tx = -4;
        gx = -16 + 34 * range(t, alongside - 0.4, alongside);
        if (T === 'exhausted') {
            const follow = range(t, alongside - 0.4, alongside) - range(t, 328.57, 329.34);
            tx = -2 - 18 * follow;
            ty = -3 + 5 * follow - 3 * range(t, 330.99, 331.66);
        }
    }
    return { T, G, tx, gx, ty, gy };
}
function titleCoaches() {
    const train = node('Branch train');
    const axles = [];
    for (const [i, name] of ['Annie', 'Clarabel'].entries()) {
        const body = part('TeakCoach', train, 0, 0, -i * teakLength);
        part(name, body);
        // The narrow end lights flank the face at opposite ends of the pair.
        part('TeakCoachGlass', body, 0, 0, 0, i * 180);
        contact(body, 0, 4.13, 14.5);
        const front = part('TeakAxle', body);
        const rear = part('TeakAxle', body);
        const pivot = front.getLocalPosition();
        rear.setLocalPosition(0, pivot.y, -pivot.z);
        axles.push(front, rear);
    }
    // The exported axle centre is one rolling radius above the rail.
    const radius = axles[0].getLocalPosition().y;
    return (visible, x, z) => {
        train.enabled = visible;
        if (!visible) return;
        train.setLocalPosition(x, 0, z);
        const angle = (((z - opening.track) / radius) % (2 * PI)) * degrees;
        for (const axle of axles) axle.setLocalEulerAngles(angle, 0, 0);
    };
}

export function cast() {
    const thomas = locomotive('T');
    const titles = titleCoaches();
    let express;
    function addStory() {
        thomas.addExpressions();
        express = expressTrain();
    }
    function animate(t, p) {
        // Sample on the same side of the edit, even on the first frame.
        const dt = sampleStep(t, takeStart(t));
        const q = positions(t + dt);
        const intro = t >= 0 && t < opening.end;
        const { x, z, cx, cz } = p;
        titles(intro, cx, cz);
        const face = expressions(t);
        const speed = (key) => max(-30, min(30, (q[key] - p[key]) / dt));
        thomas.animate(t, x, z, speed('z'), face.T, face.tx, face.ty, !onSiding(t) || t >= runUp, p.yaw);
        express?.(t, p, face, speed('gz'));
    }
    return { animate, addStory };
}

function expressTrain() {
    const gordon = locomotive('G');
    gordon.addExpressions();
    const coachBuffers = [];
    const coaches = Array.from({ length: 3 }, () => {
        const c = part('Coach', app.root);
        coachBuffers.push({ front: part('CoachFrontBuffer', c), rear: part('CoachRearBuffer', c) });
        part('CoachGlass', c);
        contact(c, 0, 4.13, 18.64);
        return c;
    });
    const board = boarding(coaches, contact, positions(190));
    return (t, { gx, gz, cx, cz }, face, speed) => {
        gordon.animate(t, gx, gz, speed, face.G, face.gx, face.gy, t < 0 || onSiding(t) || t >= 162.82);
        coaches.forEach((e, i) => {
            if (i === 0) coachBuffers[i].rear.setLocalPosition(0, 0, thomasStroke(t) * 0.5);
            if (i === 2) coachBuffers[i].front.setLocalPosition(0, 0, -tenderStroke(t) * 0.5);
            e.enabled = (t >= 44.41 && t < 64.25) || t >= nextMorning;
            e.setLocalPosition(
                cx,
                0.007 * sin(t * 17 + i) * range(t, 140.9, 141.2) * (1 - range(t, 141.8, 143.6)),
                cz + i * 13.41 * (t < 64.25 ? -1 : 1)
            );
        });
        board(t);
    };
}
