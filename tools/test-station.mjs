import { chromium } from 'playwright-core';
import { isCompressedPixelFormat, PIXELFORMAT_RGB565 } from 'playcanvas';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

// Load the same modules as the dev player to inspect world-space mesh bounds.
// The packaged file and real audio playback are exercised by test.mjs.
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
let browser;
try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0] + '?renderer=webgl2');
    await page.waitForSelector('#stage[data-story="ready"]');
    await page.locator('#start').click();
    const result = await page.evaluate(async () => {
        const { app, camera, sky, sun } = await import('/src/engine.js');
        const { opening, reveal, nextMorning, inDepot, runUp, alongside, crossing, chase, chaseEnd } = await import('/src/direction.js');
        const { thomas: drive } = await import('/src/motion.js');
        const { positions, OFFSET } = await import('/src/actors.js');
        const { coachStop, coupling, turntableZ, sleepZ } = await import('/src/buffers.js');
        const { exchangeIn, exchangeOut, replyOut } = await import('/src/reply.js');
        const { pointsZ, sidingX, railX, clearTime, forwardTime } = await import('/src/siding.js');
        const audio = document.querySelector('audio');
        audio.pause();
        // Advance the clock synchronously so no sample depends on the display refresh rate.
        let now;
        Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => now });
        const flag = app.root.findByName('Flag').render.meshInstances[0];
        const engine = app.root.findByName('G');
        const coach = app.root.findByName('Coach');
        // Test the individual parts in their actual poses. A merged distant
        // draw duplicates those parts and has an extra 65 cm of culling margin.
        const train = [...engine.findComponents('render'), coach.render]
            .flatMap((c) => c.meshInstances)
            .filter((m) => m.node.name !== 'Billow' && !m.getParameter('vehiclePose[0]'));
        let gap = Infinity;
        let low = Infinity;
        let high = -Infinity;
        for (let i = 0; i <= 390; i++) {
            now = 198.53 + i / 120;
            app.fire('update', 1 / 120);
            // Bounding boxes are conservative even if the actual triangles do not touch.
            const left = Math.min(...train.map((m) => m.aabb.getMin().x));
            gap = Math.min(gap, left - flag.aabb.getMax().x);
            low = Math.min(low, flag.aabb.getMax().y);
            high = Math.max(high, flag.aabb.getMax().y);
        }
        let maxChange = 0;
        for (let i = 0; i <= 12600; i++) {
            const p = positions(206 + i / 120);
            maxChange = Math.max(
                maxChange,
                Math.abs(p.cz - p.z - (drive.frontReach + 6.705)),
                Math.abs(p.gz - p.z - OFFSET),
                Math.abs(p.cx - p.x)
            );
        }
        const yard = positions(145.67);
        const arrival = positions(162.82);
        const departure = yard.cz + 2 * 13.41 + 6.705 < -60 && positions(148).z > yard.z &&
            arrival.z > -60 && arrival.z < -52 && positions(exchangeOut).z < positions(coachStop).z;
        const flow = [];
        for (now of [338, 340.8, 341.5, 345.65, 346.2, 349, 343]) {
            app.fire('update', 1 / 120);
            flow.push(app.root.findByName('Falling water').enabled);
        }
        const renders = app.root.findComponents('render');
        const baked = renders.flatMap(c => c.meshInstances).filter(mi => mi.material.aoMap);
        const ao = mi => mi.getParameter('texture_aoMap')?.data;
        const visibility = new Set(baked.map(ao));
        const distant = baked.filter(mi => mi.node.name.startsWith('Distant '));
        const originals = baked.filter(mi => !mi.node.name.startsWith('Distant '));
        if (visibility.has(undefined) || new Set(originals.map(ao)).size !== 148) {
            throw Error('Every baked draw must retain its own map, including instanced batches and the split tender');
        }
        if (new Set(distant.map(ao)).size !== 2 || visibility.size !== 150 ||
            new Set(distant.map(mi => mi.material)).size !== 1) {
            throw Error('Expected separate opening and story atlases on one distant vehicle finish');
        }
        const finishes = new Set(baked.map(mi => mi.material));
        // One additional finish reads the two per-instance limb colours.
        const limbs = baked.filter(mi => mi.node.tags.has('limb'));
        const costumes = new Set(limbs.map(mi => mi.material));
        if (costumes.size !== 1 || limbs.some(mi => mi.node.render.enabled)) {
            throw Error('All arm and leg variants should share one instanced finish');
        }
        if (new Set(originals.map(mi => mi.material)).size > 14) throw Error('Unexpected baked material count ' + finishes.size);
        const wheelsets = baked.filter(mi => /^G(w|carry)\d+$/.test(mi.node.name));
        const rims = baked.filter(mi => mi.node.name.startsWith('Tyre'));
        const gears = baked.filter(mi => mi.node.name.startsWith('Gear'));
        for (const group of [wheelsets, rims, gears]) {
            if (new Set(group.map(mi => mi.material)).size !== 1 || new Set(group.map(ao)).size !== group.length) {
                throw Error('Expected shared finish with independent AO on ' + group[0].node.name);
            }
        }
        if (wheelsets.length !== 9 || rims.length !== 15 ||
            new Set(rims.map(mi => mi.getParameter('wheelRows').data[0])).size !== rims.length) {
            throw Error('Each tyre needs its own chassis visibility rows');
        }
        console.log('Verified', visibility.size, 'AO textures on', finishes.size, 'shared finishes.');
        for (const map of visibility) {
            if (map.srgb || map.numLevels !== 1 + Math.floor(Math.log2(Math.max(map.width, map.height))))
                throw Error('Expected linear AO with a complete mip chain on ' + map.name);
        }
        const formats = [...new Set([...visibility].map((map) => map.format))];
        const parts = (name) => renders.filter((c) => c.entity.name === name).map((c) => c.meshInstances[0]);
        const pose = (t) => {
            now = t;
            app.fire('update', 1 / 120);
        };
        const coaches = parts('Coach').map((m) => m.node);
        const tank = app.root.findByName('T');
        const goods = parts('Mineral').map((m) => m.node);
        for (const [tag, working, resting, reversing] of [
            ['T', [15, 49, 129, 210, 253, 316, 338], [-1, 115], 315.5],
            ['G', [exchangeOut, 210, 253, 316, 323], [-1, 90], exchangeOut]
        ]) {
            const crew = parts(tag + 'Crew')[0].node;
            const driver = crew.findByName(tag + 'Driver');
            const fireman = crew.findByName(tag + 'Fireman');
            const sill = tag === 'T' ? 1.443 : 1.533;
            for (const t of [...working, ...resting, reversing]) {
                pose(t);
                if ([crew, driver, fireman].some((e) => e.enabled === resting.includes(t)))
                    throw Error('Wrong cab occupancy on ' + tag + ' at ' + t);
                if (crew.enabled && (fireman.getLocalPosition().x < -sill + 0.45 ||
                    fireman.forward.x > -0.2 || fireman.forward.y < 0.18))
                    throw Error('Expected the fireman inside facing the backhead on ' + tag + ' at ' + t);
            }
            if (driver.forward.z < 0.4 || driver.getLocalPosition().x < sill)
                throw Error('Driver should lean out to look back when reversing ' + tag);
            pose(253);
            const inset = sill - driver.getLocalPosition().x;
            if (driver.forward.z > -0.9 || inset < 0 || inset > 0.1)
                throw Error('Expected the driver just inside the window, looking ahead on ' + tag);
        }
        const clearRoad = app.graphicsDevice.scope.resolve('restingOnSiding');
        // Check the switch back to the cover, then scrub in both directions
        // across the cuts which swap the five trucks for Gordon.
        for (const t of [-1, 0, 32, 54.7, 73.67, 75.19, 75.2, 86, 88.1, 94, 113.59, nextMorning,
            exchangeIn, 170.19, replyOut, exchangeOut - 0.01, exchangeOut, 195, 178.41, 169.2, 77, 54.7]) {
            pose(t);
            const resting = t >= reveal && t < exchangeOut;
            if (engine.enabled !== (t < 0 || (t >= reveal && !inDepot(t))) || tank.enabled !== (t < reveal || t >= runUp))
                throw Error('Wrong engine visible at ' + t);
            if (clearRoad.getValue() !== Number(resting) ||
                goods.some((truck) => truck.enabled !== (!resting && (t < 0 || t >= opening.end))))
                throw Error('The scenery and reflections must agree on siding occupancy at ' + t);
            if (resting && !inDepot(t) && (Math.abs(engine.getPosition().x + 5.6) > 0.001 ||
                engine.getPosition().z !== 80.5 || parts('Gordon')[0].aabb.getMin().z < 61.5))
                throw Error('Gordon must stand clear of the stops on the goods road');
        }
        pose(94);
        if (tank.getPosition().x !== 0 || positions(89).z >= positions(94).z ||
            Math.abs(parts('Tface')[0].aabb.getMax().z - parts('Gface')[0].aabb.getMax().z) > 1)
            throw Error('Thomas must draw level on the centre road at the whistle');

        // The entire valley stays in view for both shots. Check the actual
        // axle and buffer transforms, including a reverse seek through the cut.
        const { radius, valleyZ } = await import('/src/curve.js');
        const valley = app.root.findByName('Valley'), river = app.root.findByName('River camera');
        const wheels = renders.filter(c => /^(Tw|Gw|Gcarry)\d$/.test(c.entity.name)).map(c => c.entity);
        // Scrub both ways through the clock insert and the station approach.
        const depotSet = app.root.findByName('Roundhouse');
        const knapford = app.root.findByName('Knapford');
        for (const [t, depot] of [[46, false], [113.6, true], [117.47, false], [121, false],
            [123.16, true], [134, true], [159.21, true], [159.22, false], [189.35, false],
            [219.58, false], [134, true], [119.5, false], [115, true], [191, false]]) {
            pose(t);
            if (depotSet.enabled !== depot || knapford.enabled === depot || (depot && engine.enabled)) {
                throw Error('Roundhouse and Knapford must be separate locations at ' + t);
            }
        }
        // Check the moving span, axle positions and rail height during
        // the departure and after seeking back to the sleeping engine.
        const table = app.root.findByName('Turntable');
        const deck = table.findByName('Turntable rails').render.meshInstances[0];
        const driversOnTable = wheels.filter(w => w.name.startsWith('Tw'));
        // The wheels rotate but each rigid coupling rod only translates.
        // Check all six bearings through more than one complete revolution.
        for (const wheel of driversOnTable) {
            const side = wheel.getLocalPosition().x > 0 ? 0 : 1;
            const rod = parts('Tr' + side)[0].node;
            const angle = drive.phase - side * Math.PI / 2;
            const pin = wheel.getLocalPosition().clone().set(0, drive.crank * Math.sin(angle), -drive.crank * Math.cos(angle));
            const bearing = wheel.getLocalPosition().clone().add(pin);
            for (let i = 0; i <= 60; i++) {
                pose(45 + i / 30);
                const error = wheel.getWorldTransform().transformPoint(pin).distance(rod.getWorldTransform().transformPoint(bearing));
                if (error > 0.0001) throw Error('Coupling rod missed the crank on ' + wheel.name);
            }
        }
        for (const t of [nextMorning, 115, 117.4, 123.3, 128.36, 131.82, 133.6, 136.5, 136.9, 139.21, 115, 133.6]) {
            pose(t);
            const turning = t < 117;
            const angle = table.getEulerAngles().y;
            if (!table.enabled || Math.abs(table.getPosition().z - turntableZ) > 0.001 ||
                (turning ? angle < 6 : Math.abs(angle) > 0.001)) throw Error('Wrong turntable alignment at ' + t);
            if (turning && Math.abs(tank.getPosition().z - sleepZ) > 0.001)
                throw Error('Thomas moved before the turntable was locked');
            if (turning) continue;
            const lo = deck.aabb.getMin(), hi = deck.aabb.getMax();
            if (Math.abs(hi.y) > 0.001 || Math.abs(hi.x + lo.x) > 0.001 || hi.z - lo.z < 21)
                throw Error('Bridge rails do not span the pit on the centreline');
            const aboard = driversOnTable.filter(w => {
                const { x, z } = w.getPosition();
                if (Math.abs(x) > hi.x || Math.abs(x) < 0.9) throw Error('Wheel misses the bridge at ' + t);
                return z >= lo.z && z <= hi.z;
            });
            // The E2's trailing axle is still on the last 5 cm of deck at 136.5.
            const expected = t === 131.82 || t === 133.6 ? 6 : t === 136.5 ? 2 : 0;
            if (aboard.length !== expected) throw Error('Unexpected deck occupancy at ' + t);
        }
        const tenderPivot = engine.findByName('Tender');
        if (wheels.length !== 15) throw Error('Expected all fifteen moving wheel assemblies');
        const onRail = ({ x, z }, offset = 0) => Math.abs(Math.hypot(radius - x, z - valleyZ) - (radius - offset)) < 0.035;
        const point = (car, z) => car.getWorldTransform().transformPoint(car.getPosition().clone().set(0, 0, z));
        for (const t of [crossing, 277, 278.68, 279.96, chase - 0.01, chase, 281.3, 282.23, chaseEnd - 0.01, 277]) {
            pose(t);
            if (!valley.enabled || camera.camera.farClip < 400 || river.enabled !== (t < chase))
                throw Error('Missing horizon or incorrect river reflection at ' + t);
            const [x, z, ax, az] = app.graphicsDevice.scope.resolve('gearFrame').getValue();
            const origin = engine.getPosition(), axle = engine.right;
            if (Math.hypot(x - origin.x, z - origin.z, ax - axle.x, az - axle.z) > 0.0002)
                throw Error('Valve gear shade lost the chassis on the bend at ' + t);
            for (const w of wheels) {
                // Thomas has individual wheel pivots. Gordon's are on the axle centreline.
                const offset = w.name.startsWith('Tw') ? Math.sign(w.getLocalPosition().x) * 1.065 : 0;
                if (!onRail(w.getPosition(), offset)) throw Error(w.name + ' off the bend at ' + t);
            }
            let coupler = point(tank, drive.frontReach);
            for (const car of coaches) {
                if (![4.4965, -4.4965].every(z => onRail(point(car, z)))) throw Error('Bogie off the bend at ' + t);
                if (coupler.distance(point(car, -6.705)) > 0.09) throw Error('Gap between vehicles at ' + t);
                coupler = point(car, 6.705);
            }
            if (coupler.distance(point(tenderPivot, -13.425)) > 0.09) throw Error('Detached tender at ' + t);
        }
        for (const t of [chaseEnd, crossing - 0.01]) {
            pose(t);
            if (valley.enabled || river.enabled || camera.camera.farClip !== 212 || sun.light.shadowDistance !== 54 ||
                !engine.findByName('Gordon').enabled || tenderPivot.getLocalPosition().length() > 0.001)
                throw Error('Valley state leaked onto the straight at ' + t);
        }

        const approach = Math.min(...parts('Ramp').filter((m) => m.aabb.center.z > 1000).map((m) => m.aabb.getMin().z));
        if (pointsZ < approach || pointsZ - approach > 1) throw Error('Points must be by the approach ramp');
        const thomas = parts('TBuffer')[0], tender = parts('TenderBuffer')[0];
        const rear = coaches[0].findByName('CoachRearBuffer').render.meshInstances[0];
        const front = coaches[2].findByName('CoachFrontBuffer').render.meshInstances[0];
        const trailingBuffers = coaches[0].findByName('CoachFrontBuffer').render.meshInstances[0];
        for (const t of [44.41, 52, 63.95]) {
            pose(t);
            if (Math.abs(positions(t).z - drive.frontReach - drive.rearExtension - trailingBuffers.aabb.getMax().z) > 0.005)
                throw Error('Rear buffer contact lost while pulling coaches at ' + t);
        }
        // The edit skips the shunt out of the siding. The first frame
        // on the platform road must already have backwards wheel motion.
        const berth = positions(coachStop);
        const cut = positions(exchangeOut);
        if (cut.gz - positions(exchangeOut + 1 / 60).gz < 0.01)
            throw Error('Gordon must already be reversing after his reply');
        for (const t of [exchangeOut, coachStop, coupling, 184, exchangeOut]) {
            pose(t);
            if (!engine.enabled || engine.getPosition().x !== 0 || tank.getPosition().x !== 0 ||
                coaches.some(c => c.getPosition().x !== 0))
                throw Error('The express must share the platform track at ' + t);
            if (t >= coachStop && Math.abs(coaches[0].getPosition().z - berth.cz) > 0.001)
                throw Error('The coaches rolled during coupling at ' + t);
        }
        let lastGap = cut.gz - cut.z - OFFSET;
        const frames = Math.ceil((coupling - exchangeOut) * 60);
        for (let i = 1; i <= frames; i++) {
            const t = exchangeOut + (coupling - exchangeOut) * i / frames;
            const { z, gz } = positions(t);
            const gap = gz - z - OFFSET;
            if (gap >= lastGap || gap < -0.001 || lastGap - gap > 0.055) throw Error('Discontinuous reverse at ' + t);
            lastGap = gap;
        }
        if (Math.abs(lastGap) > 0.001) throw Error('Gordon missed the leading coach');
        const blades = app.root.findByName('Switch blades');
        const tongues = [blades, app.root.findByName('Right blade')];
        const steel = blades.render.meshInstances[0].material;
        if (steel.metalness < 0.8 || !steel.diffuseMap || parts('Rails').some((r) => r.material !== steel) ||
            parts('Sleepers').some((m) => !m.material.diffuseMap || m.material.metalness !== 0))
            throw Error('Expected the same steel on the switch and both roads, with separate wooden sleepers');
        // A straight running surface should never interpolate the cut
        // end's longitudinal normal across the length of the rail.
        for (const mesh of new Set(parts('Rails').map((r) => r.mesh))) {
            const vertices = [], normals = [], triangles = [];
            mesh.getPositions(vertices);
            mesh.getNormals(normals);
            mesh.getIndices(triangles);
            for (let i = 0; i < triangles.length; i++) {
                const a = triangles[i] * 3, b = triangles[i % 3 === 2 ? i - 2 : i + 1] * 3;
                if (Math.abs(vertices[a + 2] - vertices[b + 2]) > 1 &&
                    Math.max(Math.abs(normals[a + 2]), Math.abs(normals[b + 2])) > 0.95)
                    throw Error('Rail joint interrupts the running surface');
            }
        }
        // Measure the actual tips and heels in world space, including
        // a reverse seek. Only the toe should move across the slide plate.
        for (const [index, tongue] of tongues.entries()) {
            const p = [];
            tongue.render.meshInstances[0].mesh.getPositions(p);
            const crown = [];
            for (let i = 0; i < p.length; i += 3)
                if (p[i + 1] === 0) crown.push(tongue.getPosition().clone().set(p[i], 0, p[i + 2]));
            crown.sort((a, b) => a.z - b.z);
            for (const t of [clearTime, forwardTime, 319.6, forwardTime, clearTime]) {
                pose(t);
                const matrix = tongue.getWorldTransform();
                const tip = matrix.transformPoint(crown[0]);
                const heel = matrix.transformPoint(crown.at(-1));
                const stockX = index ? railX(1.065, tip.z) : -1.065;
                const endX = index ? 1.065 : railX(-1.065, heel.z);
                const closed = index ? t !== forwardTime : t === forwardTime;
                if (Math.abs(heel.x - endX) > 0.003 ||
                    Math.abs(Math.abs(tip.x - stockX) - (closed ? 0.068 : 0.248)) > 0.003)
                    throw Error('Switch blade misaligned at ' + t);
            }
        }
        pose(314.5);
        const width = parts('Thomas')[0].aabb.halfExtents.x;
        if (Math.abs(thomas.aabb.getMax().z - rear.aabb.getMin().z) > 0.01)
            throw Error('Thomas must start coupled to the last coach');
        for (const t of [clearTime, (clearTime + forwardTime) / 2, forwardTime]) {
            pose(t);
            if (thomas.aabb.getMax().z >= pointsZ || positions(t).z !== positions(clearTime).z)
                throw Error('Thomas must stand clear while the points change');
        }
        const drivers = Array.from({ length: 6 }, (_, i) => parts('Tw' + i)[0].node);
        let wheelError = 0, clearance = Infinity;
        const coachSide = parts('Coach')[0].aabb.getMax().x;
        let lastPose = positions(314.5);
        for (let i = 1; i <= 510; i++) {
            const t = 314.5 + i / 60;
            pose(t);
            const p = positions(t);
            const cut = t >= alongside && t - 1 / 60 < alongside;
            if ((!cut && Math.hypot(p.x - lastPose.x, p.z - lastPose.z) > 0.42) ||
                (t <= clearTime && (p.x !== 0 || p.z > lastPose.z)) ||
                (t > forwardTime && p.z < lastPose.z - 1e-6))
                throw Error('Discontinuous movement through the reversal at ' + t);
            lastPose = p;
            const bladeAngle = blades.getLocalEulerAngles().y;
            if (((t < clearTime || t > 319.5) && bladeAngle >= 0) ||
                (t >= forwardTime && t < 319.2 && bladeAngle <= 0))
                throw Error('Points set against the movement at ' + t);
            // Project the nearest coach corner onto the turning engine's lateral axis.
            if (t >= forwardTime && thomas.aabb.getMax().z >= rear.aabb.getMin().z) {
                const dx = p.x - coachSide;
                const dz = rear.aabb.getMin().z - p.z;
                clearance = Math.min(clearance, dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw) - width);
            }
            for (const wheel of drivers) {
                const { x, z } = wheel.getPosition();
                const rail = Math.sign(wheel.getLocalPosition().x) * 1.065;
                wheelError = Math.max(wheelError, Math.abs(x - (t >= forwardTime ? railX(rail, z) : rail)));
            }
        }
        for (const t of [316.5, alongside, 321.87, 332.25, 341, 357, 317]) {
            pose(t);
            const p = positions(t);
            if (p.gx !== 0 || coaches.some((coach) => coach.getPosition().x !== 0) ||
                Math.abs(p.gz - p.cz - OFFSET + (drive.frontReach + 6.705)) > 0.001)
                throw Error('The complete express must stay on the main line at ' + t);
            if (t >= alongside && Math.abs(tank.getPosition().x - sidingX) > 0.001)
                throw Error('Thomas must stay on the water siding at ' + t);
        }
        const rolling = positions(alongside);
        const pair = positions(alongside + 1);
        pose(alongside + 1);
        const faceGap = parts('Gface')[0].aabb.center.z - parts('Tface')[0].aabb.center.z;
        if (positions(alongside - 0.01).z >= rolling.cz || pair.z - rolling.z < 1 ||
            Math.abs(faceGap) > 0.3 || positions(332).z !== pair.z)
            throw Error('Thomas must roll to a stop level with Gordon and wait there');
        let lastStep = Infinity;
        for (let i = 1; i <= 25; i++) {
            const step = positions(alongside + i / 25).z - positions(alongside + (i - 1) / 25).z;
            if (step <= 0 || step >= lastStep) throw Error('Thomas must slow throughout the first second');
            lastStep = step;
        }
        if (lastStep > 0.001 || positions(319.74).gz !== rolling.gz || positions(319.84).gz <= rolling.gz)
            throw Error('Thomas must settle before Gordon departs at 5:19.74');
        const initialTravel = positions(321).gz - pair.gz;
        const nextSecond = positions(322).gz - positions(321).gz;
        if (initialTravel <= 0 || initialTravel > 0.4 || nextSecond < initialTravel || nextSecond > 1 ||
            positions(323.62).gz - pair.gz < 2 || positions(323.62).gz - pair.gz > 5 ||
            positions(336).cz < positions(341).z + 30)
            throw Error('Gordon must ease past Thomas and clear the water stop');
        pose(343);
        if (parts('TLid')[0].aabb.center.distance(app.root.findByName('Water crane flow').getPosition()) > 0.6)
            throw Error('The water crane must be above the open filler');
        const doors = [...parts('CoachDoor'), ...parts('CoachSaloonDoor')].map((m) => m.node);
        for (const coach of coaches) {
            const hinges = doors.filter((d) => d.parent === coach).sort((a, b) => a.getLocalPosition().z - b.getLocalPosition().z);
            if (hinges.length !== 5 || hinges.some((d, i) => {
                const type = i % 2 === 1 ? 'CoachSaloonDoor' : 'CoachDoor';
                return d.name !== type || !d.findByName(type + 'Glass') ||
                    Math.abs(d.getLocalPosition().z + 0.626 - (i - 2) * 2.764) > 0.001;
            })) throw Error('A glazed door is missing or off its hinge');
        }
        pose(6);
        const pond = app.root.findByName('Pond camera').camera;
        const reeds = app.root.findByName('Reeds').render;
        const nearest = reeds.meshInstances[0].aabb.getMin().x - pond.entity.getPosition().x;
        if (!reeds.layers.includes(pond.layers[0]) || pond.nearClip >= nearest)
            throw Error('All reed clumps must be in the pond reflection');
        const millParts = app.root.findByName('Windmill').findComponents('render');
        const foliage = app.root.findByName('Mill pond').findComponents('render').filter(
            (r) => r.meshInstances.some((mi) => mi.material.alphaTest > 0)
        );
        if (pond.clearColor.a !== 0 || !foliage.length ||
            [...millParts, ...foliage].some((r) => !r.layers.includes(pond.layers[0])))
            throw Error('The pond must reflect the mill and leaf sprays with sky visible between them');
        pose(46);
        const box = sun.light.shadowBounds?.clone();
        const resolution = sun.light.shadowResolution;
        if (!box && app.graphicsDevice.maxTextureSize >= 2560) throw Error('Expected a fitted map for the platform tracking shot');
        pose(51);
        const moving = sun.light.shadowBounds;
        if (box && (!moving || !box.halfExtents.equals(moving.halfExtents) || moving.center.equals(box.center) ||
            sun.light.shadowResolution !== resolution)) throw Error('Shadow scale changed or the box failed to follow Thomas');
        pose(opening.bridge);
        if (sun.light.shadowBounds || sun.light.shadowResolution !== 2048) throw Error('Bridge cascades were not restored');
        pose(46);
        if (box && !box.equals(sun.light.shadowBounds)) throw Error('Shadow bounds changed after seeking');
        const shadows = [6, opening.bridge, opening.station, 16, 192].map((t) => {
            pose(t);
            return sun.light.shadowDistance;
        });
        const teak = ['Annie', 'Clarabel'].map((name) => app.root.findByName(name).parent);
        const branch = [6, 17.8, 24.7, 29, 31.7, 192, 24.7].every((t) => {
            pose(t);
            if (t >= opening.end) return teak.every((body) => !body.enabled);
            if (coaches.some((body) => body.enabled)) return false;
            const [a, b] = teak.map((body) => body.render.meshInstances[0].aabb);
            const gap = a.getMin().z - b.getMax().z;
            const lead = positions(t).z - drive.frontReach - drive.rearExtension - a.getMax().z;
            if (gap < 0 || gap > 0.006 || lead < 0 || lead > 0.005) return false;
            return teak.every((body, i) => {
                const wheels = body.children.filter((entity) => entity.name === 'TeakAxle');
                const end = (name) => {
                    const bounds = body.findByName(name).render.meshInstances[0].aabb;
                    const z = body.getPosition().z;
                    return i ? z - bounds.getMin().z : bounds.getMax().z - z;
                };
                return body.enabled && wheels.length === 2 &&
                    Math.abs(end('TeakCoachGlass') - 4.918) < 0.002 &&
                    end(i ? 'Clarabel' : 'Annie') > 5.3 &&
                    Math.abs(wheels[0].getPosition().z - wheels[1].getPosition().z - 5.6) < 0.001;
            });
        });
        const axle = teak[0].findByName('TeakAxle');
        const roll = (t) => {
            pose(t);
            return { z: axle.getPosition().z, angle: Math.atan2(axle.up.z, axle.up.y) };
        };
        const start = roll(25), next = roll(25.04);
        const rotation = next.angle - start.angle;
        const slip = next.z - start.z - axle.getPosition().y * Math.atan2(Math.sin(rotation), Math.cos(rotation));
        const stopped = roll(29).angle === roll(31).angle;
        pose(121);
        const passengers = app.root.children.filter(e => e.tags.has('passenger'))
            .sort((a, b) => a.getPosition().z - b.getPosition().z);
        // All of the platform scenes share one rig, including mirrored limbs.
        // Check a repeated outfit, both pieces of luggage and the special poses.
        const figures = app.root.findByTag('passenger');
        const rose = figures.filter(e => e.name === 'PersonRose');
        const meshes = figures.map(e => e.render.meshInstances[0].mesh);
        if (rose.length < 3 || new Set(rose.map(e => e.render.meshInstances[0].mesh)).size !== 1 ||
            new Set(meshes).size !== 8 || figures.some(e => e.children.filter(c => c.tags.has('limb')).length !== 4)) {
            throw Error('Expected shared walking models at Ffarquhar and both story stations');
        }
        for (const name of ['PersonBag', 'PersonCase']) {
            const bag = app.root.findByName(name);
            if (!bag.parent.name.endsWith('Arm') || bag.getLocalPosition().length() > 0.001) {
                throw Error(name + ' must swing with its owner’s arm');
            }
        }
        for (const name of ['PersonBoy', 'PersonReader', 'PersonGuard', 'PersonStaffHead', 'PersonStation',
            'PersonClerkSmile', 'PersonVisitorSmile', 'PersonPorterSmile', 'TDriver', 'TFireman', 'GDriver', 'GFireman']) {
            if (!ao(app.root.findByName(name).render.meshInstances[0])) {
                throw Error('Missing baked figure or detail on ' + name);
            }
        }
        const waitingPair = passengers.filter(e => Math.abs(e.getPosition().z - 14) < 2);
        const stops = passengers.map(e => e.getPosition().clone());
        const gaps = stops.slice(1).map((p, i) => p.z - stops[i].z);
        const spread = stops.map(p => p.x);
        if (passengers.length !== 15 || new Set(passengers.map(e => e.render.meshInstances[0].mesh)).size < 6 ||
            Math.max(...spread) - Math.min(...spread) < 1 || Math.max(...gaps) - Math.min(...gaps) < 2 ||
            !passengers.some(e => e.forward.z > 0.6) || !passengers.some(e => e.forward.z < -0.6)) {
            throw Error('Expected distinct groups facing different directions on the platform');
        }
        for (const e of passengers.filter(e => e.tags.has('skirt'))) {
            const mesh = e.render.meshInstances[0].mesh, p = [], indices = [];
            mesh.getPositions(p);
            mesh.getIndices(indices);
            const hem = indices.filter(i => p[3 * i + 1] < 0.45);
            if (!hem.length || hem.some(i => Math.abs(p[3 * i + 2]) > 0.2)) throw Error('Check skirt depth at rest');
        }
        const waitingModels = new Set(waitingPair.map((e) => e.render.meshInstances[0].mesh));
        pose(194.85);
        const distinctPair =
            waitingPair.length === 2 && waitingModels.size === 2 && waitingPair.every((e) => e.parent === coaches[1]);
        const seated = () =>
            coaches.reduce((n, c) => n + c.children.filter((e) => e.tags.has('passenger')).length, 0);
        const closed = () => doors.every((d) => d.forward.z < -0.99999);
        const phases = [];
        for (const t of [191.87, 192.96, 194.85, 248, 191.87, 194.85]) {
            pose(t);
            phases.push([closed(), doors.filter((d) => d.forward.z > 0).length, seated()]);
        }
        let closureClear = true;
        const entrances = [...doors].sort((a, b) => a.getPosition().z - b.getPosition().z);
        const crossed = new Set();
        for (let i = 0; i < 180; i++) {
            const t = 191.87 + i / 60;
            pose(t);
            for (const [j, passenger] of passengers.entries()) {
                const p = passenger.getPosition();
                if (p.x < -2.7 || p.x > -1.5) continue;
                const door = entrances[j];
                if (door.forward.z <= 0 || Math.abs(p.z - door.getPosition().z - 0.626) > 0.08) {
                    throw Error('Passenger ' + j + ' missed the open doorway at ' + t);
                }
                crossed.add(passenger);
            }
            if (t < 192.82) continue;
            for (const door of doors) {
                if (door.forward.z > 0) continue;
                const centre = door.getLocalPosition().z + 0.626;
                closureClear &&= door.parent.children.some(
                    (e) =>
                        (e.tags.has('passenger')) &&
                        Math.abs(e.getLocalPosition().z - centre) < 0.5 &&
                        e.getLocalPosition().x > -0.95
                );
            }
        }
        if (crossed.size !== doors.length) throw Error('Not all passengers walked through a door');
        pose(46);
        pose(121);
        if (passengers.some((e, i) => !e.enabled || e.parent !== app.root || e.getPosition().distance(stops[i]) > 0.001)) {
            throw Error('Platform groups changed after seeking back across the day change');
        }
        const impacts = [];
        for (const [t, a, b] of [
            [140.96, thomas, rear],
            [coupling, front, tender]
        ]) {
            let peak = 0,
                error = 0;
            for (let i = 0; i <= 120; i++) {
                pose(t + i / 120);
                peak = Math.max(peak, Math.abs(a.node.getLocalPosition().z));
                error = Math.max(error, Math.abs(a.aabb.getMax().z - b.aabb.getMin().z));
            }
            impacts.push({ peak, error, settled: Math.abs(a.node.getLocalPosition().z) });
        }
        const hands = ['Hour', 'Minute'].map((name) => app.root.findByName(name));
        const clockAngles = [117.47, 119.48, 196.69, 197.49, 118.2].map((t) => {
            pose(t);
            return hands.map((hand) => Number(hand.getLocalEulerAngles().z.toFixed(2)));
        });
        // Inspect the actual sorted draw data, including both sides of
        // simultaneous releases. The time of emission identifies a puff.
        function steamAt(t, tag, kind) {
            pose(t);
            const [batch] = parts(tag + ' exhaust');
            const buffer = batch.instancingData.vertexBuffer;
            const data = new Float32Array(buffer.lock());
            const samples = [];
            for (let i = 0; i < batch.instancingCount; i++) {
                const j = i * buffer.format.size / 4;
                if (data[j + 9] !== kind) continue;
                const birth = Math.round((t - data[j + 7]) * 10000);
                samples.push({ birth, age: data[j + 7], x: data[j], y: data[j + 1], z: data[j + 2],
                    radius: data[j + 3], density: data[j + 8] });
            }
            return samples;
        }
        function exhaustAt(t, tag = 'T', kind = 0) {
            return new Map(steamAt(t, tag, kind).map(p => [p.birth, p]));
        }
        const { cylinderDrain } = await import('/src/motion.js');
        for (const t of [200.86, 201.56, 201.8, 202.34, 203.529, 203.53, 224.12, 202.34]) {
            const jet = steamAt(t, 'G', 4), clouds = steamAt(t, 'G', 5);
            if (t < 201.58 || t >= 203.53) {
                if (jet.length || clouds.length) throw Error('Drain carried across the cut at ' + t);
                continue;
            }
            const z = positions(t).gz + cylinderDrain.forward;
            for (const side of [-1, 1]) {
                const near = jet.filter(p => p.x * side > 0).sort((a, b) => a.z - b.z);
                if (!near.length || near[0].z < z || near[0].z > z + 0.02 ||
                    Math.abs(near[0].x - side * cylinderDrain.lateral) > 0.01 ||
                    Math.abs(near[0].y - cylinderDrain.height) > 0.01 || near.at(-1).z < z + 1.8 ||
                    !clouds.some(p => p.x * side > 0 && p.z > z + 1))
                    throw Error('Expected continuous forward steam on both sides at ' + t);
            }
        }
        const station = steamAt(30.35, 'T', 5);
        const releases = station.filter(p => p.x > 0).map(p => p.birth).sort((a, b) => a - b);
        const intervals = new Set(releases.slice(1).map((b, i) => b - releases[i]));
        if (intervals.size < 5 || steamAt(opening.end, 'T', 5).length ||
            JSON.stringify(station) !== JSON.stringify(steamAt(30.35, 'T', 5)))
            throw Error('Station drain timing should vary within the shot and repeat exactly after seeking');
        // Compare the newest steam just above the lip, before the puffs
        // spread out. Both engines should have clear gaps only at low speed.
        for (const [tag, start] of [['T', 147], ['G', 321.5]]) {
            const flow = t => steamAt(t, tag, 0).filter(p => p.age <= 0.16).reduce((sum, p) => sum + p.density, 0);
            const sample = t => Array.from({ length: 64 }, (_, i) => flow(t + i / 32));
            const slow = sample(start), fast = sample(248);
            const bursts = slow.filter((v, i) => v > 0.6 && slow[i - 1] <= 0.6);
            if (bursts.length < 2 || Math.min(...slow) > 0.1 || Math.min(...fast) < 0.2)
                throw Error('Expected separate starting chuffs and a continuous fast plume on ' + tag);
        }
        // The zoom stays centred on the sleeping engine. No pre-wake
        // particles should reappear when scrubbing backwards from the yard.
        pose(nextMorning);
        const sleepingView = camera.getPosition().clone(), wide = camera.camera.fov;
        pose(117.43);
        if (camera.getPosition().distance(sleepingView) > 0.001 || camera.camera.fov >= wide)
            throw Error('Expected a fixed camera zoom at the roundhouse');
        for (const t of [nextMorning, 116, 123.85, 124.3, 129, 115.9, 124.3]) {
            const count = exhaustAt(t).size;
            if (t < 123.89 ? count !== 0 : t < 125 ? count < 1 || count > 15 : count < 75)
                throw Error('Unexpected wake-up steam at ' + t);
        }
        for (const [tag, t] of [['T', 92.4], ['G', 167.8], ['T', 171.5], ['G', 188], ['T', 226.8]]) {
            const whistle = exhaustAt(t, tag, 2);
            if (!whistle.size || exhaustAt(t, tag === 'T' ? 'G' : 'T', 2).size)
                throw Error('Wrong whistle outlet at ' + t);
        }
        // Compare the spread at the same age. The platform shot focuses
        // on Gordon, so the renderer attenuates Thomas's distant steam.
        const whistleSpread = t => steamAt(t, 'T', 2).find(p => Math.abs(p.age - 0.3) < 0.001).radius;
        if (whistleSpread(94) > 0.8 * whistleSpread(171.8) || steamAt(94, 'T', 2).some(p => p.density > 0.5))
            throw Error('Expected a narrow, light jet for the wake-up whistle');
        // Follow mature puffs in world space while the engine brakes,
        // changes direction and accelerates onto the diverging road.
        for (const t of [314.88, 315.82, 316.32, 317.04, 317.95]) {
            const before = exhaustAt(t);
            const after = exhaustAt(t + 0.2);
            let tracked = 0;
            before.forEach((p, i) => {
                const q = after.get(i);
                if (!q || p.y < 7.6) return; // dissipated or still near the lip
                tracked++;
                if (Math.hypot(q.x - p.x, q.z - p.z) > 0.55)
                    throw Error('A released puff followed the engine at ' + t);
            });
            if (tracked < 5) throw Error('Missing steam during the reversal');
        }
        const turning = exhaustAt(318.17);
        const beside = [...exhaustAt(alongside).values()];
        // The shot opens in motion, with a trail up to three seconds old.
        const approachSpeed = (positions(alongside + 0.01).z - rolling.z) / 0.01;
        const lipZ = rolling.z - drive.chimney.aft;
        if (beside.some((p) => p.z < lipZ - 3 * approachSpeed - 4 || p.z > lipZ + 4))
            throw Error('Steam from the approach carried across the cut');
        const replay = exhaustAt(318.17);
        if (replay.size !== turning.size || [...replay].some(([id, p]) => {
            const q = turning.get(id);
            return !q || p.x !== q.x || p.y !== q.y || p.z !== q.z || p.density !== q.density;
        })) throw Error('Steam changed after a backward seek');
        const trail = [10, 16.4, 26, 16.4].map(t =>
            [...exhaustAt(t).values()].reduce((sum, p) => sum + p.density, 0)
        );
        // The close-up must keep moving smoothly as Gordon drifts off.
        pose(80.02);
        const previous = camera.getPosition().clone();
        let fov = camera.camera.fov;
        for (let frame = 1; frame < 202; frame++) {
            const t = 80.02 + frame / 25;
            pose(t);
            if (previous.distance(camera.getPosition()) > 0.03 || Math.abs(camera.camera.fov - fov) > 0.06) {
                throw Error('Camera jump as Gordon drifts off at ' + t);
            }
            previous.copy(camera.getPosition());
            fov = camera.camera.fov;
        }
        // Both modes must keep the original mesh, morph instance and eye spheres.
        const { animated, setAnimated } = await import('/src/reply.js');
        if (!animated) throw Error('A new viewer should see animated faces');
        const rigs = ['T', 'G'].map((tag) => {
            const [face] = parts(tag + 'face');
            return { tag, face, instance: face.morphInstance, base: app.root.findByName(tag),
                eyes: ['eyeL', 'eyeR'].map((eye) => parts(tag + eye)[0].node) };
        });
        function checkRig(rig, t) {
            if (!rig.face.node.enabled || rig.face.morphInstance !== rig.instance ||
                rig.eyes.some((node) => !node.enabled)) throw Error('Replaced face or eyes on ' + rig.tag + ' at ' + t);
        }
        // Check all fixed poses including both sides of the cuts and a
        // reverse seek. No weight from a spoken line may survive the switch.
        const fixed = [
            ['T', 16, 'Grin'], ['T', 73.64, 'Cheeky'], ['G', 75.2, 'Heavy'], ['G', 85.79, 'Heavy'],
            ['G', 85.81, 'Sleeping'], ['G', 93.43, 'Gasp'], ['G', 96.2, null], ['G', 111, 'Smirk'],
            ['T', 123.88, 'Sleeping'], ['T', 123.9, 'Yawn'], ['T', 131.08, 'Yawn'],
            ['T', 131.83, null], ['T', 142, 'Gasp'], ['T', 153.31, 'Weary'], ['G', 170.188, null],
            ['T', 174.509, null], ['G', 189.4, 'Grin'], ['T', 295, 'Weary'], ['T', 303.12, 'Spent'],
            ['T', 311, 'Spent'], ['T', 331.6, 'Spent'], ['T', 347.2, 'Sleeping'], ['T', 348.2, 'Grin'],
            ['T', 339.99, 'Spent'], ['T', 303.11, 'Weary']
        ];
        const snapshots = new Map();
        setAnimated(false);
        for (const [tag, t, key] of [...fixed, ...fixed.toReversed()]) {
            const rig = rigs.find((r) => r.tag === tag);
            const weights = () => rig.instance.morph.targets.map((_, i) => rig.instance.getWeight(i));
            pose(t);
            checkRig(rig, t);
            const expected = weights();
            const id = tag + key;
            if ((key ? rig.instance.getWeight(key) !== 1 : expected.some(Boolean)) ||
                (snapshots.has(id) && expected.some((w, i) => w !== snapshots.get(id)[i])))
                throw Error('Wrong fixed pose for ' + tag + ' at ' + t);
            snapshots.set(id, expected);
            if (key === 'Yawn') {
                if (rig.instance.getWeight('Waking') !== 1) throw Error('Missing half-open lids at ' + t);
                for (const eye of rig.eyes) {
                    const { x, y } = eye.getLocalEulerAngles();
                    const pupil = 0.217 - 0.256 * Math.sin(x * Math.PI / 180);
                    if (Math.abs(pupil - 0.232) > 0.01 || Math.abs(y) > 0.01)
                        throw Error(eye.name + ' must be half covered by the upper lid during the yawn at ' + t);
                }
            }
            setAnimated(true);
            pose(t);
            setAnimated(false);
            pose(t);
            checkRig(rig, t);
            if (weights().some((w, i) => w !== expected[i])) throw Error('Failed to restore fixed pose at ' + t);
        }
        setAnimated(true);
        // Opening after the drink is one gesture. The intermediate sculpts
        // constrain the arc but should never bring the lid to a standstill.
        const lids = rigs[0].instance;
        let lastOpening = 0;
        for (let frame = 0; frame <= 60; frame++) {
            const t = 347.54 + 1.08 * frame / 60;
            pose(t);
            const opening = 1 - lids.getWeight('Sleeping') - 0.84 * lids.getWeight('Stir')
                - 0.60 * lids.getWeight('Waking') - 0.26 * lids.getWeight('Rousing')
                - 0.09 * lids.getWeight('Retract');
            if (frame > 0 && (opening <= lastOpening || opening - lastOpening > 0.026 ||
                (frame > 10 && frame < 50 && opening - lastOpening < 0.012)))
                throw Error('Discontinuous lid travel at ' + t);
            lastOpening = opening;
        }
        if (lastOpening < 0.999) throw Error('Thomas must finish opening both eyes');
        // Sample contact, then seek through the blink in both directions.
        // A blink must preserve the expression, even on Gordon's tired face.
        for (const [rig, t, brow] of [[rigs[0],66.42,'Impish'], [rigs[1],81.96,'BrowHeavy'], [rigs[1],176.88,null]]) {
            const weight = name => rig.instance.getWeight(name);
            for (const time of [t, t+.35, t-.2, t]) {
                pose(time);
                if (weight('Sleeping') !== Number(time === t) || weight('BrowSleeping') !== 0 ||
                    (brow && weight(brow) !== 1)) throw Error('Incorrect blink on ' + rig.tag + ' at ' + time);
            }
            setAnimated(false);
            pose(t);
            if (weight('Sleeping') || weight('BrowSleeping')) throw Error('Blink in fixed mode at ' + t);
            setAnimated(true);
            pose(t);
            if (weight('Sleeping') !== 1) throw Error('Failed to restore blink at ' + t);
        }
        const lines = [
            ['T', 16, 'Grin'], ['T', 34, 'Grin'], ['G', 84, 'Heavy'], ['G', 87.6, 'Sleeping'],
            ['G', 94, 'Surprise'], ['T', 123.6, 'Sleeping'], ['T', 125.23, 'Waking'],
            ['T', 95.62, 'Laugh'], ['T', 128.546, 'Yawn'], ['T', 153.314, 'Press'],
            ['G', 170.188, 'You'], ['T', 174.509, 'Self'], ['G', 178.411, 'Finish'],
            ['G', 191.277, 'Will'], ['G', 236.49, 'Heave'], ['T', 245.174, 'Laugh'],
            ['T', 261.359, 'Shout'], ['G', 264.22, 'Laugh'], ['G', 266.42, 'Broad'],
            ['G', 266.49, 'Smirk'], ['G', 266.736, 'Smirk'], ['G', 267.201, 'Smirk'],
            ['G', 269.04, 'Smirk'], ['G', 269.234, 'Laugh'],
            ['T', 302.551, 'Shout'], ['T', 313.062, 'Spent'], ['G', 327.542, 'Hum'],
            ['T', 131.459, 'Retract'], ['T', 347.2, 'Sleeping'], ['T', 348.420, 'Retract'], ['T', 351, 'Grin']
        ];
        const samples = new Map();
        for (const t of [66.37, 82.11, 85.83, 93.49, 124.55, 128.43, 174.02, 176.96, 295, 303.12, 340, 348.31]) {
            lines.push([null, t]);
        }
        for (const [tag, t, key] of [...lines, ...lines.toReversed()]) {
            pose(t);
            for (const rig of rigs) {
                if (tag === rig.tag && (!rig.base.enabled || !(rig.instance.getWeight(key) > 0.96)))
                    throw Error('Expected ' + tag + ' ' + key + ' at ' + t);
                if (!rig.base.enabled) continue;
                checkRig(rig, t);
                const id = rig.tag + t;
                const weights = rig.instance.morph.targets.map((_, i) => rig.instance.getWeight(i));
                if (weights.some((w, i) => !Number.isFinite(w) || (samples.has(id) && samples.get(id)[i] !== w)))
                    throw Error('Inconsistent pose for ' + id);
                samples.set(id, weights);
            }
        }
        for (const t of [153.31, 174.5, 245.17, 261.35, 296, 302.55, 313.06]) {
            pose(t);
            if (coaches.some((coach) => !coach.enabled) || Math.abs(thomas.aabb.getMax().z - rear.aabb.getMin().z) > 0.01)
                throw Error('Thomas must remain visibly coupled during his close-up at ' + t);
        }
        const ramps = parts('Ramp');
        // Check the rendered picket tops against the back of each ramp.
        // The entire fence mesh is in its station's local coordinates.
        const fences = parts('Platform fence').map((fence) => {
            const vertices = [];
            fence.mesh.getPositions(vertices);
            return { parent: fence.node.parent, vertices };
        });
        if (fences.length !== 4 || !fences.some((f) => f.parent.name === 'Ffarquhar'))
            throw Error('Each of the four platforms should have a rear fence');
        for (const ramp of ramps) {
            const { x, z } = ramp.node.getLocalPosition();
            const side = ramp.node.getLocalScale();
            const back = x + side.x * (ramp.mesh.aabb.getMax().x - 0.15);
            const length = ramp.mesh.aabb.getMax().z;
            const posts = [];
            for (const { parent, vertices } of fences) {
                if (parent !== ramp.node.parent) continue;
                for (let i = 0; i < vertices.length; i += 3) {
                    if (Math.abs(vertices[i] - back) > 0.12) continue;
                    const d = (vertices[i + 2] - z) * side.z;
                    if (d < 0 || d > length) continue;
                    const height = vertices[i + 1] - (1.0905 - 1.491 * d / length);
                    if (height > 1.29 && height < 1.54) posts.push(d);
                }
            }
            posts.sort((a, b) => a - b);
            if (!posts.length || posts[0] > 0.2 || posts.at(-1) < length - 0.2 ||
                posts.some((d, i) => i && d - posts[i - 1] > 0.3))
                throw Error('A gap in the rear fence at ramp ' + z);
        }
        const rampEnd = Math.max(...ramps.filter((r) => r.node.getPosition().z < 100).map((r) => r.aabb.getMax().z));
        const [post] = parts('Signal');
        const [arm] = parts('Arm');
        const ground = parts('Grass')[0].aabb.getMax().y;
        if (post.aabb.getMin().z <= rampEnd || post.aabb.getMin().y > ground) {
            throw Error('The starter must stand on the ground beyond the platform ramp');
        }
        // Check the blade in world space, including its initial bounce and a reverse seek.
        const tip = arm.mesh.aabb.getMin().clone();
        tip.set(tip.x, 0, 0);
        const blade = [195, 195.89, 231, 244, 249, 196].map((t) => {
            pose(t);
            const end = arm.node.getWorldTransform().transformPoint(tip);
            const pivot = arm.node.getPosition();
            const trackX = positions(t).gx;
            if (Math.abs(end.x - trackX) >= Math.abs(pivot.x - trackX)) {
                throw Error('The starter must point towards the express line at ' + t);
            }
            if (arm.aabb.getMin().y <= Math.max(...train.map((m) => m.aabb.getMax().y))) {
                throw Error('The lowered blade must clear the train at ' + t);
            }
            return end.y < pivot.y - 1;
        });
        delete audio.currentTime;
        const wagons = parts('Mineral');
        const firstWagon = Math.min(...wagons.map((w) => w.aabb.getMin().z));
        const glass = [...parts('CoachGlass'), ...parts('CoachDoorGlass'), ...parts('CoachSaloonDoorGlass')];
        const depot = parts('Roundhouse glass');
        const cabs = [...parts('ThomasGlass'), ...parts('GordonGlass')];
        const transparent = (g) => !g.material.depthWrite && g.material.opacity < 1 && !g.castShadow;
        const bed = parts('Ballast')[0].material;
        const tyres = renders.filter((c) => c.entity.name.startsWith('Tyre'));
        const motion = renders.filter((c) => c.entity.name.startsWith('Gear'));
        const whistles = [...parts('TWhistle'), ...parts('GWhistle')];
        const enamels = ['Thomas', 'Gordon', 'Gframe', 'Tw0', 'Gw0'].map((name) => parts(name)[0].material);
        const track = {
            paint: enamels.every(
                (m) => m.clearCoat > 0.25 && m.clearCoatGloss > 0.8 && m.aoMap && m.getShaderChunks().has('glossPS')
            ),
            tyres: tyres.length,
            silver:
                motion.length === 21 &&
                motion.every(
                    ({ meshInstances: [{ material: m }] }) =>
                        m.metalness >= 0.94 && m.gloss >= 0.84 && m.aoMap && m.getShaderChunks().has('reflectionEnvPS') &&
                        m.getParameter('gearVisibility')?.data.width === 96
                ),
            wheelMounts: tyres.every(
                ({ entity, meshInstances }) =>
                    entity.parent.name === entity.name.slice(4) &&
                    entity.getLocalPosition().lengthSq() === 0 &&
                    meshInstances[0].material.getParameter('wheelVisibility')?.data.height === 24 &&
                    meshInstances[0].material.metalness >= 0.95 &&
                    meshInstances[0].material.gloss > 0.88
            ),
            whistles: whistles.length === 2 && whistles.every((m) => m.material.metalness > 0.8),
            wagons: wagons.length,
            clear: firstWagon > rampEnd,
            ramps: ramps.length,
            panes: coaches.map((c) =>
                glass
                    .filter((g) => g.node.isDescendantOf(c))
                    .reduce((count, g) => count + g.mesh.primitive[0].count / 6, 0)
            ),
            transparent: glass.every(transparent),
            cabWindows: cabs.length === 2 && cabs.every((g) => transparent(g) && g.material.twoSidedLighting &&
                g.material.getParameter('sceneryAtlas')?.data === enamels[0].getParameter('sceneryAtlas').data),
            shedWindows: depot.length === 1 && transparent(depot[0]) &&
                depot[0].mesh.primitive[0].count === 6 * (18 * 8 + 9 * 24 + 8 * 20) &&
                depot[0].material.twoSidedLighting && !!depot[0].material.opacityMap &&
                depot[0].material.glossMap === depot[0].material.opacityMap &&
                depot[0].material.getParameter('sceneryAtlas')?.data === enamels[0].getParameter('sceneryAtlas').data,
            stone: Boolean(bed.diffuseMap && bed.normalMap)
        };
        return {
            shadows, branch, slip, stopped, departure,
            faces: snapshots.size, formats, wheelError,
            clockAngles, blade,
            trail,
            phases,
            distinctPair,
            closureClear,
            impacts,
            track,
            gap,
            lift: high - low,
            maxChange,
            clearance,
            flow,
            sky: sky.cloudType
        };
    });
    const [mill, bridge, station, revisit, story] = result.shadows;
    assert(bridge > 130 && bridge === revisit && mill > 72 && mill < bridge && station === story && story === 54);
    assert(result.branch && result.stopped && Math.abs(result.slip) < 0.0001, JSON.stringify(result));
    assert(result.departure, 'The coaches must start in the yard and Thomas must reach the ramp on the arrival cue');
    assert(result.wheelError < 0.03, 'A driving tyre is off centre on the turnout by ' + result.wheelError);
    console.log('Checked both branch coach faces, end lights, buffer contact, wheel rotation and the stop at Ffarquhar.');
    assert.equal(result.faces, 14, 'Expected eight Thomas and six Gordon presets on the shared rigs');
    assert.equal(result.formats.length, 1);
    const [format] = result.formats;
    assert(isCompressedPixelFormat(format) || format === PIXELFORMAT_RGB565, 'Expected a Basis transcode target');
    console.log('Verified the yard departure, siding exchange, moving reverse to couple, exhausted face and reverse seeks across face changes.');
    assert.deepEqual(result.clockAngles, [
        [2.5, 30],
        [2.5, 30],
        [0.5, 6],
        [0, 0],
        [2.5, 30]
    ]);
    console.log('Verified both hands at 7:55, 7:59 and 8:00, then back to 7:55.');
    const [millSmoke, bridgeSmoke, stationSmoke, replaySmoke] = result.trail;
    assert(bridgeSmoke > Math.max(millSmoke, stationSmoke) * 2 && bridgeSmoke === replaySmoke);
    console.log('Verified the starting chuffs, continuous fast exhaust and both sets of cylinder drains.');
    // Measure a real puff against an opaque card at three separations.
    // The test geometry is camera-relative and confined to this page.
    const levels = await page.evaluate(async () => {
        const { app, camera, node, paint, col } = await import('/src/engine.js');
        const audio = document.querySelector('audio');
        Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => 37.96 });
        app.renderNextFrame = true;
        app.fire('update', 0);
        const { steamCloud } = await import('/src/steam.js');
        const draw = steamCloud('Sample', 1, new Float32Array(4));
        const point = camera.getPosition().clone().add(camera.forward.clone().mulScalar(1.2));
        draw([{ x: point.x, y: point.y, z: point.z, radius: 0.675, age: 0, density: 1.8,
            kind: 1, soot: 0, u: 0, v: 0, w: 0 }]);
        const card = node('Backing', camera);
        card.addComponent('render', {
            type: 'box', castShadows: false, material: paint({ useLighting: false, emissive: col('161616') })
        });
        card.setLocalScale(3, 3, 0.02);
        const gl = app.graphicsDevice.gl;
        const sample = new Uint8Array(4);
        const levels = [];
        for (const gap of [0.005, 0.25, 0.55]) {
            card.setLocalPosition(0, 0, -1.21 - gap);
            app.renderNextFrame = true;
            await new Promise((resolve) => {
                app.once('postrender', () => {
                    const target = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
                    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
                    gl.readPixels(gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample);
                    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target);
                    levels.push(sample[0]);
                    resolve();
                });
            });
        }
        return levels;
    });
    assert(levels[0] + 10 < levels[1] && levels[1] + 10 < levels[2], JSON.stringify(levels));
    console.log('Verified stronger bridge exhaust and steam depth fading at three distances.', levels);
    assert(result.lift > 0.5, 'The guard must raise his flag');
    assert(result.distinctPair, 'The two different passengers in the waiting shot must board the middle coach');
    assert.deepEqual(result.phases, [
        [true, 0, 0],
        [false, 15, 0],
        [true, 0, 15],
        [true, 0, 15],
        [true, 0, 0],
        [true, 0, 15]
    ]);
    assert(result.closureClear, 'A door started closing before its passenger was inside');
    for (const impact of result.impacts) {
        assert(impact.peak > 0.05 && impact.peak < 0.08 && impact.settled < 0.004, JSON.stringify(impact));
        assert(impact.error < 0.001, 'Buffer faces separated or intersected: ' + JSON.stringify(impact));
    }
    console.log('Verified the shared cast, luggage anchors and baked occlusion on both crews and platform figures.');
    console.log('Verified 15 doors and passengers, reverse seeking, contact and recovery of both buffer pairs.');
    assert(result.gap > 0, 'The flag sweep must clear the train');
    assert(result.maxChange < 1e-6, 'Thomas must stay attached for the departure and run');
    assert(Number.isFinite(result.clearance) && result.clearance > 0, 'Coach clearance ' + result.clearance);
    console.log('Minimum clearance past the coach', result.clearance);
    console.log('Checked rail joints, switch tips and heels, siding, viaduct and curved express. Maximum siding wheel offset', result.wheelError);
    assert.deepEqual(result.flow, [false, true, true, true, false, false, true]);
    assert.equal(result.sky, 'volumetric');
    assert.deepEqual(result.blade, [false, true, true, true, false, true]);
    console.log('Verified turntable alignment, wheel positions and reverse seeks through the roundhouse.');
    console.log('Verified the starter beyond the ramp, blade direction, drop, train clearance and reset.');
    assert.deepEqual(result.track, {
        paint: true,
        tyres: 15,
        silver: true,
        wheelMounts: true,
        whistles: true,
        wagons: 5,
        clear: true,
        ramps: 6,
        panes: [20, 20, 20],
        transparent: true,
        cabWindows: true,
        shedWindows: true,
        stone: true
    });
    console.log('Verified both crews, reversing, cab, coach and roundhouse glazing, fences, ramps, siding clearance and ballast.');
    console.log('Verified silver valve gear, 24 steel tyres on 12 axles and polished brass on both engines.');
    console.log('Verified glossy enamel and individual AO maps on painted assemblies.');
    console.log('Verified the flag wave, coupling, release, water and volumetric clouds.');
    console.log('Minimum lateral clearance in 391 poses:', result.gap.toFixed(3), 'scene units.');
} finally {
    await browser?.close();
    await server.close();
}
