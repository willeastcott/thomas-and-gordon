import { Batch, draw, paint, random, rod, texture, PI, cos, sin, withSeed } from './engine.js';

const water = -1.13;
const pondX = -145;
const edge = z => -95 + 1.65 * sin(0.47 * z) + 1.21 * sin(0.93 * z) + 0.3 * cos(2.4 * z);

function bank(set, grass, woodland) {
    const turf = new Batch(), track = new Batch();
    track.box(0, -0.29, 0, 4.52, 0.435, 220, 0x645443);
    track.add(set, undefined, false);
    // Ease the pasture into the water with a darker, steeper wet edge.
    const profile = [
        [-0.26, water - 0.23, -0.8, 0x6a4835], [0, water, -0.72, 0x866044],
        [0.48, -0.81, -0.47, 0xd5ac7d], [1.73, -0.54, -0.14, 0xe9e5c4],
        [3.51, -0.38, 0, 0xffffff]
    ];
    const millSteps = 25;
    const stride = profile.length + millSteps + 2;
    for (let j = 0; j <= 268; j++) {
        // Extend the distant field past both edges of the camera frustum.
        const z = j === 0 ? -113 : j === 268 ? 113 : (j - 134) * 0.35;
        for (const [offset, y, nx, colour] of profile) {
            turf.vertex(edge(z) + offset, y, z, nx, Math.sqrt(1 - nx * nx), 0, colour);
        }
        // Ground the tower, doorstep and cartwheel with contact shade.
        for (let i = 0; i <= millSteps; i++) {
            const x = -87 + i * 0.5;
            const wall = Math.hypot(x + 80, z - 13.31) - 3.4;
            const step = Math.hypot(x + 82.4, z - 10.37) - 1.34;
            const light = 1 - 0.62 * Math.exp(-1.47 * Math.max(0, Math.min(step, wall)));
            turf.vertex(x, -0.38, z, 0, 1, 0, 0xffffff, light);
        }
        turf.vertex(40, -0.38, z, 0, 1, 0, 0xffffff);
        if (!j) continue;
        for (let i = 0; i < stride - 1; i++) {
            const k = j * stride + i;
            turf.f.push(k - stride, k, k + 1, k - stride, k + 1, k + 1 - stride);
        }
    }

    const plants = woodland.undergrowth(set, bush => {
        // Leave the path to the mill open, and break up the skyline so the
        // passing branch train is still visible over the hedge.
        for (let row = 0; row < 2; row++) {
            for (let z = -36; z < 36; z += random(0.76, 1.6)) {
                const x = row ? edge(z) + random(1.25, 3.3) : random(-89, -85);
                const path = Math.abs(z - (x + 145) * 0.168);
                if (path < 2.45 || random() < 0.13) continue;
                const h = random(0.72, 1.42) + 0.39 * cos(z * 0.55) + 0.23 * sin(1.35 * z);
                bush(x, row ? -0.55 : -0.38, z, row ? h * 0.73 : h, Math.floor(random(0, 4)), random(0.75, 1.39));
            }
        }
        // A deeper row fills the gaps in the far side of the hedgerow.
        for (let z = -36; z < 36; z += random(1.34, 2.12)) {
            if (z > 7.7 && z < 16.7) continue;
            bush(random(-83, -81), -0.38, z, random(1.1, 2.03), 2, random(1.32, 1.95));
        }
        for (const [x, z, h] of [[-84, 15, 0.72], [-83, 16, 1.1], [-84.5, 8.53, 0.45], [-83, 8.26, 0.72]]) {
            bush(x, -0.38, z, h, 0, 0.8);
        }
    });
    return [turf.add(set, grass, false).render, ...plants];
}

