import { permanentWay } from './ballast.js';
import { instanceScenery } from './instancing.js';
import { titleSets } from './opening.js';
import { behindPlatform, knapford, platformFence, wayside } from './platforms.js';
import { chase, chaseEnd, onSiding } from './direction.js';
import { pasture, verges } from './grass.js';
import { sway, weather } from './weather.js';
import { gulls } from './gulls.js';
import { luggageBarrow } from './porter.js';
import { spoutZ, waterStop } from './water.js';
import { arrivals, figure, waitingPose } from './boarding.js';
import { contact } from './actors.js';
import { shedZ } from './buffers.js';
import { branchX, pointsZ, turnoutZ, railX, sidingEnd, sidingX, clearTime, forwardTime } from './siding.js';
import {
    app,
    node,
    draw,
    part,
    matte,
    Batch,
    paint,
    texture,
    random,
    withSeed,
    PI,
    cos,
    sin,
    abs,
    floor,
    range
} from './engine.js';

const grass = pasture();
// Longitudinal grain follows the timber across the gauge. The track mesh
// has UVs in four-metre repeats, so neighbouring sleepers sample other rows.
const timber = paint({
    diffuseMap: texture(512, (g, size) => {
        const pixels = g.createImageData(size, size);
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
                const phase = (2 * PI * x) / size;
                const fibre = y + 1.6 * sin(phase + y * 0.13) + 0.68 * cos(phase * 5 + y * 0.04);
                const noise = sin(x * 21.789 + y * 73.35) * 43758.52;
                const c =
                    203 +
                    16 * sin(fibre * 1.77) +
                    13 * cos(fibre * 0.41) +
                    19 * (noise - floor(noise)) -
                    34 * Math.pow(abs(sin(fibre * 0.364 + phase)), 34);
                pixels.data.set([c, c, c, 255], 4 * (x + y * size));
            }
        g.putImageData(pixels, 0, 0);
    }),
    gloss: 0.14
});
const polished = paint({ gloss: 0.58, metalness: 0.48 });
const leaf = sway(paint({ gloss: 0.08 }));
const brights = [0xe6b64e, 0xfffcde, 0xd97545, 0xf6d973];
const foliage = [0x658442, 0x537446, 0x9ca84d, 0x748e39, 0x46744c, 0x77994a];
// Signed separation of the two roads, negative for a trailing turnout.
function tracks(turnout = 0, facing = false) {
    const along = (z) => turnoutZ + Math.sign(turnout) * z;
    const b = new Batch(),
        r = new Batch();
    for (let i = 0; i < 40; i++) {
        const z = i * 0.8 - 15.6;
        // Extend the main sleepers at the switch instead of laying a
        // second set over them. The curved road has its own chairs.
        const centre = turnout ? branchX(along(z), abs(turnout)) : 0;
        const width = turnout ? Math.min(centre, 3.319) : 3.319;
        b.box(
            0.028 * sin(i * 2.35) + centre + (3.319 - width) / 2,
            -0.226,
            z,
            width,
            0.144,
            0.303,
            [0x775e50, 0x71564c, 0x785f54, 0x67554a, 0x80675a][i % 5]
        );
        for (const s of [-1, 1]) {
            const x = turnout ? railX(s * 1.065, along(z), abs(turnout)) : s * 1.065;
            if (turnout && abs(abs(x) - 1.065) < 0.4) continue;
            b.box(x, -0.145, z, 0.377, 0.055, 0.207, 0x493933);
            b.box(x + s * 0.141, -0.102, z, 0.056, 0.076, 0.08, 0x63554c);
            b.box(x - s * 0.136, -0.109, z, 0.062, 0.053, 0.08, 0x766559);
        }
    }
    const length = turnout || facing ? 0.5 : 32;
    for (let z = -16 + length / 2; z < 16; z += length) {
        const tieStart = b.p.length;
        const railStart = r.p.length;
        for (const s of [-1, 1]) {
            // The two inner rails here are the movable switch blades.
            if (facing && z < -12 && s === (turnout ? -1 : 1)) continue;
            b.box(s * 1.065, -0.096, z, 0.098, 0.127, length, 0x594740);
            r.box(s * 1.065, -0.031, z, 0.126, 0.062, length, 0xb7b6ac);
        }
        if (turnout) {
            for (const [batch, first] of [[b, tieStart], [r, railStart]]) {
                for (let i = first; i < batch.p.length; i += 3) {
                    const depth = batch.p[i + 2];
                    batch.p[i] = railX(batch.p[i], along(depth), abs(turnout));
                    // Set the crossing a few millimetres below the running rail.
                    batch.p[i + 1] -= 0.006 * range(depth * Math.sign(turnout), 4, 0);
                }
            }
        }
    }
    return [b.mesh(), r.mesh()];
}

