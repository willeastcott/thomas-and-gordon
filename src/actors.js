import * as pc from 'playcanvas';
import { lidAngle } from './water.js';
import { cylinderSteam, steamDepth } from './drains.js';
import { opening, reveal, runUp, nextMorning, onSiding, crossing, chase, chaseEnd, inValley, alongside } from './direction.js';
import { boarding } from './boarding.js';
import { exchangeOut, performanceFor } from './reply.js';
import { breezeTime, gust } from './weather.js';
import { approach, bump, coachStop, coupling, pickupZ, sleepZ, thomasStroke, tenderStroke } from './buffers.js';
import { chassis, curveTravel, drinkZ, pointsZ, clearTime, forwardTime } from './siding.js';
import { arc, centre, radius, valleyZ } from './curve.js';
import { carrying, gear, links, rest, drivingRadius, thomas as tankDrive } from './motion.js';
import { app, camera, node, part, draw, paint, texture, col, random, min, max, sin, cos, abs, PI, range } from './engine.js';

const bridgeSpeed = 17;
const wakeUp = 123.89;
// These edits change the position of a train discontinuously. Velocity
// samples and the steam already in the air must belong to the same take.
const takes = [0, opening.bridge, opening.station, opening.end, 44.41, 64.25, reveal, nextMorning, exchangeOut, crossing, chaseEnd, alongside];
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
    const angle = (travel / (big ? drivingRadius : tankDrive.radius)) % (2 * PI);
    const bounce = big && t > 93.4 && t < 94.2 ? 0.152 * sin((PI * (t - 93.4)) / 0.8) : 0;
    const lift = bounce + 0.009 * sin(angle * 2) * min(1, abs(speed)) + 0.004 * sin(t * 7);
    const roll = 0.123 * cos(angle) * min(1, abs(speed) / 5);
    return { angle, lift, roll };
}

