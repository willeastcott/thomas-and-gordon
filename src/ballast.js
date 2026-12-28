import { ADDRESS_REPEAT, BoundingBox, PIXELFORMAT_RGBA8, PIXELFORMAT_SRGBA8, Texture } from 'playcanvas';
import { app, paint, draw, Batch, abs, clamp, cos, sin, PI, range } from './engine.js';
import { turnoutZ, railX } from './siding.js';

// Generate one seamless patch of crushed stone, then reuse it on every
// 32 m track section. No downloads or image decoding on the render path.
const tileSize = 3.2;
const palette = [0x93887d, 0x9f948a, 0x766f68, 0x857a72, 0xb7aa9c, 0x68676a, 0x99928a, 0xa59584];

function crushedStone(random) {
    const size = 1024;
    const mask = size - 1;
    const index = (x, y) => (y & mask) * size + (x & mask);
    const height = new Float32Array(size * size);
    const colour = new Uint32Array(size * size);
    // Each chip is cut by five steep sides and a sloping top. Keep the
    // highest exposed facet at each pixel, wrapping the stone at tile edges.
    const nx = [],
        ny = [],
        cut = [];
    for (let k = 0; k < 10700; k++) {
        const x = Math.floor(random() * size),
            y = Math.floor(random() * size);
        const angle = random() * 2 * PI;
        const radius = 4.9 + random() ** 2 * 10.4;
        const top = 2.8 + radius * (0.32 + 0.39 * random());
        const dx = 0.8 * random() - 0.4,
            dy = 0.8 * random() - 0.4;
        const paint = palette[Math.floor(random() * palette.length)];
        for (let j = 0; j < 5; j++) {
            const a = angle + ((j + 0.31 * random()) * 2 * PI) / 5;
            nx[j] = cos(a);
            ny[j] = sin(a);
            cut[j] = radius * (0.58 + 0.47 * random());
        }
        const extent = Math.ceil(1.58 * radius);
        for (let b = -extent; b <= extent; b++) {
            for (let a = -extent; a <= extent; a++) {
                const p = index(x + a, y + b);
                let h = top + dx * a + dy * b;
                for (let j = 0; j < 5 && h > height[p]; j++) h = Math.min(h, (cut[j] + nx[j] * a + ny[j] * b) * 1.58);
                if (h > height[p]) {
                    height[p] = h;
                    colour[p] = paint;
                }
            }
        }
    }
    function map(name, format) {
        return new Texture(app.graphicsDevice, {
            name,
            width: size,
            height: size,
            format,
            mipmaps: true,
            anisotropy: 8,
            addressU: ADDRESS_REPEAT,
            addressV: ADDRESS_REPEAT
        });
    }
    const diffuseMap = map('Granite and cinders', PIXELFORMAT_SRGBA8);
    const normalMap = map('Fracture planes', PIXELFORMAT_RGBA8);
    const diffuse = diffuseMap.lock(),
        normal = normalMap.lock();
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const p = index(x, y);
            const c = colour[p] || 0x68554a;
            const h = height[p];
            const darken = 0.49 + 0.58 * clamp(h / 6.8) + 0.14 * random();
            const u = (height[index(x - 1, y)] - height[index(x + 1, y)]) * 0.52;
            const v = (height[index(x, y - 1)] - height[index(x, y + 1)]) * 0.52;
            const fac = 127 / Math.hypot(u, v, 1);
            diffuse[4 * p] = (c >> 16) * darken;
            diffuse[4 * p + 1] = ((c >> 8) & 255) * darken;
            diffuse[4 * p + 2] = (c & 255) * darken;
            diffuse[4 * p + 3] = 255;
            normal[4 * p] = 128 + fac * u;
            normal[4 * p + 1] = 128 + fac * v;
            normal[4 * p + 2] = 128 + fac;
            normal[4 * p + 3] = 255;
        }
    }
    diffuseMap.unlock();
    normalMap.unlock();
    return paint({ diffuseMap, normalMap, bumpiness: 0.72, gloss: 0.07 });
}

// A slightly uneven shoulder drops into the grass. The profile repeats
// across section boundaries and the stones share the same height function.
function profile(x, z) {
    const a = abs(x);
    const phase = (z * 2 * PI) / 32;
    const edge = 1.77 + 0.051 * sin(phase * 13 + x) + 0.035 * cos(phase * 33 - x);
    return (
        -0.214 -
        0.176 * clamp((a - edge) / 0.714) +
        0.009 * sin(35 * phase + x * 6.8) +
        0.006 * cos(57 * phase - x * 13)
    );
}

