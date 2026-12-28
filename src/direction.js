import { pourVisible } from './water.js';
import { pickupZ } from './buffers.js';
import { camera, canvas, frame, geometry, sky, sun, mix, min, max, range, sin, smooth } from './engine.js';
import { portraitCamera } from './portrait.js';
import { exchangeIn, exchangeOut, inExchange, replyIn, replyOut, reverseAngle } from './reply.js';
import { arc, centre, valleyZ } from './curve.js';
import { frameShadows } from './shadow-culling.js';
import { expressRun, fullScenery, selectDetail } from './scene-detail.js';

export const pullingCoaches = (t) => t >= 44.41 && t < 64.25;
export const reveal = 75.2;
export const runUp = 88.1;
export const nextMorning = 113.6;
export const clockInsert = 117.47;
const backToShed = 123.16;
const stationApproach = 159.22;
// The station clock and waiting crowd interrupt the depot sequence.
export const inDepot = t => (t >= nextMorning && t < clockInsert) || (t >= backToShed && t < stationApproach);
export const waitingThomas = 203.53;
export const onSiding = (t) => t >= reveal && t < exchangeOut;
const expressEnd = 250.83;
export const wideExpress = t => t >= expressRun && t < expressEnd && canvas.width >= canvas.height;
export const crossing = 276.2;
export const chase = 280.3;
export const chaseEnd = 283.5;
export const inValley = (t) => t >= crossing && t < chaseEnd;
export const alongside = 318.4;