// Reconstruct each release from the audio clock, including after a seek.
// For a shot that opens in motion, extend its initial velocity backwards
// to populate the trail without borrowing any positions from the last set.
function release(big, lip, side, born, start) {
    // At the cut to the valley the express is already at full speed.
    // Place even the oldest puffs along the arc behind each chimney.
    const valley = inValley(start);
    const t = valley ? born : max(born, start);
    const dt = sampleStep(t, start);
    const p = positions(t), q = positions(t + dt);
    const z = big ? p.gz : p.z;
    const speed = ((big ? q.gz : q.z) - z) / dt;
    const { lift, roll } = ride(t, big, z, speed);
    const dx = side ? side * (big ? 1.71 : 1.38) : -lip.y * sin(roll / degrees);
    const dz = side ? (big ? 4.24 : 2) : lip.z;
    const curve = valley && arc(z - centre, big ? 0.008 : 0.004);
    const yaw = valley ? curve.yaw : big ? 0 : p.yaw || 0;
    const turn = valley ? speed / radius : big ? 0 : ((q.yaw || 0) - yaw) / dt;
    const ox = dx * cos(yaw) + dz * sin(yaw);
    const oz = dz * cos(yaw) - dx * sin(yaw);
    const vx = (valley ? speed * sin(yaw) : big ? 0 : (q.x - p.x) / dt) + turn * oz;
    const vz = (valley ? speed * cos(yaw) : speed) - turn * ox;
    const x = (valley ? curve.x : big ? p.gx : p.x) + ox + vx * (born - t);
    const y = side ? 0.83 : lip.y * cos(roll / degrees) + lift;
    const [windX, windZ] = gust(born, z);
    const whistle = !big && ((t > 91.65 && t < 95) || (t > 129 && t < 131));
    const strong = whistle || (t > 221.8 && t < 229) || (!big && t > 303 && t < 316);
    const asleep = expressions(t)[big ? 'G' : 'T'] === 'doze';
    const pressure = strong ? 1.4 : asleep ? 0.1 : abs(speed) > 0.4 ? 1.13 : 0.64;
    return {
        born, start, breeze: breezeTime(0), x, y, z: (valley ? curve.z + valleyZ : z) + oz + vz * (born - t), vx, vz,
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
        const crossingView = t >= crossing && t < chase;
        const start = takeStart(t);
        const morning = !big && start === nextMorning;
        const stop = titles && t > 28.7;
        const life = 2.2;
        puffs.forEach((puff, i) => {
            const { mat, e } = puff;
            if (i >= 42 && !stop) {
                e.enabled = false;
                return;
            }
            const jet = i >= 34;
            const trail = (bridge || crossingView) && !jet;
            const offset = jet ? (i - 34) / (stop ? 32 : 8) : i / 34;
            const phase = t / life + offset;
            const id = Math.floor(phase);
            const born = (id - offset) * life;
            // Start with an empty chimney when Thomas wakes. Gate each
            // release so a seek cannot fill the shed with older puffs.
            if (morning && born < wakeUp) {
                e.enabled = false;
                return;
            }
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
            const v = jet ? (stop ? 0.39 : 1.26) : crossingView ? 4.1 : trail ? 3.45 : strong ? 3.99 : 2.32;
            const size = jet
                ? 0.37 + (stop ? 4.62 : 1.95) * Math.sqrt(a) + 0.15 * sin(seed)
                : 2.16 * mouth[3] + Math.sqrt(a) * (crossingView ? 7.3 : trail ? 5.55 : 4.09) *
                  range(h, 0, crossingView ? 0.28 : 0.54) + a * 0.25 * sin(seed);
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
            if (morning) opacity *= range(born, wakeUp, wakeUp + 0.5);
            if (crossingView && !jet) opacity = big ? 1 : 0.82;
            if (trail && bridge) {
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
// The original body and frame each include the tender. Reuse their vertex
// buffers, paint and AO, splitting only the triangle lists on the curve.
// On the straight we keep the original two draws.
function separateTender(source, pivot) {
    const { mesh, material } = source.render.meshInstances[0];
    const p = [], indices = [], front = [], rear = [];
    mesh.getPositions(p);
    mesh.getIndices(indices);
    for (let i = 0; i < indices.length; i += 3) {
        const a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2];
        const aft = -max(p[a + 2], p[b + 2], p[c + 2]);
        const high = max(p[a + 1], p[b + 1], p[c + 1]);
        // The narrow tender chassis extends under the footplate. The cab
        // roof overhangs the drawbar at the other end of the height range.
        const chassis = high < 1.34 && max(abs(p[a]), abs(p[b]), abs(p[c])) < 1.36;
        const list = aft > (high > 4.5 ? 6.1 : chassis ? 5.73 : 5.87) ? rear : front;
        list.push(indices[i], indices[i + 1], indices[i + 2]);
    }
    const pieces = [front, rear].map((triangles, i) => {
        const part = new pc.Mesh(app.graphicsDevice);
        part.vertexBuffer = mesh.vertexBuffer;
        part.setIndices(triangles);
        part.update();
        part.aabb = mesh.aabb;
        return draw(i ? 'Tender on curve' : 'Engine on curve', part, material, i ? pivot : source.parent, 0, 0, 0);
    });
    return (curved) => {
        source.enabled = !curved;
        for (const piece of pieces) piece.enabled = curved;
    };
}

function outsideMotion(base, engine, buffers) {
    const frame = part('Gframe', base);
    const tank = node('Tender', engine.parent);
    const underframe = node('Tender wheels', base);
    const bodySplit = separateTender(engine, tank);
    const frameSplit = separateTender(frame, underframe);
    buffers.reparent(tank);
    part('GearGuides', base);
    const vent = cylinderSteam(base);
    const trucks = carrying.map(([aft, radius], i) => ({ axle: wheelset('Gcarry' + i, i >= 3 ? underframe : base), radius, aft }));
    let onBend;
    const sides = rest.map((pose, i) =>
        Object.entries(links(pose)).map(([key, [, rotation]]) => ({
            key,
            rotation,
            entity: part('Gear' + key + i, base)
        }))
    );
    return (t, angle, distance, speed) => {
        const curved = inValley(t);
        if (curved !== onBend) {
            onBend = curved;
            bodySplit(curved);
            frameSplit(curved);
            // Express the tender centre in Gordon's local coordinates.
            const offset = carrying[4][0];
            const p = arc(-offset, 0.006);
            for (const pivot of [tank, underframe]) {
                pivot.setLocalEulerAngles(0, curved ? p.yaw * degrees : 0, 0);
                pivot.setLocalPosition(curved ? p.x - 0.008 + offset * sin(p.yaw) : 0, 0,
                    curved ? p.z + offset * cos(p.yaw) : 0);
            }
            for (const { axle, aft } of trucks) {
                const along = aft >= 7 ? offset - aft : -aft;
                const x = along * along / (2 * radius) - (aft >= 7 ? 0.006 : 0.008);
                axle.setLocalPosition(curved ? x : 0, axle.getLocalPosition().y, -aft);
            }
        }
        vent(t);
        for (const { axle, radius } of trucks) axle.setLocalEulerAngles((distance / radius) * degrees, 0, 0);
        // Back onto the coaches, then move the die block into forward gear.
        // Shorten the stroke at speed without changing the length of any rod.
        const reverse = range(t, exchangeOut - 1, exchangeOut) - range(t, 186.2, 188.5);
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
function footplate(tag, body) {
    const big = tag === 'G';
    const crew = part(tag + 'Crew', body);
    const driver = part(tag + 'Driver', crew);
    const fireman = part(tag + 'Fireman', crew);
    const neck = driver.getLocalPosition().clone();
    return (t) => {
        // Change shifts at cuts. A stop for a signal, coupling or water
        // still needs both men aboard, even when the wheels are stationary.
        crew.enabled = big ? t >= nextMorning : (t >= 0 && t < nextMorning) || t >= 123.16;
        if (!crew.enabled) return;
        const reverse = big
            ? range(t, exchangeOut - 1, exchangeOut) - range(t, coupling, coupling + 1.4)
            : range(t, 313.65, 314.62) - range(t, clearTime - 0.3, forwardTime + 0.25);
        // Keep the driver's head just inside the sash on the straight.
        // Lean out as he turns to see past the bunker or tender.
        const lean = 0.105 * reverse + 0.022 * sin(t * 0.83);
        driver.setLocalPosition(neck.x + lean, neck.y - 0.028 * reverse, neck.z);
        driver.setLocalEulerAngles(1 + 6 * reverse + 1.5 * sin(t * 1.4), 6 + 130 * reverse + 5 * sin(t * 0.83), -4 - 10 * reverse);
        // The fireman watches the door and glances up at the controls.
        const glance = (t + (big ? 5 : 0)) % 12;
        const up = range(glance, 3, 3.8) - range(glance, 5.2, 6);
        fireman.setLocalEulerAngles(41 - 22 * up + 3 * sin(t * 1.5), (big ? 39 : 62) - 13 * up + 4 * cos(t * 0.71), -3);
    };
}

function locomotive(tag) {
    const big = tag === 'G';
    const base = node(tag),
        body = node('Springs', base);
    const engine = part(big ? 'Gordon' : 'Thomas', body);
    part(tag + 'Whistle', body);
    part(big ? 'GordonGlass' : 'ThomasGlass', body);
    const crew = footplate(tag, body);
    const buffers = part(big ? 'TenderBuffer' : 'TBuffer', body);
    const lid = big ? null : part('TLid', body);
    const wheels = Array.from({ length: big ? 3 : 6 }, (_, i) => wheelset(tag + 'w' + i, base));
    const rods = big ? [] : [0, 1].map((i) => part('Tr' + i, base));
    const motion = big ? outsideMotion(base, engine, buffers) : null;
    const eyes = ['L', 'R'].map((id) => part(tag + 'eye' + id, body));
    const face = part(tag + 'face', body);
    const perform = performanceFor(face.render.meshInstances[0].morphInstance, big);
    contact(base, 0, 4.24, big ? 17 : 10.7);
    if (big) contact(buffers.parent, -9.6, 4.38, 10.5);
    const chimney = exhaust(tag, body);
    function animate(t, x, z, speed, mood, look, lift, active, yaw = 0) {
        base.enabled = active;
        if (!active) return chimney(t, false);
        // The cap swings back about the hinge once Thomas is under the crane.
        lid?.setLocalEulerAngles(lidAngle(t), 0, 0);
        buffers.setLocalPosition(0, 0, big ? tenderStroke(t) * 0.5 : -thomasStroke(t) * 0.5);
        const { angle, lift: heave, roll } = ride(t, big, z, speed);
        const curve = inValley(t) && arc(z - centre, big ? 0.008 : 0.004);
        if (curve) base.setLocalPosition(curve.x, 0, valleyZ + curve.z);
        else base.setLocalPosition(x, 0, z);
        base.setLocalEulerAngles(0, (curve ? curve.yaw : yaw) * degrees, 0);
        body.setLocalPosition(0, heave, 0);
        body.setLocalEulerAngles(0, 0, roll);
        crew(t);
        chimney(t, true);
        wheels.forEach((w) => w.setLocalEulerAngles(angle * degrees, 0, 0));
        motion?.(t, angle, z, speed);
        rods.forEach((rod, i) => {
            const a = tankDrive.phase - (i * PI) / 2;
            const dy = tankDrive.crank * (sin(a + angle) - sin(a)),
                dz = tankDrive.crank * (cos(a) - cos(a + angle));
            rod.setLocalPosition(0, dy, dz);
        });
        const gaze = perform(t, mood);
        eyes.forEach((e, i) => {
            if (!gaze && (mood === 'yawn' || mood === 'doze')) {
                // Thomas's upper lid rests across the pupil in the yawn.
                // Both modes close the lids over the working eye spheres.
                e.setLocalEulerAngles(big ? -10 : -4, 0, 0);
                return;
            }
            const glance = (range(t % 7, 3.54, 3.78) - range(t % 7, 5.08, 5.33)) * 5.2;
            const aim = gaze?.pitch ?? (big ? 10.3 + lift + (mood === 'gasp' ? 6 : 0) : lift);
            const drift = gaze?.motion ?? 1;
            e.setLocalEulerAngles(-aim + sin(t * 0.72) * 1.84 * drift,
                (gaze?.look ?? look) + (glance + (i ? -0.92 : 0.92)) * drift, 0);
        });
    }
    return { animate };
}

// Thomas's longer cab moves only the rear beam. During the express run
// he pushes from behind, with the original front buffer spacing.
const thomasFront = 3.85;
const thomasRear = thomasFront + 0.4;
export const OFFSET = thomasFront + 13.41 * 3 + 13.425;
const berthZ = -8.5;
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
    return berthZ + 11 * distance(t, 221, 249) + 13 * distance(t, 248, 266) - 24 * distance(t, 292.8, 304.2);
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
        return { x: 0, z, gx, gz, cx: 0, cz: z - thomasRear - teakLength / 2 };
    } else if (t < 44.41) {
        z = 54 + 9 * range(t, 31, 45);
    } else if (t < 64.25) {
        z = 5 + (t - 44) * 2.65;
        cz = z - thomasRear - 6.705;
    } else if (t < reveal) {
        z = 45 + 15.5 * range(t, 65, 73.96);
    } else if (t < 314.5) {
        x = gx = cx = 0;
        const express = run(t);
        if (onSiding(t)) {
            // Both the afternoon rest and the morning exchange use the goods road.
            gx = -5.6;
            gz = 80.5;
        } else {
            // Cut in after Gordon has cleared the points. He is already
            // reversing and eases down to 1.55 m/s as the buffers meet.
            const remaining = max(0, coupling - t);
            gz = express + OFFSET + remaining * (1.55 + 0.045 * remaining) - tenderStroke(t);
        }
        if (t < nextMorning) {
            // Allow for Gordon's longer smokebox when Thomas draws level.
            z = gz - 20 + 23 * range(t, 86.2, 93.71) + 32 * range(t, 101.53, 108);
        } else if (t < coachStop) {
            const push = 0.85 * (1 - (1 - min(1, max(0, (t - bump) / 1.78))) ** 3);
            // Reach the ramp on “fussed into the station” and let the
            // coaches roll to a stop in the wide shot after the exchange.
            const u = range(t, 145.67, coachStop);
            const travel = u + 0.3 * u * (1 - u);
            const rest = pickupZ + push + (berthZ - pickupZ - 0.85) * travel;
            const compression = thomasStroke(t);
            z = rest - approach(t, 123.53, bump, pickupZ - sleepZ, 2.7) + 0.55 * compression;
            cz = rest + 10.555 - 0.45 * compression;
        } else {
            z = express;
            cz = z + 10.555;
        }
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
    if (t >= reveal && t < nextMorning) {
        T = t < 101.51 ? 'smug' : 'grin';
        G = t < 85.8 ? 'tired' : t < 93.42 ? 'doze' : t < 96.2 ? 'gasp' : t < 110.42 ? 'sour' : 'smug';
        // Gordon only looks towards Thomas when the whistle wakes him.
        gx = t < 93.42 ? 0 : 21;
        tx = -22;
        ty = 7;
    }
    if (t >= nextMorning && t < exchangeOut) {
        T = t < wakeUp ? 'doze' : t < 131.83 ? 'yawn' : t < 140.9 ? 'sour' : t < 145 ? 'gasp' : t < 169 ? 'tired' : 'sour';
        tx = t > 162 ? 19 : -3;
        ty = t < 135 ? 1 : 6;
        G = 'sour';
        gx = 24;
    }
    if (t >= exchangeOut && t < 248) {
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
        // Hold the panting pose from the stop to the water crane.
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
        thomas.animate(t, x, z, speed('z'), face.T, face.tx, face.ty, t < reveal || t >= runUp, p.yaw);
        express?.(t, p, face, speed('gz'));
    }
    return { animate, addStory };
}

function expressTrain() {
    const gordon = locomotive('G');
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
        gordon.animate(t, gx, gz, speed, face.G, face.gx, face.gy, t < 0 || t >= reveal);
        coaches.forEach((e, i) => {
            if (i === 0) coachBuffers[i].rear.setLocalPosition(0, 0, thomasStroke(t) * 0.5);
            if (i === 2) coachBuffers[i].front.setLocalPosition(0, 0, -tenderStroke(t) * 0.5);
            e.enabled = (t >= 44.41 && t < 64.25) || t >= nextMorning;
            const z = cz + i * 13.41 * (t < 64.25 ? -1 : 1);
            // The coach body spans the chord between its bogie centres.
            const curve = inValley(t) && arc(z - centre, 4.4965 ** 2 / (2 * radius));
            const lift = 0.007 * sin(t * 17 + i) * range(t, 140.9, 141.2) * (1 - range(t, 141.8, 143.6));
            e.setLocalPosition(curve ? curve.x : cx, lift, curve ? valleyZ + curve.z : z);
            e.setLocalEulerAngles(0, curve ? curve.yaw * degrees : 0, 0);
        });
        board(t);
    };
}
