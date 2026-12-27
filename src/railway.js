import { permanentWay } from './ballast.js';
import { tracks, distantTracks, waterPoints, polished, timber } from './track.js';
import { instanceScenery } from './instancing.js';
import { collectProps, trackDetail } from './scene-detail.js';
import { createWoodland } from './trees.js';
import { titleSets } from './opening.js';
import { behindPlatform, knapford, platformFence, wayside } from './platforms.js';
import { inDepot, nextMorning, onSiding, pullingCoaches } from './direction.js';
import { buildValley } from './viaduct.js';
import { pasture, verges } from './grass.js';
import { grassReach, sway, weather } from './weather.js';
import { gulls } from './gulls.js';
import { luggageBarrow } from './porter.js';
import { spoutZ, waterStop } from './water.js';
import { arrivals } from './boarding.js';
import { figure, waitingPose } from './people.js';
import { contact } from './actors.js';
import { roundhouse } from './roundhouse.js';
import { pointsZ, turnoutZ, sidingEnd, sidingX } from './siding.js';
import {
    app,
    geometry,
    node,
    draw,
    part,
    matte,
    Batch,
    paint,
    random,
    withSeed,
    PI,
    cos,
    sin,
    abs,
    setSeed,
    range
} from './engine.js';

const grass = pasture();
const leaf = sway(paint({ gloss: 0.08 }));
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
    // The opening already uses the eye and enamel shaders, before the
    // story has loaded the station that normally supplies this uniform.
    app.graphicsDevice.scope.resolve('restingOnSiding').setValue(0);
    const breeze = weather();
    const [ties, steel] = tracks();
    const woodland = withSeed(6293, () => createWoodland(leaf));
    const { place: ballast, stone } = permanentWay();
    const titles = withSeed(3474932957, () => titleSets({ ties, steel, polished, timber, grass, leaf, ballast, woodland }));
    instanceScenery();
    let visible, stations, depot, valley;
    async function addStory() {
        visible = await countryside(ties, steel, ballast, woodland);
        stations = buildStations();
        depot = withSeed(1840, () => roundhouse({ stone, woodland, grass }));
        valley = await buildValley({ grass, stone, leaf, woodland });
        collectProps(app.root);
        instanceScenery();
        valley(-1);
    }
    function animate(t, z) {
        titles(t);
        const time = breeze(t);
        valley?.(t);
        visible?.(z, pullingCoaches(t));
        depot?.(t, z);
        stations?.(t, z, time);
        woodland.animate();
    }
    return { animate, addStory };
}

async function countryside(ties, steel, ballast, woodland) {
    const pole = telegraph(), railing = fence(0), white = fence(1);
    const field = new Batch();
    const plantGrass = await verges();
    const [farTies, farSteel] = distantTracks();
    const [, middleSteel] = tracks(0, true);
    field.box(0, -0.599, 0, 350, 0.466, 32, 0xffffff);
    const land = field.mesh();
    // Start at the first full tile beyond the roundhouse apron. Keep the
    // original houses and gardens in the same places as their reflections.
    setSeed(108264707);
    const tiles = [];
    let started = performance.now();
    for (let z = -112; z < 1500; z += 32) {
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
        const track = node('Track', tile);
        const detail = node('Near track', track);
        const close = node('Bolted rail', detail);
        const middle = node('Middle rail', detail);
        if (!turnout) trackDetail(z, close, middle);
        const far = node('Distant track', track);
        const verge = node('Verge', track);
        tiles.push({ tile, track, detail, far, verge, z });
        draw('Grass', land, grass, tile, 0, 0, 0, false);
        for (const x of roads) {
            const offset = x < 0 ? -3.2 * Math.sign(z) : 0;
            ballast(detail, x, offset, far);
            if (!turnout) {
                draw('Sleepers', ties, timber, detail, x, 0, offset, false);
                draw('Rails', steel, polished, close, x, 0, offset, false);
                draw('Rails', middleSteel, polished, middle, x, 0, offset, false);
                draw('Sleepers', farTies, timber, far, x, 0, offset, false);
                draw('Rails', farSteel, polished, far, x, 0, offset, false);
            }
        }
        if (turnout) {
            const [sleepers, rails] = tracks(turnout);
            ballast(track, 0, 0, null, turnout);
            draw('Sleepers', sleepers, timber, track, 0, 0, 0, false);
            draw('Rails', rails, polished, track, 0, 0, 0, false);
        }
        plantGrass(verge, town, yard, turnout ? abs(turnout) : roads.at(-1), !!turnout);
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
            for (let j = 0; j < 4; j++) {
                const offset = j * 8 - 12;
                if (!behindPlatform(s, z + offset))
                    draw('Fence', town ? white : railing, matte, tile, edge, 0, offset);
            }
            for (let j = 0; j < 2; j++) {
                if (!town || z > 38) woodland.hedge(tile, behindHall ? -16.8 : edge + 2.041 * s, 0, j * 16 - 8);
                const x = town ? s * random(16, 28) - (behindHall ? 4 : 0) : edge + s * random(9, 17);
                const variant = random(), offset = j * 16 + random(-12, -4);
                const r = random(0.574, 1.144);
                woodland.plant(tile, x, -0.32, offset, r, r * random(0.861, 1.381), offset * 31, variant);
            }
            if (town || random() < 0.48) {
                const house = part('House', tile, s * random(18, 33) + 2.8, -0.348, random(-12, 12), 90 * s);
                if (behindHall) house.translate(-6, 0, 0);
                const f = random(0.7, 1.237);
                house.setLocalScale(f, f, f);
            }
            for (let j = 0; j < 5; j++) {
                const x = s * random(26, 42), offset = random(-16, 16), height = random(3.043, 8.094);
                bushes.blob(x, -0.45, offset, 3.7, height * 0.63, 3.7, 0x38492a, 0.227, 5, 9);
                woodland.thicket(tile, x, -0.4, offset, 5.85, height * 0.92, j);
            }
        }
        if ((!town || z > 41) && (z + 9 < wayside.wall[0] || z + 9 > wayside.wall[1]))
            draw('Post', pole, matte, tile, town ? -8.77 : -3.79, 0, 9);
        hills.add(tile, grass, false);
        bushes.add(tile, leaf, false);
    }
    return (depth, shunting) => {
        // The three low shunting views look back along the train. The
        // coaches and platform screen the ground beyond the next length.
        // Include the 16 m half-length of each tile in the distance test.
        const reach = shunting ? 32 : 52;
        for (const { tile, track, detail, far, verge, z } of tiles) {
            const distance = abs(z - depth);
            tile.enabled = distance < 203;
            // The train masks the tracks behind it, but not the skyline.
            track.enabled = !shunting || z > depth - 52;
            detail.enabled = distance < reach;
            far.enabled = distance >= reach;
            // Keep the entire fade visible even with the shorter shunting
            // range. Allow for half a tile plus overhanging flower heads.
            verge.enabled = distance < grassReach + 17;
        }
    };
}