// Audio seconds, dolly anchor, then camera x,y,z and point of interest x,y,z,
// vertical field of view. Shot endpoints share the anchor of the first frame.
export const shots = [
    // The first windmill frame is time zero, followed by the bridge and station.
    [0, 'intro', [-145, 4.4, 0, -80, 3.8, 0, 32.6]],
    [13.84, 'intro', [-3.66, 11.76, 17.85, -2.33, 4.66, 0, 38]],
    [19.56, 'intro', [28.6, 4.95, 33, 0, 1.28, 10.85, 43], [28.6, 4.95, 33, 0, 1.16, 8.6, 30.6]],
    // Meet Thomas. Detail inserts land on wheels, funnel, boiler and dome.
    [31.64, 'T', [10, 3.71, 11, 0, 2.3, 0.42, 26], [8, 2.62, 10, 0, 2.31, 0.86, 29]],
    [35.87, 'T', [-5.81, 0.63, 1.21, 0, 0.77, 0.45, 24], [-5.75, 0.89, -0.43, 0, 0.8, -0.37, 24]],
    [37.94, 'T', [3.64, 4.89, 4.2, 0, 4.11, 2.07, 24], [3.67, 4.76, 3.81, 0, 4.14, 1.99, 23]],
    [39.86, 'T', [4.46, 5.45, 3.03, 0, 3.39, 0.68, 27], [3.65, 5.35, 1.63, 0, 4.061, 0.49, 17]],
    // Track Thomas and the coaches, then let them pass the platform camera.
    [44.41, 'T', [4.84, 3.1, 11, 0, 2.36, -0.57, 31], [3.78, 2.1, 11.06, 0, 2.41, 0, 30]],
    [54.64, 'world', [9.5, 2.95, 29, 6.7, 2.48, 17, 33], [9.5, 2.64, 29, 7.1, 2.4, 20, 34]],
    [58.04, 'T', [4, 2.4, 10, 0, 2.31, 0.31, 31], [4.27, 2.46, 8, 0, 2.57, 1.45, 33]],
    [64.25, 'T', [2.7, 3.38, 7.36, 0, 2.97, 2.66, 26], [1.35, 3.16, 6.69, 0, 2.92, 2.72, 27]],
    // See Thomas creep up from an unsuspecting engine's point of view.
    [68.62, 'world', [0, 3.22, 68, 5.6, 2.4, 52.7, 27], [0, 3.22, 68, 5.6, 2.36, 62.67, 38]],
    [reveal, 'G', [12.4, 6.46, 16.9, 0, 2.03, -0.5, 31], [8.16, 4.87, 15.44, 0, 2.25, 1.56, 29]],
    // Stay on Gordon as he drifts off, until Thomas comes up beside him.
    [80.02, 'G', [2.47, 3.4, 11.78, 0, 3.25, 5.32, 27], [0.4, 3.37, 10.42, 0, 3.29, 5.7, 32]],
    [runUp, 'G', [9.12, 4.28, 15, 2.26, 2.31, 1.62, 33], [10.23, 3.76, 14.76, 3.22, 2.37, 2.74, 33]],
    [92.36, 'G', [3.32, 1.83, 16.48, 2.52, 2.78, 5, 31.5], [2.43, 2.68, 15.85, 2.59, 2.69, 5.11, 33]],
    [94.81, 'T', [-2, 2.54, 7.44, 0, 3, 2.72, 26], [-1.51, 3.2, 7.14, 0, 3, 2.73, 27]],
    [97.42, 'G', [1.51, 3.01, 10.23, 0, 3.32, 5.67, 33], [2.11, 2.84, 10.27, 0, 3.29, 5.74, 34]],
    [99.46, 'T', [2.42, 2.56, 6.63, 0, 2.86, 2.58, 29], [7.3, 2.28, 6.6, 0, 2.28, 0.78, 36]],
    [107.09, 'G', [4.32, 2.07, 12.72, 0, 3.11, 4.5, 31], [2.12, 3, 10.72, 0, 3.29, 5.68, 31]],
    // Hold on Thomas between the doors. Reveal the turntable as he rolls out.
    [nextMorning, 'T', [0, 3.32, 8.1, 0, 2.58, 2.75, 60], [0, 3.32, 8.1, 0, 2.58, 2.75, 52.75]],
    [clockInsert, 'world', [-1, 4.36, 38, -2.51, 5, 32.15, 27]],
    // Both passengers can see the empty platform road.
    [119.49, 'world', [0.86, 2.56, 20.25, -3.49, 2.27, 14, 30], [0.08, 2.58, 19.25, -3.54, 2.24, 13.43, 31]],
    [backToShed, 'T', [1.14, 3.05, 7.54, 0, 2.99, 2.68, 28], [-1.2, 3.44, 7.52, 0, 2.91, 2.51, 29]],
    [128.36, 'T', [5.4, 3.6, 10.1, 0, 2.35, 0.94, 33], [10.8, 6.36, 10.04, 0, 1.56, 0.42, 37]],
    [131.83, 'C', [4.35, 3.86, -14, 0, 2.52, -2.79, 26], [4.43, 2.84, -11, 0, 2.64, -3.69, 26]],
    [136.36, 'T', [3.83, 2.54, 4.09, 0, 2.76, 2.34, 37], [3.63, 2.56, 3.74, 0, 2.83, 2.34, 37]],
    [139.21, 'pickup', [4.16, 1.37, 4.86, 1, 0.97, 3.34, 32], [3.38, 1.28, 4.37, 1, 0.94, 4.46, 30]],
    [142, 'C', [4.7, 2.06, -10.59, 0, 2.28, -4.75, 36], [4.19, 2.27, -10.47, 0, 2.41, -4.85, 35]],
    [145.68, 'T', [10.4, 3.46, 6.85, 0, 2.19, 1.7, 33], [8.52, 2.34, 5.57, 0, 2.26, 1.23, 33]],
    [151.62, 'T', [-4.51, 2.13, 5.12, 0, 2.45, 2.72, 32], [-3.05, 3.04, 4.64, 0, 2.89, 2.94, 34]],
    [155.94, 'C', [3.58, 3.44, 9.93, 0, 2.46, 0.68, 30], [3.98, 2.55, 7.87, 0, 2.29, 0.34, 31]],
    [stationApproach, 'T', [3.3, 3.09, 4.09, 0, 2.95, 2.25, 34], [3.55, 2.88, 4.37, 0, 2.87, 2.36, 34]],
    [162.82, 'world', [9.5, 3.4, -54, 0, 2.45, -56.6, 42], [9.4, 4.4, -53, 0, 2.9, -42.5, 36]],
    // Show the siding and the station behind him before closing on his face.
    [exchangeIn, 'G', [7.6, 4.65, 15.26, 1.15, 2.14, 2.52, 33], [1.73, 2.86, 10.89, 0.14, 3.21, 5.65, 33]],
    [replyIn, 'T', [2.67, 3.18, 4.49, 0, 2.94, 2.95, 38], [2.34, 3.01, 4.38, 0, 2.91, 2.98, 41]],
    [replyOut, 'G', [1.49, 3.01, 10.71, 0.14, 3.22, 5.64, 34], [1.96, 3, 10.9, 0.1, 3.3, 5.65, 32]],
    // Coupling, semaphore, clock and flag.
    // Cut to the tender already rolling back towards the leading coach.
    [exchangeOut, 'world', [10.23, 4.18, 29, 0, 2.12, 40.3, 43]],
    [183.48, 'world', [5.21, 1.48, 37.94, 1.04, 1.08, 37.16, 34.4], [3.4, 1.27, 35.96, 1.04, 0.99, 35.58, 30]],
    [186.83, 'G', [-3.09, 2.78, 11.34, 0, 3.16, 5.54, 33], [-2.1, 2.76, 10.87, 0, 3.24, 5.63, 33]],
    [191.87, 'world', [-7.06, 2.43, 11.53, -1.35, 2.04, 11.51, 42], [-6.57, 2.4, 12.06, -1.46, 2.36, 11.34, 34]],
    [194.9, 'world', [-3.71, 5.55, 70.6, -2.07, 6.84, 63.6, 28.5]],
    [196.69, 'world', [-2.32, 4.78, 37.5, -2.51, 5, 32.15, 24]],
    [198.56, 'world', [-2.13, 2.56, 45.42, -3.27, 2.45, 40.49, 36], [-1.97, 2.44, 45.16, -3.21, 2.59, 40.49, 36]],
    // Leave room under the beam and ahead of the cylinders for the drain jets.
    [200.86, 'G', [8.41, 1.56, 13.42, -0.52, 2.14, 4.12, 31.5], [7.15, 1.95, 13.89, -0.6, 2.12, 4.02, 31.9]],
    [waitingThomas, 'T', [4.57, 4.04, 5.3, 0, 2.26, 0.55, 41], [4.44, 3.72, 4.89, 0, 2.3, 0.82, 43]],
    // The narrator describes the usual routine. Thomas looks down the line
    // and waits, still attached to the coaches on this particular morning.
    [208.1, 'T', [3.58, 2.49, 4.13, 0, 2.94, 2.52, 31], [3.1, 2.88, 3.91, 0, 2.98, 2.6, 32]],
    [210.62, 'T', [5.08, 3.9, -7.76, 0, 2.62, 2.63, 34], [7.2, 6.42, -12.02, 0, 2.22, 5.88, 32]],
    [215.51, 'T', [3.21, 2.78, 3.76, 0, 2.9, 2.55, 34]],
    [218.38, 'G', [-3.4, 2.6, 11.45, 0, 3.17, 5.38, 32], [-2.2, 2.73, 10.68, 0, 3.22, 5.68, 33]],
    [220.78, 'T', [3.13, 1.03, 3.95, 0, 1.013, 3.85, 29], [3.05, 1.1, 3.93, 0, 1.15, 3.82, 31]],
    [224.11, 'G', [7.08, 1.29, 1.49, 0, 1.06, 0.36, 38], [7.28, 1.04, 2.04, 0, 1.04, 1.31, 31]],
    [229.5, 'G', [6.46, 4.12, 16, 0, 2.21, -0.74, 29], [8.46, 3.44, 14.77, 0, 2.55, 0.84, 30]],
    [233.02, 'G', [3.62, 2.89, 11.87, 0, 3.24, 5.57, 28], [2.08, 3.21, 10.47, 0, 3.25, 5.77, 32]],
    [239.53, 'T', [6.19, 2.06, 5.27, 0, 2.1, 2.4, 36], [2.93, 2.95, 4.6, 0, 2.91, 2.97, 34]],
    // Express run.
    [expressRun, 'G', [9.1, 6.7, 21, 0, 2.15, -3, 26], [8.62, 4.07, 16, 0, 2.27, -1, 29]],
    [expressEnd, 'T', [6.83, 1.21, -6.29, 0, 2.18, 1.45, 33], [5.64, 1.72, 0.39, 0, 2.13, 0.91, 42]],
    [254.42, 'T', [5.36, 1.07, 3.84, 0, 1.31, 0.28, 26], [5.53, 0.81, 1.71, 0, 0.89, 0.36, 24]],
    [257.3, 'T', [3.71, 3.14, 4.85, 0, 2.91, 2.84, 32], [2.38, 2.67, 4.43, 0, 2.89, 2.98, 41]],
    [262.25, 'G', [3.77, 2.3, 12.3, 0, 3.01, 5.22, 30], [1.88, 2.82, 11.27, 0, 3.27, 5.76, 31]],
    [267.12, 'G', [7.68, 1.54, 9.2, 0, 2.19, 2.37, 33], [7.72, 1.3, 3.03, 0, 2.24, 0.39, 36]],
    [268.87, 'G', [-3.6, 2.89, 11.69, 0, 3.21, 5.59, 29], [-1.57, 2.65, 10.81, 0, 3.2, 5.72, 34]],
    [271.38, 'world', [6.21, 1.39, 692, 0, 2.97, 660, 22], [6.21, 1.39, 692, 0, 2.36, 684, 35]],
    [273.95, 'C', [8.7, 3.8, 28, 0, 2.24, 12, 25], [8.32, 2.15, 11.23, 0, 2.31, 5.52, 24]],
    // Let the entire express cross the skyline. Pick up Thomas on the
    // same curve as the last coach leaves the viaduct.
    [crossing, 'valley', [73, -4.5, 26, 6, -4.9, -42, 34], [77, 3.5, 8, 4, -5.8, 43, 36]],
    [chase, 'bend', [10.5, 23, -25, 3, 1.85, 13, 49], [10, 10, -16, 1, 1.42, 9.5, 40]],
    [chaseEnd, 'T', [5.75, 3.61, 5.31, 0, 2.59, 1.29, 36], [4.29, 2.66, 4.02, 0, 2.77, 1.97, 37]],
    [286.98, 'T', [4.97, 1.42, 1.91, 0, 0.91, 0, 26], [4.49, 0.74, -0.23, 0, 0.86, -0.82, 25]],
    [289.91, 'world', [7.68, 2.01, 1050, 0, 2.43, 1026, 24], [7.68, 2.01, 1050, 0, 2.67, 1059, 36]],
    // Track past the running gear into a close-up as his breath runs out.
    [291.52, 'T', [6.51, 1.78, 5.48, 0, 2.16, 2.28, 35], [3.09, 3.02, 4.65, 0, 2.92, 3.05, 33]],
    [298.59, 'T', [-3.94, 2.16, 4.89, 0, 2.57, 2.73, 32], [-2.52, 2.73, 4.4, 0, 2.89, 3, 40]],
    [303.12, 'T', [7.16, 3.78, 6.53, 0, 2.42, 0.663, 35], [6.11, 2.97, 5.07, 0, 2.35, 1.37, 38]],
    [
        305.72,
        'world',
        [-0.46, 2.57, 1232.26, -3.37, 2.62, 1232.31, 39],
        [-0.7, 2.54, 1232.54, -3.35, 2.67, 1232.32, 38]
    ],
    [307.48, 'T', [4.47, 2.54, 5.12, 0, 2.59, 2.73, 33], [2.48, 3.07, 4.41, 0, 2.89, 3.04, 39]],
    [314.16, 'world', [6.53, 2.24, 1234.3, 0, 1.81, 1232.83, 37], [7.6, 3, 1233.8, 0, 2, 1230.7, 39]],
    // See Thomas take the diverging road. Cut on the pause after
    // “out of the way” and hold still for Thomas's stop and Gordon's start.
    [315.22, 'world', [15, 14, 1223, 0, 1.3, 1218, 46], [16, 13, 1239, 3.6, 1.3, 1232, 46]],
    [alongside, 'world', [3.35, 3.15, 1307.1, 3.08, 2.52, 1292.7, 29]],
    [322.64, 'G', [1.73, 2.48, 11.44, 0, 3.09, 5.02, 32], [1.09, 3.16, 10.62, 0, 3.25, 5.63, 31]],
    [328.21, 'T', [-1.84, 3.45, 7.57, 0, 2.94, 2.62, 27], [-0.18, 2.93, 7.41, 0, 2.92, 2.66, 29]],
    [332.24, 'T', [3.15, 2.12, 11.64, 0, 2.43, 0.47, 31], [3.57, 3.25, 10.97, -0.45, 2.47, 0.65, 32]],
    [338.52, 'T', [-5.64, 5.53, 10.37, -1.4, 2.78, 1.45, 31], [-7.19, 5.31, 7.22, -1.49, 3, 1.28, 37]],
    [341.46, 'T', [-3.22, 5.17, 4.14, -1.11, 3.71, 1.16, 26], [-3.06, 4.65, 3.87, -1.11, 3.65, 1.17, 24]],
    [346.47, 'T', [0.62, 2.89, 7.7, 0, 2.95, 2.76, 26], [1.52, 3.22, 7.81, 0, 2.92, 2.68, 27]],
    [350.71, 'T', [5.46, 3.48, 9.41, 0, 2.38, 1, 33], [9.94, 4.74, 13, -1, 2.08, 0, 31]]
];
// All three title shots use the same track outside the main railway.
export const opening = { track: -600, millAzimuth: -138, bridge: shots[1][0], station: shots[2][0], end: shots[3][0] };
const cover = [-1, 'pair', [9, 4.12, 21.5, -5.39, 2.51, 1.3, 29.3]];
const morning = sky.azimuth;
const clouds = sky.cloudCoverage;

