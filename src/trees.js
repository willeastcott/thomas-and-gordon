import { CULLFACE_NONE, Vec3 } from 'playcanvas';
import { Batch, camera, cos, draw, paint, PI, random, rod, sin, texture } from './engine.js';
import { sway } from './weather.js';

// Two sprays of leaves share a single cutout texture. Forks, bark and the
// larger branches are geometry, including the ones silhouetted against the sky.
function leafSprays() {
    const atlas = texture(1024, (g) => {
        function twig(x, y, a, length, width, depth) {
            g.save();
            g.translate(x, y);
            g.rotate(a);
            g.fillStyle = '#746048';
            g.beginPath();
            g.moveTo(-width, 0);
            g.lineTo(0, -length);
            g.lineTo(width, 0);
            g.fill();
            for (let i = 0; i < 8; i++) {
                const f = 0.21 + i * 0.11;
                const s = i % 2 ? 1 : -1;
                if (depth) {
                    const len = depth === 2 ? 172 - 64 * f : 82 - 35 * f;
                    twig(0, -length * f, s * random(0.55, 1.24), len * random(0.73, 1.15), width * 0.54, depth - 1);
                } else {
                    g.save();
                    g.translate(0, -length * f);
                    g.rotate(s * random(0.2, 1.7));
                    g.scale(random(0.39, 1.07), random(0.59, 1.3));
                    const l = random(0.45, 1);
                    for (const half of [-1, 1]) {
                        const light = half === 1 ? l : l * 0.77;
                        g.fillStyle = 'rgb(' + [219, 240, 182].map(c => Math.round(c * light)) + ')';
                        g.beginPath();
                        g.moveTo(0, 0);
                        g.bezierCurveTo(half * 12, -6, half * 10, -18, 0, -29);
                        g.lineTo(0, 0);
                        g.fill();
                    }
                    g.restore();
                }
            }
            g.restore();
        }
        twig(256, 504, 0, 395, 5, 2);
        twig(768, 504, 0, 375, 5, 2);
    }, 512);
    // The cards face many directions. Keep grazing-angle samples cheap.
    atlas.anisotropy = 2;
    return sway(paint({ diffuseMap: atlas, opacityMap: atlas, opacityMapChannel: 'a', alphaTest: 0.32,
        cull: CULLFACE_NONE, gloss: 0.06 }));
}

// Open the sprays out around a shoot in three dimensions. Vary normals from
// the dark inner branches to the sunlit edges, independent of the plane angle.
function spray(batch, start, end, size, colour, light) {
    const axis = end.clone().sub(start).normalize();
    const right = new Vec3().cross(axis, Math.abs(axis.y) < 0.95 ? Vec3.UP : Vec3.RIGHT).normalize();
    const side = new Vec3().cross(axis, right);
    const roll = random(0, PI * 2);
    right.mulScalar(cos(roll)).addScaled(side, sin(roll));
    const u = random() < 0.5 ? 0 : 0.5;
    const index = batch.p.length / 3;
    for (const tip of [0, 1]) {
        for (const sign of [-1, 1]) {
            const p = (tip ? end : start).clone().addScaled(right, size * sign);
            const n = new Vec3(0, 0.86, 0).addScaled(axis, 0.53).addScaled(right, sign * 0.49).normalize();
            batch.vertex(p.x, p.y, p.z, n.x, n.y, n.z, colour, light * (tip ? 1.25 : 0.65),
                u + (sign < 0 ? 0.002 : 0.498), tip ? 0.004 : 0.996);
        }
    }
    batch.f.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
}

// Smaller clusters behind the elms share a crown mesh. Splay the shoots
// outward around a shaded centre so the outline breaks up against the sky.
function crownMesh(colour) {
    const tips = new Batch();
    for (let i = 0; i < 72; i++) {
        const a = i * 2.4, y = 1.38 * (i / 72) - 0.39;
        const r = Math.sqrt(1 - y * y);
        const dir = new Vec3(r * cos(a), y, r * sin(a));
        const start = dir.clone().mulScalar(0.33);
        const end = dir.mulScalar(random(0.85, 1.22));
        end.y += 0.12;
        spray(tips, start, end, random(0.36, 0.57), colour, random(0.86, 1.08) + y * 0.21);
    }
    return tips.mesh();
}

