import { opening, waitingThomas } from './direction.js';
import { cylinderDrain } from './motion.js';
import { sin, cos, range, random, withSeed } from './engine.js';
import { gust } from './weather.js';

// Both close releases happen at a standstill. Gordon blows forward from
// the outside drain cocks. Thomas vents back along his wheels at Ffarquhar.
const arrival = { lateral: 1.12, height: 0.53, forward: 2.58, bore: 0.041 };

export function cylinderSteam(big) {
    const { lateral, height, forward, bore } = big ? cylinderDrain : arrival;
    const start = big ? 201.58 : 28.7;
    const cut = big ? waitingThomas : opening.end;
    const direction = big ? 1 : -1;
    const speed = big ? 23 : 10;
    const drag = big ? 4.4 : 2.45;
    const jet = [], clouds = [];

    withSeed(big ? 60103 : 1946, () => {
        for (const side of [-1, 1]) {
            const open = start + (side < 0 ? 0.027 : 0);
            // The jet travels further than its own width in a frame.
            // Sample it in space and advect the texture through it. Invert
            // distance = speed * age / (1 + drag * age) for flight time.
            for (let d = 0.008; d < 2.7;) {
                const radius = 1.32 * bore + d * (0.167 + 0.045 * d);
                const age = d / (speed - drag * d);
                jet.push({ side, open, d, radius, age, kind: 4, soot: 0 });
                d += 0.42 * radius;
            }

            // Shed irregular curls from the fast flow. Some lose most of
            // their momentum beside the wheels and lift through the wash.
            for (let born = open; born < cut; born += random(0.039, 0.092)) {
                const lift = random() < 0.32;
                clouds.push({
                    side, open, born, kind: 5, soot: 0,
                    drag: drag * (lift ? random(1.7, 3) : random(0.71, 1.14)),
                    rise: lift ? random(0.75, 1.38) : random(0.24, 0.68),
                    outward: random(0.21, 1.19),
                    spread: random(0.72, 1.24),
                    strength: lift ? random(0.21, 0.55) : random(0.82, 1.81),
                    life: random(0.96, 1.62),
                    phase: random(0, 6.28)
                });
            }
        }
    });

    // Changes in pressure travel down the jet, then out into the billows.
    function pressure(t) {
        const surge = 1 + 0.21 * sin(t * 11.6) + 0.13 * cos(t * 19.7 + 0.6);
        if (big) return surge * range(t, 0, 0.05);
        return (0.39 + 0.13 * sin(t * 4.7)) * surge * range(t, 0, 0.21) * (1 - range(t, 1.85, 2.74));
    }

    function update(t, origin) {
        if (t < start || t >= cut) return false;
        const z = origin.z + forward;
        for (const p of jet) {
            const { side, d, age } = p;
            const release = t - p.open - age;
            const flow = pressure(release);
            p.density = 1.14 * flow * (1 - range(d, 0.91, 2.7));
            if (p.density <= 0) continue;
            const phase = release * 29 + side;
            p.x = origin.x + side * (lateral + d * (0.085 + 0.055 * sin(phase)));
            p.y = height + d * (0.022 * cos(phase) - 0.078);
            p.z = z + direction * d;
            p.u = side * 9 + sin(phase) * 0.35;
            p.v = age * 4;
            p.w = -release * 13;
        }

        for (const p of clouds) {
            const h = t - p.born;
            p.density = 0;
            if (h <= 0 || h >= p.life) continue;
            const { side, phase } = p;
            const d = speed * h / (1 + p.drag * h);
            const [wx, wz] = gust(p.born, z);
            const drift = h * range(h, 0, 0.56);
            const roll = phase + 2.4 * Math.log1p(5 * h);
            const expansion = 1 - Math.exp(-2.2 * h);
            const curl = expansion * (big ? 0.43 : 0.28);
            p.x = origin.x + side * (lateral + expansion * p.outward + curl * sin(roll)) + wx * drift;
            p.y = height - 0.21 * range(d, 0, 2) + p.rise * h + curl * cos(roll);
            p.z = z + direction * (d + curl * sin(roll * 1.3)) + wz * drift;
            p.age = h;
            p.radius = 0.15 + (big ? 1.69 : 1.57) * expansion * p.spread;
            p.density = p.strength * pressure(p.born - p.open) * range(h, 0.022, 0.15) * (1 - h / p.life) ** 1.27;
            p.u = side * 9 + 0.61 * sin(roll);
            p.v = phase + h * 0.65;
            p.w = (p.open - p.born) * 7.6 - h * 0.41;
        }
        return true;
    }
    return { parcels: jet.concat(clouds), update };
}