// A small orbit around the subject gives foreground and background different
// travel, without changing focus or zoom. Allow less room by the canopy posts,
// clock, buffer faces and the water crane.
const clearance = new Map([
    [opening.bridge, 0.35],
    [54.64, 0.71],
    [nextMorning, 0.55],
    [clockInsert, 0.44],
    [119.49, 0.32],
    [139.21, 0.55],
    [exchangeOut, 0.65],
    [183.48, 0.55],
    [191.87, 0.32],
    [196.69, 0.44],
    [198.56, 0.58],
    [210.62, 0.65],
    [220.78, 0.55],
    [338.52, 0.64],
    [341.46, 0.55]
]);
function shotPose(t, p, i) {
    const [start, anchor, a, b = a] = shots[i] ?? cover;
    const end = shots[i + 1]?.[0] ?? 357.29;
    const u = (t - start) / (end - start);
    const { x, z, gx, gz, cx, cz } = p;
    const bend = anchor === 'bend' && arc(z - centre);
    const [ox, oz] = {
        pair: [(x + gx) / 2, (z + gz) / 2],
        T: [x, z], G: [gx, gz], C: [cx, cz],
        valley: [0, valleyZ], bend: bend && [bend.x, bend.z + valleyZ],
        world: [0, 0], intro: [0, opening.track], pickup: [0, pickupZ]
    }[anchor];
    let move = mix(u, smooth(u), 0.42);
    if (start === crossing) move = u;
    if (start === nextMorning) move = smooth(u);
    if (start === opening.station) move = range(t, 21.2, 27.1);
    if (start === 39.86) move = range(t, 40.69, 43.89);
    if (start === 68.62) move = range(t, 68.62, 73.96);
    if (start === 99.46) move = .13 * move + .87 * range(t, 102.19, 107.09);
    if (start === exchangeIn) move = 0.09 * move + 0.91 * range(t, exchangeIn, 169.2);
    if (start === 183.48) move = range(t, 183.48, 186.15);
    if (start === 315.22) move = Math.pow(max(0, (t - 317.1) / (end - 317.1)), 1.65);
    const portrait = portraitCamera(start, move, canvas.width / canvas.height);
    const shot = portrait ?? a.map((v, k) => mix(v, b[k], move));
    if (bend) {
        const c = Math.cos(bend.yaw), s = sin(bend.yaw);
        for (const i of [0, 3]) {
            const x = shot[i], z = shot[i + 2];
            shot[i] = c * x + s * z;
            shot[i + 2] = c * z - s * x;
        }
    }
    return { ox, oz, shot, start, anchor, portrait };
}