// The three onlookers stay in place before and after the reaction shot.
// Each rocks about the hips, with a different rhythm for the head and arms.
function platformReaction(country) {
    const trio = [
        ['clerk', -3.48, 1231.25, 79, 1.055],
        ['visitor', -3.23, 1232.33, 99, 0.958],
        ['porter', -3.39, 1233.36, 114, 1.018]
    ].map(([name, x, z, yaw, scale], i) => {
        const anchor = node('Onlooker', country, x, 1.091, z);
        anchor.setLocalEulerAngles(0, yaw, 0);
        anchor.setLocalScale(scale, scale, scale);
        contact(anchor, 0, 0.81, 0.62, 0.005);
        const { body, limbs, head, smile } = figure(name, anchor);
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
    for (const z of [-38, -13, 15, 37]) {
        part('Bench', town, -5.48, 1.098, z, 90);
        part('Bench', town, 10.43, 1.098, z, -90);
    }
    const reader = figure('reader', town, -5.38, 1.68 - 0.858 * 0.93, 15.08, 74, 0.93).body;
    contact(reader, 0.52, 0.82, 0.56, (1.096 - reader.getLocalPosition().y) / reader.getLocalScale().y);
    // The boarding parties live with their assigned coach doors.
    // People seeing them off stay clear of all the door swings.
    const waiting = [];
    for (const [outfit, x, z, yaw, size] of [
        ['grey', 9.18, -2.31, -42, 0.99],
        ['teal', 9.83, -1.15, -132, 0.92],
        ['tweed', 10.56, 7.72, -65, 1.04],
        ['violet', 9.28, 17.56, -30, 0.9],
        ['moss', 9.15, 18.77, -141, 0.84],
        ['navy', 10.24, 29.5, -96, 1.01]
    ]) {
        const person = figure(outfit, town, x, 1.091, z, yaw, size);
        contact(person.body, 0.025, 0.78, 0.56, 0.005);
        waiting.push({ body: person.body, pose: waitingPose(person, z) });
    }
    figure('station', town, -4.88, 1.091, 36.92, 151);
    figure('station', town, -2.77, 1.091, -40, 71);
    // Keep the entire sweep, including the cloth, inside the platform.
    const { body: guard, flag } = figure('guard', town, -3.91, 1.091, 40.5, 14);
    contact(guard, 0.046, 0.77, 0.55, 0.004);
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
        const position = [-5.6, 64.95 + j * 7.086];
        const truck = part('Mineral', wagons, position[0], 0, position[1]);
        const load = part('MineralLoad', truck, 0, [0, -0.23, -0.09, -0.45, -0.07][j], 180 * (j % 2));
        if (j === 3) load.enabled = false;
        geometry.vehicle(truck, 4.2, () => position);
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
    for (const [outfit, x, z, yaw, size] of [
        ['moss', -4.13, 1236.2, 54, 1.03], ['teal', -3.72, 1237.3, 134, 0.96],
        ['tweed', -3.09, 1241.8, 77, 1.04], ['violet', -4.11, 1246.1, 23, 0.94],
        ['grey', -4.31, 1247.2, 146, 1.01], ['ochre', -3.29, 1252.7, 86, 0.97],
        ['navy', -3.92, 1253.9, 128, 1.02], ['rose', -3.37, 1259.4, 101, 0.93],
        ['moss', -4.19, 1260.2, 117, 0.84], ['teal', -3.51, 1264.6, 79, 1.01]
    ]) {
        const person = figure(outfit, country, x, 1.104, z, yaw, size);
        contact(person.body, 0.025, 0.78, 0.56, 0.005);
        spectators.push(waitingPose(person, z));
    }
    for (const offset of [-16.4, -3.6, 16.4]) part('Bench', country, -6.79, 1.103, hallZ + offset, 90);
    part('SignalBox', country, 13.43, -0.3, 1295);
    part('Tank', country, sidingX - 3.51, 0, spoutZ, 180);
    const fillTank = waterStop(country);
    const driver = figure('station', country, sidingX - 4.06, -0.366, spoutZ - 1.25, 45).body;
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
        town.enabled = !inDepot(t) && z > -350 && z < 298;
        if (town.enabled) {
            reader.enabled = t >= nextMorning;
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