function waterPoints(parent) {
    // Pivot both tapered blades about their heels four metres from the toe.
    const blades = new Batch();
    for (let z = -3.75; z < 0; z += 0.5) {
        for (const side of [-1, 1]) {
            const first = blades.p.length;
            blades.box(0, -0.091, z, 0.094, 0.119, 0.5, 0x594740);
            blades.box(0, -0.031, z, 0.126, 0.062, 0.5, 0xb7b6ac);
            for (let i = first; i < blades.p.length; i += 3) {
                const d = 4 + blades.p[i + 2];
                const taper = range(d, 2.8, 0);
                const x = side === 1 ? 1.065 : railX(-1.065, pointsZ + d);
                blades.p[i] = x + blades.p[i] * (1 - 0.85 * taper) - side * 0.165 * taper;
            }
        }
    }
    blades.box(1.09, -0.1, -3.2, 4.65, 0.058, 0.089, 0x433e38);
    const rails = draw('Switch blades', blades.mesh(), polished, parent, 0, 0, pointsZ + 4, false);
    const stand = new Batch();
    stand.box(3.21, -0.11, pointsZ + 0.8, 1.44, 0.46, 0.55, 0x393834);
    stand.box(3.21, 0.21, pointsZ + 0.8, 0.29, 0.38, 0.34, 0x28272a);
    stand.add(parent);
    const handle = new Batch();
    handle.box(0, 0.56, 0, 0.081, 1.26, 0.09, 0x29272b);
    handle.box(0, 0.83, 0, 0.38, 0.38, 0.22, 0xbe3422);
    handle.box(0, 0.83, 0, 0.39, 0.11, 0.23, 0xfff3d9);
    const lever = draw('Points lever', handle.mesh(), matte, parent, 3.21, 0.32, pointsZ + 0.8);
    return (t) => {
        const thrown = range(t, clearTime + 0.04, forwardTime - 0.04) - range(t, 319.2, 319.5);
        rails.setLocalEulerAngles(0, 2.5 * (thrown - 0.5), 0);
        lever.setLocalEulerAngles(0, 0, -52 + 104 * thrown);
    };
}
const treeTypes = [];
function makeTree(type) {
    const m = new Batch();
    const h = random(3, 5);
    m.box(0, h * 0.45, 0, 0.44, h, 0.481, 0x554331);
    for (let j = 0; j < 20; j++) {
        const a = j * 2.39,
            y = j * 0.146;
        const radius = (1 - j / 21) * 2.657;
        const x = cos(a) * radius,
            z = sin(a) * radius;
        const colour = foliage[(type + (j % 3 === 0 ? 1 : 0)) % 6];
        m.blob(x, h + y, z, random(1.4, 2.1), random(1.53, 2.484), 1.83, colour, 0.25, 6, 9, 0.284);
        for (let i = 0; i < 5; i++) {
            const angle = random(0, PI * 2);
            m.blob(
                x + 1.505 * sin(angle),
                h + y + random(-0.83, 1.64),
                z + 1.55 * cos(angle),
                0.78,
                0.877,
                0.784,
                colour,
                0.34,
                4,
                6,
                0.22
            );
        }
    }
    return m.mesh();
}
function fence(style) {
    const m = new Batch();
    const c = style ? 0xe8e0cd : 0x806344;
    for (let i = 0; i < 4; i++) {
        m.box(0, 0.429, i * 2 - 3.93, 0.157, 1.513, 0.133, c);
        if (style) for (let k = 1; k < 8; k++) m.box(0, 0.394, i * 2 - 3.93 + k * 0.25, 0.095, 1.404, 0.141, c);
    }
    for (let y of [0.133, 0.756]) m.box(0.052, y, 0, 0.091, 0.109, 8, c);
    return m.mesh();
}
function bank() {
    const m = new Batch();
    for (let j = 0; j < 34; j++) {
        const z = random(-8, 8),
            x = random(-0.72, 0.72);
        m.blob(x, random(-0.24, 0.434), z, 1.208, random(0.735, 1.545), 1.77, foliage[j % 6], 0.313, 4, 7, 0.25);
    }
    for (let j = 0; j < 68; j++)
        m.blob(random(-1.6, 1.6), random(0.5, 1.38), random(-8, 8), 0.065, 0.071, 0.061, brights[j % 4], 0.17, 3, 4);
    return m.mesh();
}
function telegraph() {
    const b = new Batch();
    b.box(0, 3.017, 0, 0.18, 6.953, 0.191, 0x594536);
    for (let y of [5.172, 5.63, 6.088]) {
        b.box(0, y, 0, 1.743, 0.114, 0.131, 0x554539);
        for (const x of [-0.721, -0.396, 0.396, 0.721]) b.box(x, y + 0.133, 0, 0.115, 0.166, 0.117, 0xe7dcb6);
    }
    return b.mesh();
}
export function buildRailway() {
    const breeze = weather();
    const [ties, steel] = tracks(),
        hedge = bank();
    for (let i = 0; i < 6; i++) treeTypes.push(makeTree(i));
    const ballast = permanentWay();
    // Keep the original trees and reeds when the title sets are built
    // before the route. Neither layout depends on download timing.
    const titles = withSeed(3099733278, () => titleSets({ ties, steel, polished, timber, grass, leaf, treeTypes, ballast }));
    instanceScenery();
    let visible, stations;
    async function addStory() {
        visible = await countryside(ties, steel, hedge, ballast);
        stations = buildStations();
        instanceScenery();
    }
    function animate(t, z) {
        titles(t);
        const time = breeze(t);
        visible?.(z, t >= chase && t < chaseEnd);
        stations?.(t, z, time);
    }
    return { animate, addStory };
}