function rushes(batch, x, z, height, radius) {
    const palette = sin(x * 2 + z) > 0.27 ?
        [0x506326, 0x59712c, 0x82803b, 0x675a24, 0x585327, 0x354a27] :
        [0x784023, 0x95602c, 0x794424, 0xa77734, 0x6a6128, 0x694826];
    for (let i = 0; i < 53; i++) {
        const a = i * 2.4;
        const dx = radius * random(0.15, 1.0) * cos(a), dz = radius * random(0.12, 1.0) * sin(a);
        const h = height * random(0.4, 1.31);
        const colour = palette[i % palette.length];
        const u = x + dx * 0.86, v = z + dz * 0.96;
        if (i % 7 === 0) {
            const top = [u + dx * 0.34, water + h, v + dz * 0.35];
            rod(batch, [u, water, v], top, 0.021, colour, 0.013, 3);
            rod(batch, top, [top[0] + dx * 0.06, top[1] + h * 0.18, top[2] + dz * 0.06], 0.044, 0x723818, 0.036, 5);
        } else {
            // Long leaves arch out beyond the upright seed heads.
            const k = batch.p.length / 3;
            const w = random(0.009, 0.036);
            const reach = random(0.2, 1.3);
            for (const side of [-1, 1]) {
                batch.vertex(u, water, v + side * w, -0.8, 0.6, 0, colour, 0.32);
                batch.vertex(u + dx * 0.29, water + 0.45 * h, v + dz * 0.37 * reach + side * w * 0.72, -0.7, 0.5, 0.51 * sin(a), colour, 0.85);
            }
            batch.vertex(u + dx * reach, water + h * 0.77, v + dz * reach, -0.4, 0.9, 0.1, colour, 1.14);
            batch.f.push(k, k + 2, k + 1, k + 1, k + 2, k + 3, k + 1, k + 3, k + 4);
        }
    }
}

function lily(pads, x, z, r) {
    const colour = [0x536d35, 0x74843b, 0x496330, 0x555f2b][Math.floor(random(0, 4))];
    const start = random(0, 2 * PI), k = pads.p.length / 3;
    const y = water + random(0.006, 0.019);
    pads.vertex(x, y, z, 0, 1, 0, colour, 0.74);
    for (let i = 0; i <= 12; i++) {
        const a = start + i * 0.49;
        const u = cos(a), v = -sin(a);
        pads.vertex(x + u * r, y + r * (0.09 + 0.06 * sin(3 * a)), z + v * r * 0.89, -0.18 * u, 1, -0.16 * v, colour);
        if (i) pads.f.push(k, k + i, k + i + 1);
    }
}

export function shoreline(set, grass, leaf, woodland) {
    // Replanting the hedge must leave the reed islands and lily pads in place.
    const scenery = withSeed(2061777158, () => bank(set, grass, woodland));
    const reeds = new Batch(), pads = new Batch();
    // Bake shelter and contact shade in pond coordinates, so the water
    // stays quiet at the base of each clump and around the lily pads.
    const shade = withSeed(404221152, () => texture(512, (ctx, size) => {
        ctx.scale(size / 64, size / 64);
        ctx.translate(-pondX, 32);
        function shadow(x, z, r, strength) {
            const falloff = ctx.createRadialGradient(x, z, 0, x, z, r);
            falloff.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
            falloff.addColorStop(1, 'transparent');
            ctx.fillStyle = falloff;
            ctx.fillRect(x - r, z - r, r * 2, r * 2);
        }
        // Low rushes fringing the far bank, with taller islands framing
        // the reflection of the sails in the open water.
        for (let z = -30; z < 30; z += random(0.46, 1.67)) {
            const x = edge(z) - random(0.23, 1.47);
            rushes(reeds, x, z, random(0.34, 0.86), 0.64);
            shadow(x, z, 2.5, 0.73);
        }
        for (const [cx, cz, count, h] of [
            [-107, -15.3, 5, 1.24], [-114, -8.7, 6, 1.49], [-105, -3.2, 4, 1.13],
            [-113, 1.2, 3, 1.08], [-106, 15.6, 6, 1.35], [-121, 10.1, 4, 1.09],
            [-125, -10.5, 5, 1.65], [-127, -4.7, 3, 0.96], [-129, 8.89, 3, 1.36], [-107, -22.3, 4, 1.6], [-115, 15.58, 4, 1.34]
        ]) {
            for (let j = 0; j < count; j++) {
                const x = cx + random(-1, 1), z = cz + random(-1.78, 1.78);
                rushes(reeds, x, z, h * random(0.47, 1.32), random(0.56, 1.17));
                shadow(x, z, 1.7, 0.95);
            }
        }
        for (let j = 0; j < 51; j++) {
            const x = random(-130, -102), z = random(-0.49, 0.49) * (x + 145);
            if (Math.abs(z - (x + 145) * 0.2) < 1.89) continue;
            for (let i = 0; i < 8; i++) {
                const u = x + random(-1.24, 1.24), v = z + random(-1.22, 1.22);
                const r = random(0.12, 0.355);
                lily(pads, u, v, r);
                shadow(u, v, r * 1.77, 0.9);
            }
        }
    }));
    for (const [x, z] of [[-124, -1.32], [-117, -11.81], [-121, 8.42]]) {
        lily(pads, x, z, 0.35);
        for (let i = 0; i < 7; i++) {
            const a = i * 2 * PI / 7;
            pads.blob(x + 0.08 * cos(a), water + 0.087, z + 0.08 * sin(a), 0.065, 0.079, 0.06, 0xfff0d7, 0.12, 3, 5);
        }
        pads.blob(x, water + 0.15, z, 0.076, 0.052, 0.076, 0xf3b12c, 0.07, 3, 6);
    }
    pads.add(set, leaf, false);
    scenery.push(draw('Reeds', reeds.mesh(), leaf, set).render);
    return { scenery, water, material: image => pondSurface(image, shade, set.getPosition().z) };
}

