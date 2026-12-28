import { BLEND_NORMAL, CULLFACE_NONE, Mesh } from 'playcanvas';
import { lidAngle } from './water.js';
import { exhaust } from './exhaust.js';
import { opening, vehicleDetail, pullingCoaches, inDepot, reveal, runUp, nextMorning, onSiding, crossing, chaseEnd, inValley, alongside } from './direction.js';
import { footplate } from './people.js';
import { boarding } from './boarding.js';
import { exchangeOut, performanceFor } from './reply.js';
import { gust } from './weather.js';
import { approach, bump, coachStop, coupling, pickupZ, sleepZ, thomasStroke, tenderStroke } from './buffers.js';
import { chassis, curveTravel, drinkZ, pointsZ, clearTime, forwardTime } from './siding.js';
import { arc, centre, radius, valleyZ } from './curve.js';
import { carrying, gear, links, rest, drivingRadius, thomas as tankDrive } from './motion.js';
import { app, node, part, draw, geometry, modelExtras, copyBakedAO, paint, texture, col, min, max, sin, cos, abs, PI, range } from './engine.js';

const bridgeSpeed = 17;
const wakeUp = 123.89;
// These edits change the position of a train discontinuously. Velocity
// samples and the steam already in the air must belong to the same take.
const takes = [0, opening.bridge, opening.station, opening.end, 44.41, 64.25, reveal, nextMorning, exchangeOut, crossing, chaseEnd, alongside];
const takeStart = (t) => takes.findLast((start) => start <= t) ?? -Infinity;
const sampleStep = (t, start) => t < start + 0.01 ? 0.01 : -0.01;
const shadowTex = texture(128, (g, s) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#000');
    grad.addColorStop(0.63, '#000b');
    grad.addColorStop(1, '#0000');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
});
const occluder = paint({
    diffuseVertexColor: false,
    useLighting: false,
    useSkybox: false,
    emissive: col('0b0c1a'),
    diffuse: col('000000'),
    opacityMap: shadowTex,
    opacityMapChannel: 'a',
    opacity: 0.91,
    blendType: BLEND_NORMAL,
    depthWrite: false,
    cull: CULLFACE_NONE
});
export function contact(parent, z, w, d, height = -0.076) {
    const e = node('Billow', parent, 0, height, z);
    e.addComponent('render', { type: 'plane', castShadows: false, receiveShadows: false, material: occluder });
    e.setLocalScale(w, 1, d);
    return e;
}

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
function release(big, outlet, born, start) {
    // At the cut to the valley the express is already at full speed.
    // Place even the oldest puffs along the arc behind each chimney.
    const valley = inValley(start);
    const t = valley ? born : max(born, start);
    const dt = sampleStep(t, start);
    const p = positions(t), q = positions(t + dt);
    const z = big ? p.gz : p.z;
    const speed = ((big ? q.gz : q.z) - z) / dt;
    const { angle, lift, roll } = ride(t, big, z, speed);
    const dx = outlet.x - outlet.y * sin(roll / degrees);
    const dz = outlet.z;
    const curve = valley && arc(z - centre, big ? 0.008 : 0.004);
    const yaw = valley ? curve.yaw : big ? 0 : p.yaw || 0;
    const turn = valley ? speed / radius : big ? 0 : ((q.yaw || 0) - yaw) / dt;
    const ox = dx * cos(yaw) + dz * sin(yaw);
    const oz = dz * cos(yaw) - dx * sin(yaw);
    const vx = (valley ? speed * sin(yaw) : big ? 0 : (q.x - p.x) / dt) + turn * oz;
    const vz = (valley ? speed * cos(yaw) : speed) - turn * ox;
    const x = (valley ? curve.x : big ? p.gx : p.x) + ox + vx * (born - t);
    const y = outlet.y * cos(roll / degrees) + lift;
    const [windX, windZ] = gust(born, z);
    const asleep = expressions(t)[big ? 'G' : 'T'] === 'doze';
    return {
        x, y, z: (valley ? curve.z + valleyZ : z) + oz + vz * (born - t),
        vx, vz, yaw, windX, windZ, asleep, speed: abs(speed), angle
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
    const original = source.render.meshInstances[0];
    const { mesh, material } = original;
    const p = [], indices = [], front = [], rear = [];
    mesh.getPositions(p);
    mesh.getIndices(indices);
    const { near, medium, low } = modelExtras(source.name);
    const split = [{}, {}];
    for (let i = 0; i < indices.length; i += 3) {
        const tier = i === near?.start ? 'near' : i === medium?.start ? 'medium' : i === low?.start ? 'low' : null;
        if (tier) {
            split[0][tier] = { start: front.length };
            split[1][tier] = { start: rear.length };
        }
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
        const part = new Mesh(app.graphicsDevice);
        part.vertexBuffer = mesh.vertexBuffer;
        part.setIndices(triangles);
        part.update();
        part.aabb = mesh.aabb;
        const piece = draw(i ? 'Tender on curve' : 'Engine on curve', part, material, i ? pivot : source.parent, 0, 0, 0);
        const [mi] = piece.render.meshInstances;
        copyBakedAO(original, mi);
        if (near || medium || low) geometry.register(mi, split[i]);
        return piece;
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
    const gearFrame = new Float32Array(4);
    const gearUniform = app.graphicsDevice.scope.resolve('gearFrame');
    const gearBars = new Float32Array(24);
    const barsUniform = app.graphicsDevice.scope.resolve('gearBars[0]');
    part('GearGuides', base);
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
        // All 21 pieces share the chassis centre and axle direction.
        const origin = base.getPosition(), axle = base.right;
        gearFrame[0] = origin.x;
        gearFrame[1] = origin.z;
        gearFrame[2] = axle.x;
        gearFrame[3] = axle.z;
        gearUniform.setValue(gearFrame);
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
        for (const { axle, radius } of trucks) axle.setLocalEulerAngles((distance / radius) * degrees, 0, 0);
        // Back onto the coaches, then move the die block into forward gear.
        // Shorten the stroke at speed without changing the length of any rod.
        const reverse = range(t, exchangeOut - 1, exchangeOut) - range(t, 186.2, 188.5);
        const cutoff = 0.297 - 0.495 * reverse - 0.15 * range(abs(speed), 6, 23);
        sides.forEach((side, i) => {
            const pins = gear(angle, i, cutoff);
            const pose = links(pins);
            // Endpoints of the three rods that cross other links, in
            // the same aft/height plane as the chassis visibility map.
            const start = i * 12;
            gearBars.set(pins.crank, start);
            gearBars.set(pins.crosshead, start + 2);
            gearBars.set(pins.eccentric, start + 4);
            gearBars.set(pins.heel, start + 6);
            gearBars.set(pins.die, start + 8);
            gearBars.set(pins.head, start + 10);
            for (const { key, entity, rotation } of side) {
                const [[aft, up], tilt] = pose[key];
                entity.setLocalPosition(0, up, -aft);
                entity.setLocalEulerAngles((tilt - rotation) * degrees, 0, 0);
            }
        });
        barsUniform.setValue(gearBars);
    };
}
function crewShift(tag, body) {
    const big = tag === 'G';
    const pose = footplate(tag, body);
    return (t) => {
        // Keep the crew aboard during stops for signals, coupling and water.
        const onDuty = big ? t >= nextMorning : (t >= 0 && t < nextMorning) || t >= 123.16;
        const reverse = big
            ? range(t, exchangeOut - 1, exchangeOut) - range(t, coupling, coupling + 1.4)
            : range(t, 313.65, 314.62) - range(t, clearTime - 0.3, forwardTime + 0.25);
        pose(t, onDuty, reverse);
    };
}

function railPosition(time, x, z) {
    if (!inValley(time)) return [x, z];
    const point = arc(z - centre);
    return [point.x, valleyZ + point.z];
}

function locomotive(tag) {
    const big = tag === 'G';
    const base = node(tag),
        body = node('Springs', base);
    const engine = part(big ? 'Gordon' : 'Thomas', body);
    part(tag + 'Whistle', body);
    part(big ? 'GordonGlass' : 'ThomasGlass', body);
    const crew = crewShift(tag, body);
    const buffers = part(big ? 'TenderBuffer' : 'TBuffer', body);
    const lid = big ? null : part('TLid', body);
    const wheels = Array.from({ length: big ? 3 : 6 }, (_, i) => wheelset(tag + 'w' + i, base));
    const rods = big ? [] : [0, 1].map((i) => part('Tr' + i, base));
    const motion = big ? outsideMotion(base, engine, buffers) : null;
    const eyes = ['L', 'R'].map((id) => part(tag + 'eye' + id, body));
    const face = part(tag + 'face', body);
    geometry.vehicle(base, big ? 13.5 : 5.7, (t, p) => railPosition(t, big ? p.gx : p.x, big ? p.gz : p.z));
    const perform = performanceFor(face.render.meshInstances[0].morphInstance, big);
    contact(base, big ? 0 : -tankDrive.rearExtension / 2, 4.24, big ? 17 : 11.7);
    if (big) contact(buffers.parent, -9.6, 4.38, 10.5);
    const chimney = exhaust(tag, body, release);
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
        chimney(t, true, takeStart(t));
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

// Measure both train formations from the uncompressed buffer faces.
const thomasRear = tankDrive.frontReach + tankDrive.rearExtension;
const pushOffset = tankDrive.frontReach + 6.705;
export const OFFSET = tankDrive.frontReach + 13.41 * 3 + 13.425;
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
            cz = rest + pushOffset - 0.45 * compression;
        } else {
            z = express;
            cz = z + pushOffset;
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
        cz = gz - OFFSET + pushOffset;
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
        geometry.vehicle(body, 6.1, (_, p) => [p.cx, p.cz - i * teakLength]);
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
        vehicleDetail(t, positions);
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
    const coachZ = (t, cz, i) => cz + i * 13.41 * (t < 64.25 ? -1 : 1);
    const coaches = Array.from({ length: 3 }, (_, i) => {
        const c = part('Coach', app.root);
        coachBuffers.push({ front: part('CoachFrontBuffer', c), rear: part('CoachRearBuffer', c) });
        part('CoachGlass', c);
        geometry.vehicle(c, 7.3, (t, p) => railPosition(t, p.cx, coachZ(t, p.cz, i)));
        contact(c, 0, 4.13, 18.64);
        return c;
    });
    const board = boarding(coaches, contact, positions(190));
    return (t, { gx, gz, cx, cz }, face, speed) => {
        gordon.animate(t, gx, gz, speed, face.G, face.gx, face.gy, t < 0 || (t >= reveal && !inDepot(t)));
        coaches.forEach((e, i) => {
            if (i === 0) coachBuffers[i].rear.setLocalPosition(0, 0, thomasStroke(t) * 0.5);
            if (i === 2) coachBuffers[i].front.setLocalPosition(0, 0, -tenderStroke(t) * 0.5);
            e.enabled = pullingCoaches(t) || t >= nextMorning;
            const z = coachZ(t, cz, i);
            // The coach body spans the chord between its bogie centres.
            const curve = inValley(t) && arc(z - centre, 4.4965 ** 2 / (2 * radius));
            const lift = 0.007 * sin(t * 17 + i) * range(t, 140.9, 141.2) * (1 - range(t, 141.8, 143.6));
            e.setLocalPosition(curve ? curve.x : cx, lift, curve ? valleyZ + curve.z : z);
            e.setLocalEulerAngles(0, curve ? curve.yaw * degrees : 0, 0);
        });
        board(t);
    };
}