async function countryside(ties, steel, hedge, ballast) {
    const main = tracks(0, true);
    const pole = telegraph(), railing = fence(0), white = fence(1);
    const field = new Batch();
    const plantGrass = await verges();
    field.box(0, -0.599, 0, 350, 0.466, 32, 0xffffff);
    const land = field.mesh();
    const tiles = [];
    let started = performance.now();
    for (let z = -144; z < 1500; z += 32) {
        // Share the main thread with the opening animation on slower devices.
        if (performance.now() - started > 5) {
            await new Promise(requestAnimationFrame);
            started = performance.now();
        }
        const tile = node('Lineside ' + z, app.root, 0, 0, z);
        const town = z < 144 || z > 1190;
        const yard = z <= -80 || (z >= 80 && z <= 112);
        // The second country road merges before the station throat.
        // Keep the main line straight throughout, including the platform.
        const mergeZ = turnoutZ - 96;
        const waterRoad = z > pointsZ && z < sidingEnd;
        const turnout = z === mergeZ ? -5.6 : z === turnoutZ ? sidingX : 0;
        const roads = yard ? [-5.6, 0, 5.6] : z < mergeZ ? [0, 5.6] : waterRoad && !turnout ? [0, sidingX] : [0];
        const detail = node('Near track', tile);
        tiles.push({ tile, detail, z });
        // Extend the three roads into the sheds, keeping the seeded
        // landscape on the existing tiles in the same order.
        const sections = z === -144 ? [-32, 0] : [0];
        for (const dz of sections) {
            draw('Grass', land, grass, tile, 0, 0, dz, false);
            for (const x of roads) {
                const offset = dz + (x < 0 ? -3.2 * Math.sign(z) : 0);
                ballast(tile, detail, x, offset);
                draw('Sleepers', z === turnoutZ ? main[0] : ties, timber, tile, x, 0, offset, false);
                draw('Rails', z === turnoutZ ? main[1] : steel, polished, tile, x, 0, offset, false);
            }
        }
        if (turnout) {
            const [sleepers, rails] = tracks(turnout, z === turnoutZ);
            ballast(tile, detail, 0, 0, turnout);
            draw('Sleepers', sleepers, timber, tile, 0, 0, 0, false);
            draw('Rails', rails, polished, tile, 0, 0, 0, false);
        }
        plantGrass(detail, town, yard, turnout ? abs(turnout) : roads.at(-1), !!turnout);
        const hills = new Batch();
        const bushes = new Batch();
        for (const s of [-1, 1]) {
            const edge = (town ? 12.4 : 5.76) * s + 2.8;
            const behindHall = s < 0 && z + 16 >= wayside.wall[0] && z - 16 <= wayside.wall[1];
            for (let j = 0; j < 3; j++) {
                hills.blob(
                    s * random(67, 109),
                    -6,
                    random(-16, 16),
                    random(31, 50),
                    random(18, 36),
                    random(31, 62),
                    [0xedf2e5, 0xf6fdea, 0xc3e6ee][j],
                    0.084,
                    8,
                    14
                );
            }
            for (const dz of sections) {
                for (let j = 0; j < 4; j++) {
                    const offset = dz + j * 8 - 12;
                    if (!behindPlatform(s, z + offset))
                        draw('Fence', town ? white : railing, matte, tile, edge, 0, offset);
                }
                if (dz < 0) {
                    for (const offset of [-8, 8]) draw('Hedge', hedge, leaf, tile, edge + 2.041 * s, 0, dz + offset);
                    for (let j = 0; j < 4; j++) {
                        const tree = draw('Elm', treeTypes[j], leaf, tile, edge + (6 + j % 2 * 4) * s, -0.32, dz + 7 * j - 13);
                        const r = 0.79 + 0.27 * (j % 3);
                        tree.setLocalScale(r, r, r);
                    }
                }
            }
            for (let j = 0; j < 2; j++) {
                if (!town || z > 38) draw('Hedge', hedge, leaf, tile, behindHall ? -16.8 : edge + 2.041 * s, 0, j * 16 - 8);
                const x = town ? s * random(16, 28) - (behindHall ? 4 : 0) : edge + s * random(9, 17);
                const tree = draw(
                    'Elm',
                    treeTypes[floor(random(0, 6))],
                    leaf,
                    tile,
                    x,
                    -0.32,
                    j * 16 + random(-12, -4)
                );
                const r = random(0.574, 1.144);
                tree.setLocalScale(r, r * random(0.861, 1.381), r);
            }
            if (town || random() < 0.48) {
                const house = part('House', tile, s * random(18, 33) + 2.8, -0.348, random(-12, 12), 90 * s);
                if (behindHall) house.translate(-6, 0, 0);
                const f = random(0.7, 1.237);
                house.setLocalScale(f, f, f);
            }
            for (let j = 0; j < 5; j++)
                bushes.blob(
                    s * random(26, 42),
                    -0.45,
                    random(-16, 16),
                    5.87,
                    random(3.043, 8.094),
                    6.95,
                    foliage[j],
                    0.227,
                    5,
                    9
                );
        }
        if ((!town || z > 41) && (z + 9 < wayside.wall[0] || z + 9 > wayside.wall[1]))
            draw('Post', pole, matte, tile, town ? -8.77 : -3.79, 0, 9);
        hills.add(tile, grass, false);
        bushes.add(tile, leaf, false);
    }
    return (depth, longView) => {
        // Along the express the camera travels from z=699 to 829 looking
        // ahead. Keep the same distant silhouettes against the bright sky
        // from cut to cut. Near grass and stones still follow the camera.
        for (const { tile, detail, z } of tiles) {
            tile.enabled = longView ? z >= 656 && z <= 1072 : abs(z - depth) < 203;
            detail.enabled = abs(z - depth) < 52;
        }
    };
}