function embankment(random, turnout = 0, distant = false) {
    const bed = new Batch();
    const half = [0, 0.26, 0.51, 0.78, 0.91, 1.065, 1.22, 1.4, 1.58, 1.67, 1.79, 1.942, 2.1, 2.27, 2.43, 2.61];
    const section = [
        ...half
            .slice(1)
            .reverse()
            .map((x) => -x),
        ...half
    ];
    // Sample the sleeper centres and the gaps on distant straight track.
    // Keep every vertex across the ends so mixed resolutions still meet.
    const rows = distant ? [0, 0.4] : [0, 0.116, 0.217, 0.263, 0.4, 0.537, 0.583, 0.684];
    for (let i = 0; i <= 40 * rows.length; i++) {
        const row = rows[i % rows.length];
        const z = Math.floor(i / rows.length) * 0.8 + row - 16;
        const gap = abs(row - 0.4);
        // Extend the shoulder under the two long lever timbers. Keep
        // the stone texture at the same scale across the wider bed.
        const pad = turnout > 0 ? 2.16 * range(z, -16, -15.75) * range(z, -13.6, -14.5) : 0;
        for (let j = 0; j < section.length; j++) {
            const x = section[j],
                a = abs(x);
            const offset = x + pad * range(x, 1.22, 1.76);
            const tilt = 0.25 * range(a, 1.72, 1.95);
            const slope = Math.hypot(1, tilt);
            const soot = (1 - range(gap, 0.139, 0.31)) * (1 - range(a, 1.65, 1.78));
            const rust = 1 - range(abs(a - 1.065), 0.06, 0.41);
            const shade =
                (0.92 + 0.078 * random()) * (1 - 0.4 * soot) * (1 - 0.18 * rust) * (1 - 0.33 * range(a, 2.19, 2.55));
            const c = rust > 0.38 ? 0xffd5bd : a < 0.44 ? 0xe9e3da : 0xffffff;
            const k = bed.p.length / 3,
                prev = k - section.length;
            bed.vertex(
                turnout ? railX(offset, turnoutZ + z * Math.sign(turnout), abs(turnout)) : x,
                profile(x, z) - (turnout ? 0.025 * range(z * Math.sign(turnout), 8, 0) : 0),
                z,
                (Math.sign(x) * tilt) / slope,
                1 / slope,
                0,
                c,
                shade,
                (offset + 0.027 * sin((z * PI) / 2)) / tileSize,
                (-z + 0.034 * cos(6 * x)) / tileSize
            );
            if (i && j) bed.f.push(prev - 1, k - 1, prev, prev, k - 1, k);
        }
    }
    return bed.mesh(true);
}

// True facets in the foreground break the silhouette beside the sleepers.
// Keep the tips below the running surface and clear of the wheel flanges.
function looseStone(random) {
    const stone = new Batch();
    const rows = Array.from({ length: 32 }, () => []);
    for (let k = 0; k < 3560; k++) {
        const side = random() < 0.5 ? -1 : 1;
        const x = side * (k % 2 ? 1.64 + random() * 0.935 : random() * 1.74);
        const z = (random() - 0.5) * 31.88;
        if (abs(abs(x) - 1.065) < 0.112 || (abs(x) < 1.645 && abs(z - Math.round(z / 0.8) * 0.8) > 0.26)) continue;
        stone.f = rows[Math.floor(z + 16)];
        const y = Math.max(-0.366, profile(x, z));
        const radius = 0.022 + random() * 0.035;
        const c = palette[Math.floor(random() * palette.length)];
        const a = random() * 2 * PI;
        const ring = [],
            cap = [];
        const skew = 0.25 * sin(a * 3);
        for (let j = 0; j < 5; j++) {
            const angle = a + ((j + 0.34 * random()) * 2 * PI) / 5;
            const dx = radius * cos(angle),
                dz = radius * 0.79 * sin(angle);
            const surface = Math.max(-0.366, profile(x + dx, z + dz));
            ring.push([x + dx, surface - radius * (0.1 + random() * 0.43), z + dz]);
            cap.push([x + dx * 0.53, y + radius * 0.37 + dx * skew, z + dz * 0.53]);
        }
        // Three broad top facets above a darker, fractured base.
        function face(p, q, r, base) {
            const u = q[0] - p[0],
                v = q[1] - p[1],
                w = q[2] - p[2];
            const dx = r[0] - p[0],
                dy = r[1] - p[1],
                dz = r[2] - p[2];
            const nx = v * dz - w * dy,
                ny = w * dx - u * dz,
                nz = u * dy - v * dx;
            const len = Math.hypot(nx, ny, nz);
            const n = [nx / len, ny / len, nz / len];
            const start = stone.p.length / 3;
            stone.vertex(...p, ...n, c, 0.98);
            stone.vertex(...q, ...n, c, base === 2 ? 0.49 : 0.98);
            stone.vertex(...r, ...n, c, base ? 0.49 : 0.98);
            stone.f.push(start, start + 1, start + 2);
        }
        for (let j = 0; j < 5; j++) {
            const l = (j + 1) % 5;
            face(cap[j], ring[l], ring[j], 2);
            face(cap[j], cap[l], ring[l], 1);
            if (j > 0 && j < 4) face(cap[0], cap[l], cap[j], 0);
        }
    }
    const offsets = [0];
    stone.f = [];
    for (const row of rows) {
        stone.f.push(...row);
        offsets.push(stone.f.length);
    }
    return { mesh: stone.mesh(), offsets };
}

