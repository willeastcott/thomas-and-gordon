import { thomas } from './motion.js';

// The train arrives towards increasing Z. The water siding branches off
// at the approach ramp on the opposite side of the line to the platform.
export const pointsZ = 1216;
export const turnoutZ = pointsZ + 16;
export const sidingEnd = pointsZ + 128;
export const sidingX = 6.4;
export const drinkZ = sidingEnd - 17;
export const clearTime = 316.34;
export const forwardTime = 316.72;
const fraction = (z) => Math.min(1, Math.max(0, (z - pointsZ) / 32));
// Mirror two tangent curves at the midpoint. A nearly parabolic profile
// spreads the bend across the full 32 m instead of concentrating it at
// the switch tips. The small fourth-order term allows for the steeper
// grade near the middle, keeping all six E2 treads within 30 mm.
const correction = 0.0125;
export function branchX(z, width = sidingX) {
    const u = fraction(z);
    const v = 2 * Math.min(u, 1 - u);
    const offset = width * 0.5 * v * v * (1 + correction * v * v) / (1 + correction);
    return u < 0.5 ? offset : width - offset;
}
function gradient(z, width = sidingX) {
    const u = fraction(z);
    const v = 2 * Math.min(u, 1 - u);
    return width * v * (1 + 2 * correction * v * v) / (16 * (1 + correction));
}

// Aim the rigid chassis along the chord joining the outer axles.
export function chassis(z) {
    const mid = z - thomas.axles[1];
    const span = thomas.pitch / Math.hypot(1, gradient(mid));
    const front = branchX(mid + span);
    const rear = branchX(mid - span);
    const yaw = Math.atan2(front - rear, 2 * span);
    if (yaw === 0) return { x: front, yaw };
    // On the curve each wheel meets its rail at a different Z. Centre
    // the engine between the two extremes to minimise the worst offset.
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    let low = Infinity, high = -Infinity;
    for (const aft of thomas.axles) {
        for (let side = -1; side <= 1; side += 2) {
            const lateral = side * thomas.lateral;
            const rail = railX(side * 1.065, z - aft * cos - lateral * sin);
            const x = rail - lateral * cos + aft * sin;
            low = Math.min(low, x);
            high = Math.max(high, x);
        }
    }
    return { x: (low + high) / 2, yaw };
}

// Keep the gauge perpendicular to the centreline. A cross section at
// constant z is a little wider where the rails run diagonally.
export function railX(x, z, width = sidingX) {
    return branchX(z, width) + x * Math.hypot(1, gradient(z, width));
}

// Integrate along the curve for the axle rotation. Only the extra travel
// over a straight track is needed, and the result is independent of seeks.
export function curveTravel(z) {
    const step = fraction(z) * 2;
    let extra = 0;
    for (let i = 0; i < 16; i++) extra += Math.hypot(1, gradient(pointsZ + (i + 0.5) * step)) - 1;
    return step * extra;
}
