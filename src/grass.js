import { BoundingBox, CULLFACE_NONE } from 'playcanvas';
import { Batch, draw, paint, texture, random, PI, cos, sin, range } from './engine.js';
import { bladeReach, grassReach, sway } from './weather.js';
import { knapford, wayside } from './platforms.js';

const soil = -0.366;

// Sample the same small, repeating noise map at several scales in world
// space. This keeps patches of pasture continuous across the 32 m joins.
export function pasture() {
    const noise = texture(256, (g, size) => {
        const pixels = g.createImageData(size, size);
        for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = random(0, 255);
        g.putImageData(pixels, 0, 0);
    });
    const turf = paint({ diffuseMap: noise, gloss: 0.035 });
    turf.shaderChunksVersion = '2.25';
    turf.getShaderChunks().set(
        'diffusePS',
        `
        uniform float secondTrackX;
        float tuftNoise(vec2 p) {
            return texture2D({STD_DIFFUSE_TEXTURE_NAME}, p / 256.0).a - 0.5;
        }
        void getAlbedo() {
            vec2 p = vPositionW.xz + vec2(0.31, 0.72) * vPositionW.y;
            vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p;
            float field = tuftNoise(q * 0.11) + 0.67 * tuftNoise(p * 0.47);
            float clumps = tuftNoise(q * 2.8) + 0.55 * tuftNoise(p * 9.0);
            float fibres = tuftNoise(q * vec2(64.0, 24.0)) + 0.7 * tuftNoise(p * 103.0);
            float sun = smoothstep(-0.49, 0.58, field + 0.55 * clumps);
            vec3 green = mix(vec3(0.068, 0.155, 0.037), vec3(0.293, 0.35, 0.071), sun);
            // Dry broken edges where grass gives way to the stone shoulders.
            float edge = min(abs(vPositionW.x), abs(vPositionW.x - secondTrackX)) + 0.31 * clumps;
            // The valley has a raised, curved formation with its own shoulders.
            if (secondTrackX == 0.0) edge = 4.0;
            green = mix(vec3(0.145, 0.113, 0.052), green, smoothstep(2.23, 2.8, edge));
            dAlbedo = green * vVertexColor.rgb * (0.98 + clumps * 0.54 + fibres * 0.79);
        }
    `
    );
    turf.shaderChunks.wgsl.set(
        'diffusePS',
        `
        uniform secondTrackX: f32;
        fn tuftNoise(p: vec2f) -> f32 {
            return textureSample({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_NAME}Sampler, p / 256.0).a - 0.5;
        }
        fn getAlbedo() {
            let p = vPositionW.xz + vec2f(0.31, 0.72) * vPositionW.y;
            let q = mat2x2f(0.8, 0.6, -0.6, 0.8) * p;
            let field = tuftNoise(q * 0.11) + 0.67 * tuftNoise(p * 0.47);
            let clumps = tuftNoise(q * 2.8) + 0.55 * tuftNoise(p * 9.0);
            let fibres = tuftNoise(q * vec2f(64.0, 24.0)) + 0.7 * tuftNoise(p * 103.0);
            let sun = smoothstep(-0.49, 0.58, field + 0.55 * clumps);
            var green = mix(vec3f(0.068, 0.155, 0.037), vec3f(0.293, 0.35, 0.071), sun);
            // Dry broken edges where grass gives way to the stone shoulders.
            var edge = min(abs(vPositionW.x), abs(vPositionW.x - uniform.secondTrackX)) + 0.31 * clumps;
            // The valley has a raised, curved formation with its own shoulders.
            if (uniform.secondTrackX == 0.0) { edge = 4.0; }
            green = mix(vec3f(0.145, 0.113, 0.052), green, smoothstep(2.23, 2.8, edge));
            dAlbedo = green * vVertexColor.rgb * (0.98 + clumps * 0.54 + fibres * 0.79);
        }
    `
    );
    turf.setParameter('secondTrackX', 5.6);
    turf.update();
    return turf;
}

const greens = [0x93af55, 0xb5bd65, 0x80a347, 0x9aaa4c, 0xc7b465, 0x769948];

