import { Vec3 } from 'playcanvas';
import { opening, crossing, alongside } from './direction.js';
import { breezeTime } from './weather.js';
import { cylinderDrain, drivingRadius, thomas, crankPhase } from './motion.js';
import { cylinderSteam } from './drains.js';
import { steamCloud } from './steam.js';
import { sin, cos, range, min, max, mix, PI } from './engine.js';

// The bells sit behind the dome, well away from the blast pipe.
// Split the double toots at the gaps in the recording.
const whistles = {
    T: [[92.22, 92.82], [92.92, 93.25], [93.44, 94.53], [171.15, 172.16], [172.39, 172.83],
        [225.66, 226.87], [255.95, 256.9], [257.11, 257.65]],
    G: [[167.44, 168.5], [187.68, 188.61], [223.45, 224.12], [224.51, 225.46]]
};

const windowed = (t, a, b, fade) => range(t, a, a + fade) * (1 - range(t, b - fade, b));
const decay = (age, tau) => tau * (1 - Math.exp(-age / tau));

// Reconstruct the blast at emission. The exhaust beats follow the same
// crank angle as the coupling rods. At high speed individual beats merge.
function blast(big, s, t) {
    const { angle, speed } = s;
    const running = range(speed, 0.1, 3.2);
    // Each double-acting cylinder exhausts twice per turn. Centre a
    // short burst on each stroke, using the crank phase of the rods.
    // Measuring the width in seconds keeps a slow first chuff short.
    const beats = big ? 6 : 4;
    const phase = (angle + crankPhase) * beats / (2 * PI);
    const frequency = speed * beats / (2 * PI * (big ? drivingRadius : thomas.radius));
    const width = min(0.5, max(0.02, frequency * 0.185));
    const beat = 1 - range(Math.abs(phase - Math.round(phase)), width * 0.18, width);
    // On the long, slow starts there is a first release as the regulator
    // opens, well before the wheels have completed a stroke.
    const first = windowed(t, 221.24, 221.65, 0.14) + (big ? windowed(t, alongside + 1.52, alongside + 1.94, 0.14) : 0);
    const pulse = max(first, beat);
    const separate = max(first, range(speed, 0.025, 0.14)) * (1 - range(frequency, 2.2, 6.4));
    const starting = windowed(t, 221.5, 235, 1.8) + (big ? windowed(t, alongside + 1.3, 328, 1.3) : 0);
    const pant = !big && t > 303 && t < 316 ? (0.5 + 0.5 * cos((t - 304.29) * 5.72)) ** 3 : 0;
    // A little draught remains between beats. A fresh blast lifts clear
    // of the lip before the next one arrives. At speed the pulses overlap.
    const load = min(1, running + starting + pant);
    const working = mix(load, pulse, separate);
    const flux = mix(0.16 + 0.72 * load + 0.18 * starting, 0.028 + (1.42 + starting * 0.46) * pulse, separate);
    const detail = 0.12 * sin(t * 5.17) + 0.07 * sin(11.57 * t);
    const billow = sin(t * 11.6) * 0.47 + sin(t * 17.7 + 0.7) * 0.32 + sin(t * 6.87 + 2.3) * 0.39;
    const strength = max(0.1, 1 + detail + 0.46 * billow);
    const bridge = t >= opening.bridge && t < opening.station;
    const valley = s.start === crossing;
    const titles = t >= 0 && t < opening.end;
    const weight = bridge ? 1.45 : titles ? 0.39 : valley ? 1.23 : 1;
    s.working = working;
    const velocity = 2.02 + working * (big ? 4.65 : 3.85) + 1.15 * starting;
    s.speedUp = velocity * (1 + 0.18 * billow + detail);
    s.flux = weight * strength * flux;
    s.expansion = (0.47 + 0.64 * working + 0.27 * billow) * (bridge ? 1.2 : valley ? 1.38 : 1);
    // Hotter, darker exhaust under load, then white as it mixes with air.
    s.soot = (big ? 0.65 : 0.34) * working * (bridge ? 0.27 : 1);
}

