// Distances in scene units, with the rail as the vertical datum. Each
// contact has two telescoping rams, which share the relative displacement.
export const bump = 140.96;
export const coachStop = 181.08;
export const coupling = 185.29;
// Place the entire train in the yard, clear of the ramp at -60.
export const pickupZ = -119.9;
export const sleepZ = pickupZ - 46;
export const turntableZ = sleepZ + 18.4;
export const shedFrontZ = turntableZ - 15.6;

// Critically damped spring, sampled analytically at the narration time.
// stroke(0) = 0, stroke(rise) = peak, then the heads return to full reach.
function stroke(age, rise, peak) {
    if (age <= 0 || age > 2.5) return 0;
    const u = age / rise;
    return peak * u * Math.exp(1 - u);
}
export const thomasStroke = (t) => stroke(t - bump, 0.154, 0.151);
export const tenderStroke = (t) => stroke(t - coupling, 0.186, 0.106);

// Arrive with a nonzero closing speed. The old ease-out stopped the engine
// short of the moment of contact, leaving no momentum to absorb.
export function approach(t, start, end, distance, speed) {
    const u = Math.max(0, Math.min(1, (t - start) / (end - start)));
    return distance * (1 - u) ** 2 * (1 + 2 * u) + speed * (end - start) * u * u * (1 - u);
}