function tuft(batch, bases, rnd, x, z, height) {
    const colour = greens[Math.floor(rnd() * greens.length)];
    const phase = rnd() * 2 * PI;
    for (let i = 0; i < 11; i++) {
        const a = phase + 2.4 * i;
        const u = cos(a),
            v = sin(a);
        const h = height * (0.54 + 0.58 * rnd());
        const spread = height * (0.25 + rnd() * 0.53);
        const width = (0.0045 + rnd() * 0.009) * Math.min(1, 0.47 + height * 4.1);
        const k = batch.p.length / 3;
        const light = 0.84 + 0.28 * rnd();
        // Blades fan out from a dark shared root and curve towards the tip.
        const pair = (r, y, w, shade) => {
            for (const sign of [-1, 1]) {
                batch.vertex(
                    x + r * u + sign * w * v,
                    y,
                    z + r * v - sign * w * u,
                    0.32 * u,
                    0.947,
                    0.32 * v,
                    colour,
                    light * shade,
                    (0.22 * spread - r) * u + sign * (width - w) * v,
                    (0.22 * spread - r) * v - sign * (width - w) * u
                );
            }
        };
        pair(spread * 0.22, -0.009, width, 0.32);
        // The shorter, fine leaves around each tuft need just one triangle.
        if (i >= 7) {
            batch.vertex(x + spread * u, h * 0.74, z + spread * v, u * 0.49, 0.87, v * 0.49, colour, light);
            batch.f.push(k, k + 1, k + 2);
            continue;
        }
        pair(spread * 0.49, h * 0.61, width * 0.65, 0.84);
        batch.vertex(x + spread * u, h, z + spread * v, u * 0.49, 0.87, v * 0.49, colour, light * 1.12);
        bases.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        batch.f.push(k + 2, k + 3, k + 4);
    }
}

// A few little clusters of buttercups and daisies among the longer blades.
function flower(batch, rnd, x, z, h, colour) {
    const lean = rnd() * 0.09 - 0.045;
    const k = batch.p.length / 3;
    batch.vertex(x - 0.007, 0, z - lean, 0, 1, 0, 0x505827);
    batch.vertex(x + 0.007, 0, z - lean, 0, 1, 0, 0x505827);
    batch.vertex(x, h, z, 0, 1, 0, 0x9aa444);
    batch.f.push(k, k + 1, k + 2);
    const r = 0.023 + 0.017 * rnd();
    for (let i = 0; i < 5; i++) {
        const a = (i * 2 * PI) / 5;
        const dx = cos(a) * r,
            dz = sin(a) * r;
        const t = batch.p.length / 3;
        batch.vertex(x, h, z, 0, 1, 0, 0xe59a1b);
        batch.vertex(x + dx - dz * 0.5, h + 0.009 + lean * dx * 9, z + dz * 0.5, 0, 1, 0, colour);
        batch.vertex(x + dx + dz * 0.5, h + 0.013 + lean * dx * 9, z - dz * 0.5, 0, 1, 0, colour);
        batch.f.push(t, t + 1, t + 2);
    }
}

async function strip(rnd, width, count, centre = false) {
    const batch = new Batch();
    // Index the upper triangles and flowers separately from the two
    // lower triangles of each curved blade. Both share the same vertices.
    const rows = Array.from({ length: 32 }, () => []);
    const bases = Array.from({ length: 32 }, () => []);
    let started = performance.now();
    for (let i = 0; i < count; i++) {
        if (i % 128 === 0 && performance.now() - started > 4) {
            await new Promise(requestAnimationFrame);
            started = performance.now();
        }
        const x = rnd() * width,
            z = (rnd() - 0.5) * 32;
        const edge = centre ? Math.min(x, width - x) : x;
        const growth = range(edge, 0, 0.36) * (0.72 + 0.19 * sin(z * 2.7 + x * 3) + 0.18 * cos(z * 0.92 - x * 6));
        const h = (0.041 + (centre ? 0.14 : 0.205) * growth) * (0.56 + 0.72 * rnd());
        const row = Math.floor(z + 16);
        batch.f = rows[row];
        tuft(batch, bases[row], rnd, x, z, h);
        if (growth > 0.65 && rnd() < (centre ? 0.009 : 0.033)) {
            const colour = rnd() < 0.53 ? 0xffc42c : 0xfffadd;
            for (let j = 0; j < 4; j++) {
                flower(batch, rnd, x + 0.19 * rnd() - 0.095, z + 0.28 * rnd() - 0.14, h + 0.04 + 0.073 * rnd(), colour);
            }
        }
    }
    const offsets = [0];
    rows.push(...bases);
    for (const row of rows) offsets.push(offsets.at(-1) + row.length);
    batch.f = new Uint32Array(offsets.at(-1));
    rows.forEach((row, i) => batch.f.set(row, offsets[i]));
    return { mesh: batch.mesh(), offsets };
}