// The same low bank of stems, leaf sprays and flowers can form a clipped
// 16 m hedge or irregular groups along the pond. Batch each material once.
function shrubs(wild = false) {
    const blooms = new Batch(), centres = [];
    const core = new Batch(), tips = new Batch();
    const colours = [0x809047, 0x7f873e, 0x66773b, 0x88984f];
    const flowers = [0xe6b64e, 0xfffcde, 0xd97545, 0xf6d973];
    function bush(x, base, z, height, j, width = 1) {
        core.blob(x, base - 0.07, z, 0.86 * width, height * 0.76, 1.06 * width, wild ? 0x344426 : 0x485927, 0.18, 4, 7);
        for (let i = 0; i < 22; i++) {
            const a = i * 2.4, y = (i + 1) / 22, r = width * Math.sqrt(1 - y * y);
            const reach = 1.39 * r * cos(a);
            const root = new Vec3(x + reach * 0.38, base + 0.42 * height * y - 0.16, z);
            const end = new Vec3(x + reach, base + height * y + random(-0.06, 0.19), z + r * sin(a));
            spray(tips, root, end, width * random(0.42, 0.74), colours[j % 4], random(0.88, 1.16));
            if (i % 6 === 3) {
                const cx = wild ? x + reach * 0.85 : end.x * 0.85, cy = base + (end.y - base) * 0.84;
                const petals = wild ? core : blooms;
                petals.blob(cx, cy, end.z, 0.045, 0.047, 0.044, flowers[j % 4], 0.12, 2, 4);
                while (centres.length < blooms.p.length) centres.push(cx, cy, end.z);
            }
        }
        // Untrimmed waterside shoots hang down over the shaded stems.
        if (wild) {
            for (let i = 0; i < 10; i++) {
                const a = i * 0.31 - 1.4;
                const dx = -width * cos(a), dz = width * sin(a);
                const stem = new Vec3(x + dx * 0.58, base + height * 0.71, z + dz * 0.73);
                const tip = new Vec3(x + dx * 1.26, base + random(-0.1, 0.42) * height, z + dz * 1.38);
                spray(tips, stem, tip, width * 0.52, colours[j % 4], random(0.82, 1.15));
            }
        }
    }
    return { core, tips, bush, blooms, centres };
}