export const threeLods = new URLSearchParams(location.search).has('threeLods');

// These side views span several axles, but the rims and rods fill the frame.
const runningGearInserts = new Set([224.11, expressEnd, 267.12]);

// Hold the finest detail needed anywhere in the take, including its last
// frame. Sampling the authored paths also makes seeking independent of
// playback history. Re-evaluate when the story library joins the intro.
let lastShot, lastCount, lastAspect;
export let distantExpress = false;
export function vehicleDetail(t, positions) {
    const i = shots.findLastIndex(([time]) => t >= time);
    const { vehicles } = geometry;
    const aspect = canvas.width / canvas.height;
    if (i === lastShot && vehicles.length === lastCount && aspect === lastAspect) return;
    lastAspect = aspect;
    lastShot = i;
    lastCount = vehicles.length;
    // Both cameras stay ahead of Gordon on the non-platform side. Hold
    // the same detail and visibility decisions through the whole shot.
    distantExpress = !fullScenery && shots[i]?.[0] === expressRun;
    for (const vehicle of vehicles) {
        vehicle.level = vehicle.shadowLevel = i < 0 ? 0 : 3;
    }
    if (i < 0) {
        selectDetail(-1);
        return;
    }
    const start = shots[i][0];
    const runningGear = runningGearInserts.has(start);
    const duration = (shots[i + 1]?.[0] ?? 357.29) - start;
    const steps = Math.ceil(duration * 4);
    const path = { left: Infinity, right: -Infinity, back: Infinity, front: -Infinity, span: Infinity };
    for (let n = 0; n <= steps; n++) {
        const time = start + (duration - 0.0001) * n / steps;
        const p = positions(time);
        const { ox, oz, shot: [dx, h, dz, tx, y, tz, fov] } = shotPose(time, p, i);
        // Project the nearest surface into the frame, allowing 2 m for
        // parallax. The bounding sphere of a long vehicle can surround the
        // camera even in a wide view. Use the framing at the point of
        // interest to separate close-ups from ordinary near shots.
        const span = 2 * Math.tan(fov * Math.PI / 360);
        path.left = min(path.left, ox + dx);
        path.right = max(path.right, ox + dx);
        path.back = min(path.back, oz + dz);
        path.front = max(path.front, oz + dz);
        path.span = min(path.span, span);
        const focusHeight = span * Math.hypot(dx - tx, h - y, dz - tz);
        const closeUp = focusHeight < 3.5 || runningGear;
        for (const vehicle of vehicles) {
            if (vehicle.level === 0) continue;
            const [x, z] = vehicle.locate(time, p);
            const distance = Math.hypot(x - ox - dx, 2 - h, z - oz - dz) - vehicle.radius - 2;
            const height = span * distance;
            const near = threeLods || (height < 3.5 && closeUp) ? 0 : 1;
            // The trailing train is defocused. Keep the nearest coach's
            // roof vents in the wide master and leave Gordon unchanged.
            const trailing = distantExpress && (vehicle.name === 'Coach' || vehicle.name === 'T');
            const level = height < 12 ? near : height < (trailing ? 20 : 52) ? 2 : 3;
            vehicle.level = min(vehicle.level, level);
            // Use the medium silhouette for nearby shadows, including the
            // first part of the medium colour range. Keep both splits alike.
            if (height < 20) vehicle.shadowLevel = 2;
        }
    }
    // Keep the lettering and window trim on the opening's signal box.
    selectDetail(start, start < opening.end ? null : path, aspect);
}