// These strips only render in the main view and its depth prepass. Both
// use the same ranges. Without WEBGL_multi_draw each costs at most two draws.
function clipStrip(entity, offsets, platform) {
    const mi = entity.render.meshInstances[0];
    const command = mi.setMultiDraw(null, 2);
    const cell = new BoundingBox();
    const exposed = platform && new BoundingBox();
    const direction = Math.sign(entity.getLocalScale().z);
    mi.isVisibleFunc = (view) => {
        if (!view.frustum.containsAabb(mi.aabb)) return false;
        const eye = view.node.getPosition();
        const centre = entity.getPosition().z;
        cell.copy(mi.aabb);
        const h = cell.halfExtents;
        // Include roots spreading into adjacent cells and maximum wind bend.
        h.x += 0.55;
        h.z = 0.5 + 0.9;
        // Use the nearest possible point of the row. The vertex shader
        // uses the full 3D distance, so this bound also covers high views.
        const dx = Math.max(0, Math.abs(cell.center.x - eye.x) - h.x);
        if (dx >= grassReach) return false;
        const span = Math.sqrt(grassReach ** 2 - dx ** 2) + h.z;
        const near = dx < bladeReach ? Math.sqrt(bladeReach ** 2 - dx ** 2) + h.z : -1;
        // A platform hides the roots beneath it and part of the meadow
        // behind it. Project the back edge down to the tallest tip. Only
        // test the exposed part of a row against the camera frustum.
        let start = Infinity, stop = -Infinity;
        if (platform) {
            const side = Math.sign(platform.back);
            const edge = side * platform.back;
            const level = 1.04; // Just inside the paving.
            const scale = eye.y > level ? 1 / (eye.y - level) : 0;
            const reach = Math.max(0, edge - side * eye.x) * (level - cell.center.y - h.y) * scale;
            const outer = side * cell.center.x + h.x;
            const inner = edge + reach;
            exposed.copy(cell);
            exposed.center.x = side * (inner + outer) / 2;
            exposed.halfExtents.x = (outer - inner) / 2;
            // From beyond the ramp the camera can see around the end.
            // Use the roots for the most conservative longitudinal limit.
            const margin = (level - soil + 0.05) * scale;
            start = platform.start + Math.max(0, platform.start - eye.z) * margin;
            stop = platform.end - Math.max(0, eye.z - platform.end) * margin;
        }
        let first = 32, last = 0, nearFirst = 32, nearLast = 0;
        for (let i = 0; i < 32; i++) {
            cell.center.z = centre + direction * (i - 15.5);
            const dz = Math.abs(cell.center.z - eye.z);
            if (dz > span || !view.frustum.containsAabb(cell)) continue;
            if (cell.center.z - h.z > start && cell.center.z + h.z < stop) {
                exposed.center.z = cell.center.z;
                if (exposed.halfExtents.x <= 0 || !view.frustum.containsAabb(exposed)) continue;
            }
            first = Math.min(first, i);
            last = i + 1;
            if (dz <= near) {
                nearFirst = Math.min(nearFirst, i);
                nearLast = i + 1;
            }
        }
        if (first >= last) return false;
        command.add(0, offsets[last] - offsets[first], 1, offsets[first]);
        if (nearLast) {
            command.add(1, offsets[32 + nearLast] - offsets[32 + nearFirst], 1, offsets[32 + nearFirst]);
        }
        command.update(nearLast ? 2 : 1);
        return true;
    };
}

export async function verges() {
    let seed = 35312;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const middle = [await strip(rnd, 1.18, 2620, true), await strip(rnd, 1.18, 2620, true)];
    const verge = await strip(rnd, 1.55, 2560);
    const field = await strip(rnd, 6.8, 2630);
    const grass = sway(paint({ gloss: 0.035, cull: CULLFACE_NONE }), true);
    // Retain the verge sequence after replacing the first tile with the yard.
    rnd();
    rnd();
    return (detail, town, yard, rightRail, turnout) => {
        const direction = rnd() < 0.5 ? -1 : 1;
        const height = town ? 0.64 : 1;
        const plant = ({ mesh, offsets }, x, side, scale, platform) => {
            const row = draw('Wild grass', mesh, grass, detail, x, soil, 0, false);
            row.setLocalScale(side, height * scale, side * direction);
            clipStrip(row, offsets, platform);
        };
        const variant = rnd() < 0.5 ? 0 : 1;
        if (rightRail && !turnout) plant(middle[variant], 2.21, 1, 1);
        if (yard) plant(middle[1 - variant], -2.21, -1, 1);
        const z = detail.getPosition().z;
        for (const side of [-1, 1]) {
            const rail = side === 1 ? rightRail : yard ? -5.6 : 0;
            const bay = knapford[side < 0 ? 0 : 1];
            const platform = z > bay.start - 16 && z < bay.end + 16 ? bay :
                side < 0 && z > wayside.start - 16 && z < wayside.end + 16 ? wayside : null;
            plant(verge, rail + side * 2.21, side, 1, platform);
            if (town) plant(field, rail + side * 3.48, side, 0.8, platform);
        }
    };
}