function chimney(p, s, h, bore) {
    const slip = decay(h, 0.19);
    const rise = decay(h, 0.39);
    const lift = 1.02 + 0.48 * s.working;
    const spread = h - slip;
    const curl = decay(h, 2.9) * (1 - Math.exp(-4 * h));
    // Vortices slow as they expand. A mature puff should be governed
    // by the wind even if the engine has since reversed.
    const phase = s.born * 5.6 + 1.65 * Math.log1p(h);
    const sway = sin(phase) + 0.44 * sin(2.78 * phase + 1.2);
    p.x = s.x + s.vx * slip + s.windX * spread + 0.34 * curl * sway;
    p.y = s.y + lift * h + (s.speedUp - lift) * rise + 0.34 * curl * cos(phase + 0.7);
    p.z = s.z + s.vz * slip + s.windZ * spread + 0.21 * curl * sin(phase * 1.33);
    p.radius = 1.26 * bore + s.expansion * (0.66 * h + 1.58 * rise) * (1 + 0.15 * sin(phase));
    // Keep a comparable optical depth when the wind stretches out the
    // stream. At rest many more parcels lie across the same line of sight.
    const spacing = Math.hypot(s.speed * (1 - Math.exp(-h / 0.19)), lift + (s.speedUp - lift) * Math.exp(-h / 0.39));
    const fade = 1 - range(h, 0.42, p.life);
    p.density = s.flux * (0.1 + 2.35 * spacing / (p.rate * p.radius)) * fade ** 1.6;
    if (s.start === opening.bridge) p.density *= 1 - range(p.z - opening.track, 7.6, 10.4);
    p.soot = s.soot * Math.exp(-0.57 * h);
}

// The short, high-pressure whistle jet loses momentum much faster
// than the chimney exhaust. Let the released cloud persist after the toot.
function whistle(p, s, h) {
    // At the siding the twin whistles are almost on top of each other
    // in the frame. Let the individual quick toots dissipate between calls.
    const wake = !s.big && s.born < 95;
    const drag = decay(h, wake ? 0.095 : 0.13);
    const side = Math.sign(p.outlet.x);
    const drift = h - drag;
    p.x = s.x + drag * (s.vx + side * 0.86) + drift * s.windX;
    p.y = s.y + 1.2 * h + 9.4 * drag + 0.17 * h * sin(s.born * 13);
    p.z = s.z + drag * s.vz + drift * s.windZ;
    p.radius = 0.115 + 1.57 * h / (1 + 0.72 * h);
    p.density = (0.91 + 0.13 * s.speed) * (1 - h / p.life) ** 2.4;
    if (wake) {
        p.radius *= 0.73;
        p.density *= 0.44 * (1 - range(h, 0.16, 0.69));
    }
}

function vent(p, s, h) {
    const side = Math.sign(p.outlet.x);
    const start = windowed(s.born, 222, 231, 2) + (s.big ? windowed(s.born, alongside + 1.5, 325, 1.2) : 0);
    const pant = s.big ? 0 : windowed(s.born, 303, 315.5, 0.8);
    const thrust = 0.5 + 0.5 * sin(4 * s.angle + side * Math.PI / 2);
    // A lighter wash from the rear of the outside cylinders curls back
    // under the running plate on Gordon's first few strokes.
    const rear = p.kind === 3;
    const leak = (1 - range(s.speed, 4, 17)) * range(s.speed, 0.6, 2.8);
    const power = rear ? start * 0.39 : start * 0.91 + pant * 0.29 + leak * 0.17;
    if (power <= 0) return;
    const carry = decay(h, 0.12);
    const spread = decay(h, 0.5) * (0.82 + power * 0.95);
    const lateral = side * (spread + 0.15 * sin(6.7 * s.born) * h);
    const along = rear ? -decay(h, 0.36) * (5.7 + 1.4 * thrust) : start * spread;
    p.x = s.x + carry * s.vx + h * s.windX + cos(s.yaw) * lateral + sin(s.yaw) * along;
    p.z = s.z + carry * s.vz + h * s.windZ - sin(s.yaw) * lateral + cos(s.yaw) * along;
    p.y = s.y + h * (0.82 + 0.31 * sin(s.born * 9)) - carry * 0.94;
    p.radius = 0.17 + (0.96 + 0.68 * power) * Math.sqrt(h);
    p.density = power * (0.45 + 0.6 * thrust) * (1 - h / p.life) ** 1.65;
}

