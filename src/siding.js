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
export function branchX(z, width = sidingX) {
    const u = fraction(z);
    return width * u * u * (3 - 2 * u);
}
function gradient(z, width = sidingX) {
    const u = fraction(z);
    return width * 6 * u * (1 - u) / 32;
}

// A rigid 0-6-0 cannot bend with the track. Split the difference between
// the centre axle and the chord joining the leading and trailing axles.
export function chassis(z) {
    // Axle positions from the Blender underframe, measured from the pivot.
    const mid = z + 0.019;
    const span = 1.755 / Math.hypot(1, gradient(mid));
    const front = branchX(mid + span);
    const rear = branchX(mid - span);
    const yaw = Math.atan2(front - rear, 2 * span);
    return { x: (rear + 2 * branchX(mid) + front) / 4 - 0.019 * Math.sin(yaw), yaw };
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