export function direct(t, p, view) {
    const i = shots.findLastIndex(([time]) => t >= time);
    const { ox, oz, shot, start, anchor, portrait } = shotPose(t, p, i);
    const [dx, h, dz, tx, y, tz, fov] = shot;
    const jump = range(t, 73.94, 74.12) - range(t, 74.12, 74.46);
    const jolt = 0.31 * jump + sin(21 * (t - 140.98)) * 0.033 * range(t, 140.91, 141.12) * (1 - range(t, 141, 141.69));
    const distance = Math.hypot(dx - tx, h - y, dz - tz);
    const besideCoach = reverseAngle(t);
    if (view?.x || view?.y) {
        const scale = (portrait ? .48 : besideCoach ? .34 : clearance.get(start) ?? 1) * min(1, fov / 30, 13 / distance);
        const yaw = Math.atan2(dx - tx, dz - tz) + view.x * scale * 0.099;
        const pitch = Math.asin((h - y) / distance) + view.y * scale * 0.042;
        const radius = Math.cos(pitch) * distance;
        camera.setPosition(
            ox + tx + radius * sin(yaw),
            y + distance * sin(pitch) + jolt,
            oz + tz + radius * Math.cos(yaw)
        );
    } else {
        camera.setPosition(ox + dx, h + jolt, oz + dz);
    }
    camera.lookAt(ox + tx, y, oz + tz);
    camera.camera.fov = fov;
    // At macro scale even a small depth error can blur the steel rims or
    // dome against the background. Change detail only at a cut.
    geometry.fullDepth = (start >= 35.87 && start < 44.41) || start === 254.42 || start === 286.98 || start === 341.46;
    camera.camera.farClip = inValley(t) ? 425 : 212;
    // Reserve precision for painted trim in wider shots, while allowing
    // close-ups of the crosshead, clock and buffer beams.
    // The boarding camera looks just past the nearest canopy column.
    // Include the corner of the coach in the foreground on Thomas's close-ups.
    camera.camera.nearClip = besideCoach ? 0.32 : start === 191.87 ? 1.64 : max(0.85, min(2.4, distance * 0.14));
    frame.dof.focusDistance = distance * 0.94;
    frame.dof.focusRange = inValley(t) ? 92 : anchor === 'intro' ? (start === 0 ? 205 : 68) : max(2.5, distance * 0.48);
    if (start === exchangeOut) frame.dof.focusRange = 24;
    if (portrait && start === runUp) {
        // Keep Thomas readable on the approach behind the sleeping Gordon.
        frame.dof.focusRange += 19 * (1 - range(t, runUp, 92.36));
    }
    // Set the key light before CameraFrame updates the sky and shadow map.
    sky.azimuth = inValley(t) ? 58 : t >= 0 && t < opening.end ? (t < opening.bridge ? opening.millAzimuth : 53) : morning;
    sky.cloudCoverage = inValley(t) ? 0.31 : clouds;
    // Keep the canopy bars from obscuring the expressions on both engines.
    sun.light.shadowIntensity = besideCoach ? 0.36 : inExchange(t) ? 0.39 : 1;
    // Each orientation has a different set of visible shadow receivers.
    frameShadows(sun.light, start, ox, oz, canvas.width / canvas.height);
    sky.shot = start;
    sky.seconds = Math.max(0, t);
    frame.rendering.sceneColorMap = pourVisible(t);
    frame.update();
    return camera.getPosition().z;
}