// The three onlookers stay in place before and after the reaction shot.
// Each rocks about the hips, with a different rhythm for the head and arms.
function platformReaction(country) {
    const trio = [
        ['Clerk', -3.48, 1231.25, 79, 1.055],
        ['Visitor', -3.23, 1232.33, 99, 0.958],
        ['Porter', -3.39, 1233.36, 114, 1.018]
    ].map(([name, x, z, yaw, scale], i) => {
        const anchor = node('Onlooker', country, x, 1.091, z);
        anchor.setLocalEulerAngles(0, yaw, 0);
        anchor.setLocalScale(scale, scale, scale);
        contact(anchor, 0, 0.81, 0.62, 0.005);
        const { body, limbs } = figure(name, anchor, 0, 0, 0, 0);
        const head = part(name + 'Head', body);
        const smile = part(name + 'Smile', head, 0, -1.539, 0);
        const delay = [0.13, 0, 0.24][i];
        return (t) => {
            const u = t - 305.67 - delay;
            const laugh = range(u, 0, 0.27) - range(u, 1.55, 2.24);
            const beat = sin((15.2 + i * 1.53) * u + 0.5 * i);
            const lift = sin(5.3 * u + i * 2);
            const lean = (5 + beat * 4.3 + lift * 6) * laugh;
            const rad = (lean * PI) / 180;
            body.setLocalPosition(0, 0.845 * (1 - cos(rad)), -0.845 * sin(rad));
            body.setLocalEulerAngles(lean, 0, 0);
            head.setLocalEulerAngles(
                (-12 + beat * 8.6 - lift * 7) * laugh,
                (i - 1) * lift * 11 * laugh,
                (-5 + i * 4 + lift * 3) * laugh
            );
            smile.setLocalScale(1, 0.17 + laugh * (0.73 + 0.26 * beat), 1);
            for (const { leg, arm, sign } of limbs) {
                leg.setLocalEulerAngles(-lean, 0, 0);
                const raised = (i === 1 && sign === 1) || (i === 2 && sign === -1);
                const swing = raised ? -116 + 13 * beat : -23 + 9 * beat;
                arm.setLocalEulerAngles(swing * laugh, 0, sign * (raised ? 14 : -9) * laugh);
            }
        };
    });
    return (t) => {
        for (const pose of trio) pose(t);
    };
}