// The planar camera captures the banks, sails and reeds. Its transparent
// pixels look into the same DynamicSky environment as the train's paint.
function pondSurface(image, shade, z) {
    const surface = paint({ gloss: 0.96 });
    surface.shaderChunksVersion = '2.25';
    surface.getShaderChunks().set('combinePS', `
        uniform sampler2D pond;
        uniform sampler2D shelter;
        uniform vec4 railBreeze;
        uniform vec2 pondOrigin;

        // A short, damped wave train behind an expanding ripple.
        vec2 ring(vec2 p, float age) {
            float r = length(p);
            float d = r - age * 0.82;
            float amount = smoothstep(0.0, 0.36, age) * (1.0 - smoothstep(1.0, 3.2, age));
            return p / max(r, 0.01) * (amount * cos(24.0*d) * exp(-15.0*d*d));
        }

        vec3 combineColor(vec3 albedo, vec3 sheenSpecularity, float clearcoatSpecularity) {
            vec4 screen = matrix_viewProjection * vec4(vPositionW, 1.0);
            vec2 uv = 0.5 + screen.xy / screen.w * vec2(0.5, -0.5);
            vec2 p = vPositionW.xz - pondOrigin;
            float shade = texture2D(shelter, (p + vec2(0.0, 32.0)) / 64.0).a;
            float t = railBreeze.x;
            vec2 wind = railBreeze.yz;
            float phase = dot(p, wind);
            float chop = sin(phase * 2.4 - 1.81*t + sin(p.y*1.35 - t*0.52));
            float crossWave = sin(dot(p, vec2(4.7, 1.58)) + t*2.7 + 1.03*chop);
            float fine = sin(phase * 9.7 - 3.96*t + 1.65*crossWave) * (1.0 - smoothstep(0.13, 0.38, fwidth(p.x)));
            vec2 slope = wind * (chop + fine * 0.51) + vec2(0.89, 0.32) * crossWave;
            slope *= 0.41 + 0.24 * railBreeze.w;
            vec2 rings = ring(p - vec2(23.1, 0.9), mod(t, 6.7)) + ring(p - vec2(28.6, -10.9), mod(t+3.1, 8.5));
            slope += 1.38 * rings;
            slope *= 1.0 - 0.86 * shade;

            vec3 eye = normalize(view_position - vPositionW);
            vec3 normal = normalize(vec3(slope.x * 0.011, 1.0, slope.y * 0.011));
            vec3 sky = vec3(0.37, 0.54, 0.69);
            #ifdef LIT_REFLECTIONS
                sky = calcReflection(reflect(-eye, normal), 0.98);
            #endif
            uv += vec2(slope.y * 0.0038, slope.x * 0.0065);
            vec4 scene = texture2D(pond, uv);
            vec3 reflection = scene.rgb + (1.0 - scene.a) * sky * vec3(0.74, 0.92, 1.14);
            float fresnel = 0.076 + 0.72 * pow(1.0 - clamp(dot(eye, normal), 0.0, 1.0), 5.0);
            vec3 below = vec3(0.008, 0.042, 0.046) + 0.018 * max(0.0, -rings.x);
            return mix(below, reflection, fresnel) * (1.0 - 0.6 * shade);
        }
    `);
    surface.shaderChunks.wgsl.set('combinePS', `
        var pond: texture_2d<f32>;
        var pondSampler: sampler;
        var shelter: texture_2d<f32>;
        var shelterSampler: sampler;
        uniform railBreeze: vec4f;
        uniform pondOrigin: vec2f;

        // A short, damped wave train behind an expanding ripple.
        fn ring(p: vec2f, age: f32) -> vec2f {
            let r = length(p);
            let d = r - age * 0.82;
            let amount = smoothstep(0.0, 0.36, age) * (1.0 - smoothstep(1.0, 3.2, age));
            return p / max(r, 0.01) * (amount * cos(24.0*d) * exp(-15.0*d*d));
        }

        fn combineColor(albedo: vec3f, sheenSpecularity: vec3f, clearcoatSpecularity: f32) -> vec3f {
            let screen = uniform.matrix_viewProjection * vec4f(vPositionW, 1.0);
            var uv = 0.5 + screen.xy / screen.w * 0.5;
            let p = vPositionW.xz - uniform.pondOrigin;
            let shade = textureSample(shelter, shelterSampler, (p + vec2f(0.0, 32.0)) / 64.0).a;
            let t = uniform.railBreeze.x;
            let wind = uniform.railBreeze.yz;
            let phase = dot(p, wind);
            let chop = sin(phase * 2.4 - 1.81*t + sin(p.y*1.35 - t*0.52));
            let crossWave = sin(dot(p, vec2f(4.7, 1.58)) + t*2.7 + 1.03*chop);
            let fine = sin(phase * 9.7 - 3.96*t + 1.65*crossWave) * (1.0 - smoothstep(0.13, 0.38, fwidth(p.x)));
            var slope = wind * (chop + fine * 0.51) + vec2f(0.89, 0.32) * crossWave;
            slope *= 0.41 + 0.24 * uniform.railBreeze.w;
            let rings = ring(p - vec2f(23.1, 0.9), (t % 6.7)) + ring(p - vec2f(28.6, -10.9), ((t + 3.1) % 8.5));
            slope += 1.38 * rings;
            slope *= 1.0 - 0.86 * shade;

            let eye = normalize(uniform.view_position - vPositionW);
            let normal = normalize(vec3f(slope.x * 0.011, 1.0, slope.y * 0.011));
            var sky = vec3f(0.37, 0.54, 0.69);
            #ifdef LIT_REFLECTIONS
                sky = calcReflection(reflect(-eye, normal), 0.98);
            #endif
            uv += vec2f(slope.y * 0.0038, -slope.x * 0.0065);
            let scene = textureSample(pond, pondSampler, uv);
            let reflection = scene.rgb + (1.0 - scene.a) * sky * vec3f(0.74, 0.92, 1.14);
            let fresnel = 0.076 + 0.72 * pow(1.0 - clamp(dot(eye, normal), 0.0, 1.0), 5.0);
            let below = vec3f(0.008, 0.042, 0.046) + 0.018 * max(0.0, -rings.x);
            return mix(below, reflection, fresnel) * (1.0 - 0.6 * shade);
        }
    `);
    surface.setParameter('pond', image);
    surface.setParameter('shelter', shade);
    surface.setParameter('pondOrigin', new Float32Array([pondX, z]));
    surface.update();
    return surface;
}