export function createWoodland(bark) {
    const leaves = leafSprays();
    // Keep silhouettes, trunks and main branches at every distance. The
    // finer twigs and flowers contract to their centres before culling.
    // Use the main eye for shadows and mirrors as well as the colour pass.
    const reach = 33;
    const fine = sway(paint({ gloss: bark.gloss }));
    const chunks = fine.getShaderChunks();
    chunks.set('litUserDeclarationVS', `
        uniform vec4 railBreeze;
        uniform vec3 woodlandEye;
        attribute vec3 vertex_texCoord0;
    `);
    chunks.set('litUserMainEndVS', `
        float fade = smoothstep(14.0, ${reach}.0, distance(woodlandEye, dModelMatrix[3].xyz));
        vPositionW = (dModelMatrix * vec4(mix(vertex_position.xyz, vertex_texCoord0, fade), 1.0)).xyz;
        gl_Position = matrix_viewProjection * vec4(vPositionW, 1.0);
        ${chunks.get('litUserMainEndVS')}
    `);
    fine.shaderChunks.wgsl.set('litUserDeclarationVS', `
        uniform railBreeze: vec4f;
        uniform woodlandEye: vec3f;
        attribute vertex_texCoord0: vec3f;
    `);
    fine.shaderChunks.wgsl.set('litUserMainEndVS', `
        let fade = smoothstep(14.0, ${reach}.0, distance(uniform.woodlandEye, dModelMatrix[3].xyz));
        output.vPositionW = (dModelMatrix * vec4f(mix(vertex_position.xyz, vertex_texCoord0, fade), 1.0)).xyz;
        output.position = uniform.matrix_viewProjection * vec4f(output.vPositionW, 1.0);
        ${fine.shaderChunks.wgsl.get('litUserMainEndVS')}
    `);
    const eye = new Float32Array(3);
    fine.setParameter('woodlandEye', eye);
    fine.update();
    // The source transform is also available on every static instance.
    // No extra entities or per-frame updates for out-of-view trees.
    fine.visibleAt = (matrix) => {
        const dx = matrix[12] - eye[0], dy = matrix[13] - eye[1], dz = matrix[14] - eye[2];
        return dx * dx + dy * dy + dz * dz < reach * reach;
    };
    function animate() {
        const p = camera.getPosition();
        eye[0] = p.x;
        eye[1] = p.y;
        eye[2] = p.z;
    }
    const branch = (b, from, to, w, tip) => rod(b, [from.x, from.y, from.z], [to.x, to.y, to.z], w, 0x513f30, tip, 5);
    function elm(colour) {
        const wood = new Batch(), crown = new Batch(), twigs = new Batch(), centres = [];
        const trunk = new Vec3(random(-0.4, 0.4), 4.9, random(-0.3, 0.3));
        branch(wood, new Vec3(0, -0.1, 0), trunk, 0.37, 0.13);
        for (let i = 0; i < 20; i++) {
            const t = i / 20, a = i * 2.4;
            const r = random(2.1, 3.43) * Math.sqrt(1 - t * t);
            const fork = new Vec3(r * cos(a), 3.1 + t * 4.2 + random(-0.57, 0.49), r * sin(a));
            const base = trunk.clone().mulScalar(0.31 + t * 0.68);
            branch(wood, base, fork, 0.133, 0.048);
            for (let j = -1; j <= 1; j++) {
                const angle = a + j * 1.17;
                const end = fork.clone().add(new Vec3(0.94 * cos(angle), random(0.05, 1.3), 0.94 * sin(angle)));
                branch(twigs, fork, end, 0.05, 0.013);
                while (centres.length < twigs.p.length) centres.push(fork.x, fork.y, fork.z, end.x, end.y, end.z);
                for (let k = 0; k < 5; k++) {
                    const d = angle + k * 2.4;
                    const dest = end.clone().add(new Vec3(1.37 * cos(d), random(-1.06, 1.84), 1.37 * sin(d)));
                    spray(crown, end, dest, random(0.91, 1.37), colour, random(0.81, 1.24) + t * 0.23);
                }
            }
        }
        return [wood.mesh(), crown.mesh(), twigs.mesh(false, centres)];
    }
    const elms = [0x8c955d, 0x657847, 0x78844c, 0x93904e].map(elm);
    const crowns = [0x788647, 0x657947].map(crownMesh);
    const row = shrubs();
    for (let j = 0; j < 19; j++) {
        row.bush(random(-0.31, 0.31), 0, (j - 9) * 0.86, random(0.94, 1.54), j);
    }
    const bank = row.core.mesh(), shoots = row.tips.mesh(), flowers = row.blooms.mesh(false, row.centres);
    function undergrowth(parent, place) {
        const { core, tips, bush } = shrubs(true);
        place(bush);
        return [core.add(parent, bark).render, tips.add(parent, leaves, false).render];
    }
    function hedge(parent, x, y, z, angle = 0) {
        draw('Hedge', bank, bark, parent, x, y, z).setLocalEulerAngles(0, angle, 0);
        draw('Hedge', flowers, fine, parent, x, y, z).setLocalEulerAngles(0, angle, 0);
        draw('Hedge', shoots, leaves, parent, x, y, z, false).setLocalEulerAngles(0, angle, 0);
    }
    function plant(parent, x, y, z, width, height, turn, variant) {
        const [wood, crown, twigs] = elms[Math.floor(variant * elms.length)];
        for (const tree of [
            draw('Elm', wood, bark, parent, x, y, z),
            draw('Elm', crown, leaves, parent, x, y, z),
            draw('Elm', twigs, fine, parent, x, y, z)
        ]) {
            tree.setLocalScale(width, height, width);
            tree.setLocalEulerAngles(0, turn, 0);
        }
    }
    const trees = parent => (x, z, scale) => {
        const variant = random();
        plant(parent, x, -0.34, z, scale, scale * random(0.9, 1.22), random(0, 360), variant);
    };
    function thicket(parent, x, y, z, radius, height, index) {
        const tips = draw('Elm', crowns[index % crowns.length], leaves, parent, x, y, z, false);
        tips.setLocalScale(radius, height, radius);
        tips.setLocalEulerAngles(0, index * 137.5, 0);
    }
    function bough(parent, x, y, z, direction, length) {
        const wood = new Batch(), crown = new Batch();
        const base = new Vec3(x, y, z);
        const tip = new Vec3(x + direction * length, y + 1.4, z - 1.2);
        branch(wood, base, tip, 0.17, 0.036);
        for (let i = 0; i < 19; i++) {
            const root = new Vec3().lerp(base, tip, i / 19);
            const fork = root.clone().add(new Vec3(direction * random(0.3, 1.12), random(-1.2, 0.94), random(-1.28, 1.1)));
            branch(wood, root, fork, 0.045, 0.012);
            for (let j = 0; j < 5; j++) {
                const end = fork.clone().add(new Vec3(direction * random(0.12, 1.26), random(-1.1, 0.98), random(-0.87, 0.91)));
                spray(crown, fork, end, 0.77, j % 2 ? 0x838752 : 0x64713b, random(0.74, 1.22));
            }
        }
        wood.add(parent, bark);
        crown.add(parent, leaves);
    }
    return { trees, bough, plant, thicket, hedge, undergrowth, animate };
}