export function exhaust(tag, body, release) {
    const big = tag === 'G';
    const lip = new Vec3(0, big ? 4.911 : thomas.chimney.height, big ? 4.85 : -thomas.chimney.aft);
    const centre = new Vec3();
    const mouth = new Float32Array([0, 0, 0, big ? 0.251 : 0.195]);
    const parcels = [];
    // Each outlet has a ring of fixed emission times. A seek reconstructs
    // the same releases without replaying the intervening frames.
    function stream(outlet, kind, rate, count, simulate) {
        for (let i = 0; i < count; i++) {
            parcels.push({ outlet, kind, rate, count, index: i, life: count / rate, simulate,
                source: null, density: 0, soot: 0 });
        }
    }
    stream(lip, 0, 32, 96, chimney);
    for (const side of [-1, 1]) {
        if (big) {
            const { lateral, height, forward } = cylinderDrain;
            stream(new Vec3(side * lateral, height, forward), 1, 10, 18, vent);
            stream(new Vec3(side * lateral, height, 3.56), 3, 10, 18, vent);
        } else {
            stream(new Vec3(side * 1.37, 0.56, 1.97), 1, 10, 18, vent);
            const { lateral, height, aft } = thomas.whistle;
            stream(new Vec3(side * lateral, height, -aft), 2, 30, 36, whistle);
        }
    }
    if (big) stream(new Vec3(0, 4.605, -3.192), 2, 40, 48, whistle);
    const drains = cylinderSteam(big);
    const combined = parcels.concat(drains.parcels);
    const draw = steamCloud(tag, combined.length, mouth);

    return (t, active, start) => {
        if (!active) return draw([]);
        body.getWorldTransform().transformPoint(lip, centre);
        mouth[0] = centre.x;
        mouth[1] = centre.y;
        mouth[2] = centre.z;
        const breeze = breezeTime(0);
        const tooting = whistles[tag].some(([a, b]) => t >= a && t <= b + 1.2);
        for (const p of parcels) {
            p.density = 0;
            if (p.kind === 2 && !tooting) continue;
            if (p.kind === 3 && !(t > 222 && t < 233 || t > alongside && t < 327)) continue;
            const tick = Math.floor((t * p.rate - p.index) / p.count);
            const born = (tick * p.count + p.index) / p.rate;
            if (p.kind === 2 && !whistles[tag].some(([a, b]) => born >= a && born <= b)) continue;
            let s = p.source;
            if (!s || s.born !== born || s.start !== start || s.breeze !== breeze) {
                s = p.source = release(big, p.outlet, born, start);
                s.start = start;
                s.big = big;
                s.born = born;
                s.breeze = breeze;
                if (p.kind === 0) blast(big, s, max(start, born));
            }
            if (s.asleep) continue;
            p.age = t - born;
            p.simulate(p, s, p.age, mouth[3]);
            p.density *= range(p.age, 0, 0.8 / p.rate);
            if (p.density <= 0) continue;
            // Advect the noise with the flow. Neighbours share the large
            // eddies but the smaller vortices develop as the parcel rises.
            p.u = s.x * 0.89 + 0.3 * p.age;
            p.v = (-born * 3.8) % 48 - 0.52 * p.age;
            p.w = (s.z * 0.89 + born * 0.71) % 48 + p.age * 0.44;
        }
        draw(drains.update(t, body.getPosition()) ? combined : parcels);
    };
}