// Fade the actual relief into the normal-mapped surface before omitting a
// metre of indices. The lowest exposed surface is the turf at -0.366 m.
const stoneReach = 15;

function graniteMaterial() {
    const granite = paint({ gloss: 0.09 });
    granite.movesVertices = true;
    granite.shaderChunksVersion = '2.25';
    const chunks = granite.getShaderChunks();
    chunks.set('litUserDeclarationVS', 'uniform vec3 view_position;');
    chunks.set('litUserMainEndVS', `
        float fade = smoothstep(9.0, ${stoneReach}.0, distance(view_position, vPositionW));
        // Most tips are buried after 5 cm. Finish below even the grass
        // plane where the broken shoulder meets the verge.
        float sink = fade * (0.065 + 0.17 * fade * fade * fade);
        vPositionW.y -= sink;
        gl_Position -= matrix_viewProjection[1] * sink;
        #ifdef LINEAR_DEPTH
            vLinearDepth = gl_Position.w;
        #endif
    `);
    granite.shaderChunks.wgsl.set('litUserDeclarationVS', 'uniform view_position: vec3f;');
    granite.shaderChunks.wgsl.set('litUserMainEndVS', `
        let fade = smoothstep(9.0, ${stoneReach}.0, distance(uniform.view_position, output.vPositionW));
        // Most tips are buried after 5 cm. Finish below even the grass
        // plane where the broken shoulder meets the verge.
        let sink = fade * (0.065 + 0.17 * fade * fade * fade);
        output.vPositionW.y -= sink;
        output.position -= uniform.matrix_viewProjection[1] * sink;
        #ifdef LINEAR_DEPTH
            output.vLinearDepth = output.position.w;
        #endif
    `);
    granite.update();
    return granite;
}

// The camera often sees only a few metres of either road at Knapford.
// Both passes can share one range because the ballast casts no shadows
// and is excluded from the window mirror.
function clipBed(entity, offsets, reach = Infinity) {
    const mi = entity.render.meshInstances[0];
    const cmd = mi.setMultiDraw(null, 1);
    const cell = new BoundingBox();
    mi.isVisibleFunc = (view) => {
        if (!view.frustum.containsAabb(mi.aabb)) return false;
        cell.copy(mi.aabb);
        const centre = entity.getPosition().z;
        const rows = offsets.length - 1;
        const step = 32 / rows;
        // Include stones straddling a boundary.
        cell.halfExtents.z = step * 0.5 + 0.06;
        const eye = view.node.getPosition();
        const dx = Math.max(0, abs(eye.x - cell.center.x) - cell.halfExtents.x);
        if (dx >= reach) return false;
        const span = Math.sqrt(reach * reach - dx * dx) + cell.halfExtents.z;
        // The frustum is convex. Trim both ends and keep one contiguous
        // draw without testing every sleeper along an exposed length.
        const first = centre - 16 + step * 0.5;
        let start = Math.max(0, Math.ceil((eye.z - span - first) / step));
        let end = Math.min(rows, Math.floor((eye.z + span - first) / step) + 1);
        while (start < end) {
            cell.center.z = first + start * step;
            if (view.frustum.containsAabb(cell)) break;
            start++;
        }
        if (start >= end) return false;
        while (end > start + 1) {
            cell.center.z = first + (end - 1) * step;
            if (view.frustum.containsAabb(cell)) break;
            end--;
        }
        cmd.add(0, offsets[end] - offsets[start], 1, offsets[start]);
        cmd.update(1);
        return true;
    };
}

export function permanentWay() {
    let seed = 89391;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const ballast = crushedStone(random),
        bed = embankment(random),
        loose = looseStone(random);
    const granite = graniteMaterial();
    const sleepers = Array.from({ length: 41 }, (_, i) => i * bed.primitive[0].count / 40);
    let distantBed;
    const place = (tile, x, offset, far = null, turnout = 0) => {
        const bank = draw('Ballast', turnout ? embankment(random, turnout) : bed, ballast, tile, x, 0, offset, false);
        if (!turnout) {
            const stones = draw('Loose stone', loose.mesh, granite, tile, x, 0, offset, false);
            clipBed(stones, loose.offsets, stoneReach);
            clipBed(bank, sleepers);
        }
        if (far) {
            distantBed ??= embankment(() => 0.5, 0, true);
            draw('Ballast', distantBed, ballast, far, x, 0, offset, false);
        }
    };
    return { place, stone: ballast };
}
