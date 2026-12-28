// One source of dimensions and rest poses drives both Blender and PlayCanvas.
// Coordinates are Blender's [aft, up]. Keep Thomas's leading axle under the
// splasher and measure both coupling rods from the same pitch.
const { sin, cos, sqrt, PI, hypot, atan2, acos } = Math;
// E2 side elevation, scaled to the existing cab height and track gauge.
const pitch = 2.13;
export const crankPhase = -1.118;
export const thomas = {
    axles: [0, 1, 2].map((i) => -1.32 + i * pitch),
    pitch,
    radius: 0.82,
    crank: 0.331,
    phase: crankPhase,
    lateral: 1.064,
    // Distance from the pivot to the uncompressed buffer faces.
    frontReach: 4.02,
    rearExtension: 1.38,
    chimney: { aft: -1.92, height: 4.55 },
    whistle: { lateral: 0.107, aft: 1.439, height: 4.05 }
};

// Gordon's two outside Walschaerts gears.
export const drivingRadius = 1.042;
// Front lip of each drain cock, measured from the chassis centreline.
export const cylinderDrain = { lateral: 1.49, height: 0.411, forward: 5.079, bore: 0.032 };
export const throwRadius = 0.395;
export const driverY = [-1.999, 0.201, 2.401];
export const carrying = [
    [-5.645, 0.545],
    [-4.216, 0.545],
    [4.632, 0.586],
    [7.268, 0.628],
    [9.48, 0.628],
    [11.7, 0.628]
];
const mainLength = 2.56;
const trunnion = [-1.05, 1.269];
const rockerLength = 0.508;
const pistonAxis = 0.966;
const valveAxis = 1.397;
const returnThrow = 0.17;
const eccentricLength = hypot(driverY[1] - trunnion[0], drivingRadius - trunnion[1] + rockerLength);
const unionLength = 0.827;
const leverBottom = 0.75;
const leverTop = 0.104;
const radiusLength = 2.15;
export const length = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
const direction = (a, b) => atan2(b[1] - a[1], b[0] - a[0]);
const offset = (a, r, angle) => [a[0] + r * cos(angle), a[1] + r * sin(angle)];

export function gear(angle, side, cutoff = 0.297) {
    // All three coupled pins on one side have identical throw and phase.
    const phase = angle + crankPhase - (side * 2 * PI) / 3;
    const pins = driverY.map((y) => offset([y, drivingRadius], throwRadius, phase));
    const crank = pins[1];
    const crosshead = [crank[0] - sqrt(mainLength ** 2 - (crank[1] - pistonAxis) ** 2), pistonAxis];
    const drop = [crosshead[0], pistonAxis - 0.321];
    // The flycrank pin follows the axle, a quarter turn behind the main crank.
    const eccentric = offset([driverY[1], drivingRadius], returnThrow, phase - PI / 2);
    // Circle intersection for the lower end of the expansion link.
    const d = length(trunnion, eccentric);
    const lowerAngle =
        direction(trunnion, eccentric) -
        acos((d * d + rockerLength ** 2 - eccentricLength ** 2) / (2 * d * rockerLength));
    const heel = offset(trunnion, rockerLength, lowerAngle);
    const rock = lowerAngle + PI / 2;
    const sag = radiusLength - sqrt(radiusLength ** 2 - cutoff ** 2);
    const die = [
        trunnion[0] - sag * cos(rock) + cutoff * sin(rock),
        trunnion[1] - sag * sin(rock) - cutoff * cos(rock)
    ];

    // Solve the radius bar and union link together. The valve spindle can
    // slide horizontally, while its combination lever swings about that pin.
    let low = -1,
        high = 1;
    for (let i = 0; i < 22; i++) {
        const a = (low + high) * 0.5;
        const dz = valveAxis - leverBottom * cos(a) - drop[1];
        const dy = valveAxis + leverTop * cos(a) - die[1];
        const fromUnion = drop[0] - sqrt(unionLength ** 2 - dz * dz) + (leverBottom + leverTop) * sin(a);
        const fromDie = die[0] - sqrt(radiusLength ** 2 - dy * dy);
        if (fromUnion < fromDie) low = a;
        else high = a;
    }
    const a = (low + high) * 0.5;
    const lowZ = valveAxis - leverBottom * cos(a);
    const foot = [drop[0] - sqrt(unionLength ** 2 - (lowZ - drop[1]) ** 2), lowZ];
    const valve = [foot[0] + leverBottom * sin(a), valveAxis];
    const head = [valve[0] + leverTop * sin(a), valveAxis + leverTop * cos(a)];
    return { pins, crank, phase, crosshead, drop, eccentric, trunnion, heel, die, rock, head, valve, foot };
}

// Each mesh has its origin on the first pin, and is built in its neutral pose.
// Rotations here are absolute angles, measured from the aft axis.
export function links(p) {
    return {
        Coupling: [p.crank, 0],
        Main: [p.crank, direction(p.crank, p.crosshead)],
        Slide: [p.crosshead, 0],
        Return: [p.crank, direction(p.crank, p.eccentric)],
        Eccentric: [p.eccentric, direction(p.eccentric, p.heel)],
        Rocker: [p.trunnion, p.rock],
        Radius: [p.die, direction(p.die, p.head)],
        Union: [p.drop, direction(p.drop, p.foot)],
        Lever: [p.foot, direction(p.foot, p.head)],
        Stem: [p.valve, 0]
    };
}
export const rest = [gear(0, 0), gear(0, 1)];
export const rig = { thomas, rest, carrying, driverY, drivingRadius, throwRadius, radiusLength, cylinderDrain };