function buildStations() {
    for (const z of [661, 1033]) part('Bridge', app.root, 2.8, -0.25, z);
    const sails = [186, 725].map((z) => {
        const mill = node('Mill', app.root, -20, 0, z);
        mill.setLocalEulerAngles(0, 68, 0);
        part('Mill', mill);
        return part('Sails', mill);
    });
    const town = node('Knapford');
    const country = node('Wayside station');
    for (const platform of knapford) platformFence(town, platform);
    part('Sign', town, 10.05, 1.091, -28, -90);
    part('Sign', town, -4.96, 1.091, 46.56, 90);
    for (let z = -48; z <= 48; z += 8) {
        part('Station', town, 2.8, 0, z);
        if (z < 48) part('BayBraces', town, 2.8, 0, z);
    }
    for (const s of [-1, 1]) {
        for (const end of [-1, 1]) {
            part('Ramp', town, 2.8 + s * 4.6485, 0, end * 52).setLocalScale(s, 1, end);
        }
    }
    // Each bay fits inside its track spacing, including its roof overhang.
    for (const x of [-5.6, 0, 5.6]) part('Shed', town, x, -0.2, shedZ).setLocalScale(0.73, 1, 1);
    for (const z of [-38, -13, 15, 37]) {
        part('Bench', town, -5.48, 1.098, z, 90);
        part('Bench', town, 10.43, 1.098, z, -90);
    }
    // The boarding parties live with their assigned coach doors.
    // People seeing them off stay clear of all the door swings.
    const waiting = [];
    for (const z of [-3.85, 2.44, 8.19, 17.68, 23.88, 31.52]) {
        const person = figure('Man', town, 10.82, 1.091, z, -79 + 16 * sin(z));
        waiting.push({ body: person.body, pose: waitingPose(person, z) });
    }
    for (const z of [-5.47, 21.65, 36.92]) part('Driver', town, -4.88, 1.091, z, 95);
    part('Driver', town, -2.77, 1.091, -40, 71);
    // Keep the entire sweep, including the cloth, inside the platform.
    const guard = part('Guard', town, -3.91, 1.091, 40.5, 14);
    contact(guard, 0.046, 0.77, 0.55, 0.004);
    const flag = part('Flag', guard);
    part('Clock', town, -2.51, 5, 32.15);
    const hour = part('Hour', town, -2.51, 5, 32.15);
    const minute = part('Minute', town, -2.51, 5, 32.15);
    // Beyond the ramp, between the express road and the goods siding.
    // Mirror the whole mechanism so the blade lowers towards the express.
    const starter = node('Knapford starter', town, -2.8, -0.366, 63.6);
    starter.setLocalScale(-1, 1, 1);
    const post = part('Signal', starter);
    const arm = part('Arm', starter);
    // Raise the pivot with the post to clear Gordon's cab, keeping the
    // blade and spectacle lenses rigid throughout the swing.
    post.setLocalScale(1, 1.2, 1);
    const pivot = arm.getLocalPosition();
    arm.setLocalPosition(pivot.x, pivot.y * post.getLocalScale().y, pivot.z);
    part('SignalBox', town, -13.6, -0.321, 61);
    part('SignalBox', town, 17.803, -0.321, 72);
    for (let i = 0; i < 3; i++) {
        const cabin = part('House', town, 19.1, -0.285, -28 + 21 * i);
        cabin.setLocalScale(1.328, 1.58, 1.37);
    }
    // Leave the sloping platform and its foot clear of the parked wagons.
    const stops = new Batch();
    for (const end of [-1, 1]) {
        for (const x of [-6.665, -4.535]) {
            stops.box(x, 0.46, end * 61.12, 0.185, 1.08, 0.262, 0x44332b);
            stops.box(x, 0.962, end * 61.305, 0.57, 0.327, 0.15, 0xe4dbce);
        }
        stops.box(-5.6, 0.956, end * 61.19, 3.012, 0.394, 0.153, 0xad3925);
    }
    stops.add(town);
    const wagons = node('Goods siding wagons', town);
    for (let j = 0; j < 5; j++) {
        const truck = part('Mineral', wagons, -5.6, 0, 64.95 + j * 7.086);
        const load = part('MineralLoad', truck, 0, [0, -0.23, -0.09, -0.45, -0.07][j], 180 * (j % 2));
        if (j === 3) load.enabled = false;
        contact(truck, 0, 3.96, 9.16);
    }

    // The water siding branches off beside the approach ramp.
    const setPoints = waterPoints(country);
    const small = new Batch();
    const { start, end, wall } = wayside;
    for (let i = 0; i < 8; i++) part('Platform', country, -1.8915, 0, start + 4 + 8 * i).setLocalScale(-1, 1, 1);
    part('Ramp', country, -1.8915, 0, start).setLocalScale(-1, 1, -1);
    part('Ramp', country, -1.8915, 0, end).setLocalScale(-1, 1, 1);
    platformFence(country, wayside);
    const hallZ = (wall[0] + wall[1]) / 2;
    part('Wayside', country, -7.66, 0, hallZ);
    // The crane sits on a plinth above the grass, level with its cast base.
    small.box(sidingX - 3.51, -0.26, spoutZ, 1.49, 0.30, 1.49, 0x797771);
    // The transverse stop sits just short of the end of the rails.
    for (const x of [sidingX - 1.065, sidingX + 1.065]) {
        small.box(x, 0.45, sidingEnd - 0.68, 0.19, 1.08, 0.3, 0x44332b);
        small.box(x, 0.96, sidingEnd - 0.96, 0.57, 0.33, 0.15, 0xe4dbce);
    }
    small.box(sidingX, 0.956, sidingEnd - 0.83, 3.012, 0.394, 0.153, 0xad3925);
    small.add(country);
    const react = platformReaction(country);
    const spectators = [];
    for (let j = 2; j < 12; j++) {
        const person = figure(
            ['Guard', 'Lady', 'Man', 'Driver'][j % 4],
            country,
            random(-4.57, -2.63),
            1.104,
            1230 + j * 3,
            random(20, 119)
        );
        if (person.limbs.length) spectators.push(waitingPose(person, j));
    }
    for (const offset of [-16.4, -3.6, 16.4]) part('Bench', country, -6.79, 1.103, hallZ + offset, 90);
    part('SignalBox', country, 13.43, -0.3, 1295);
    part('Tank', country, sidingX - 3.51, 0, spoutZ, 180);
    const fillTank = waterStop(country);
    const driver = part('Driver', country, sidingX - 4.06, -0.366, spoutZ - 1.25, 45);
    contact(driver, 0, 0.8, 0.55, 0.005);
    const fly = gulls();
    const barrow = luggageBarrow(town, contact);
    const disembarked = arrivals(town, contact);
    const siding = app.graphicsDevice.scope.resolve('restingOnSiding');
    return (t, z, time) => {
        wagons.enabled = !onSiding(t);
        siding.setValue(onSiding(t) ? 1 : 0);
        fly(t);
        for (const rotor of sails) rotor.setLocalEulerAngles(0, 0, time * 19 + 6 * sin(time * 0.82));
        town.enabled = z > -350 && z < 298;
        if (town.enabled) {
            barrow(t);
            disembarked(t);
        }
        country.enabled = z > 1055;
        if (country.enabled) {
            setPoints(t);
            react(t);
            for (const pose of spectators) pose(t);
        }
        // The signalman puts the starter back to danger after the train
        // has passed. Give the long wooden arm a small settling movement.
        const clear = range(t, 195.12, 195.82) - range(t, 246.8, 247.42);
        const settle = (u) => u < 0 ? 0 : 2.8 * sin(21 * u) * Math.exp(-6 * u);
        arm.setLocalEulerAngles(0, 0, 43 * clear + settle(t - 195.82) - settle(t - 247.42));
        // Hold five to eight for the first insert. Only the last minute
        // passes in the second close-up, as the clock strikes eight.
        const minutesLeft = 5 - 4 * range(t, 119.49, 194.9) - range(t, 196.69, 197.49);
        hour.setLocalEulerAngles(0, 0, 0.5 * minutesLeft);
        minute.setLocalEulerAngles(0, 0, 6 * minutesLeft);
        const raised = range(t, 198.57, 199.23) - range(t, 200.56, 201.68);
        const swing = sin((t - 199.23) * 7.6) * raised;
        flag.setLocalEulerAngles(-5 * raised, 9 * swing, -79 + 96 * raised + 17 * swing);
        for (const { body, pose } of waiting) {
            body.enabled = t > 76;
            if (body.enabled) pose(t);
        }
        fillTank(t);
    };
}
