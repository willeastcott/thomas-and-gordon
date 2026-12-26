import * as pc from 'playcanvas';
import { Batch, cos, draw, paint, PI, random, sin, texture } from './engine.js';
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
    return sway(paint({ diffuseMap: atlas, opacityMap: atlas, opacityMapChannel: 'a', alphaTest: 0.32,
        cull: pc.CULLFACE_NONE, gloss: 0.06 }));
}

// Open the sprays out around a shoot in three dimensions. Vary normals from
// the dark inner branches to the sunlit edges, independent of the plane angle.
function spray(batch, start, end, size, colour, light) {
    const axis = end.clone().sub(start).normalize();
    const right = new pc.Vec3().cross(axis, Math.abs(axis.y) < 0.95 ? pc.Vec3.UP : pc.Vec3.RIGHT).normalize();
    const side = new pc.Vec3().cross(axis, right);
    const roll = random(0, PI * 2);
    right.mulScalar(cos(roll)).addScaled(side, sin(roll));
    const u = random() < 0.5 ? 0 : 0.5;
    const index = batch.p.length / 3;
    for (const tip of [0, 1]) {
        for (const sign of [-1, 1]) {
            const p = (tip ? end : start).clone().addScaled(right, size * sign);
            const n = new pc.Vec3(0, 0.86, 0).addScaled(axis, 0.53).addScaled(right, sign * 0.49).normalize();
            batch.vertex(p.x, p.y, p.z, n.x, n.y, n.z, colour, light * (tip ? 1.25 : 0.65),
                u + (sign < 0 ? 0.002 : 0.498), tip ? 0.004 : 0.996);
        }
    }
    batch.f.push(index, index + 1, index + 2, index + 2, index + 1, index + 3);
}

export function openingTrees(rod, bark) {
    const leaves = leafSprays();
    const branch = (b, from, to, w, tip) => rod(b, [from.x, from.y, from.z], [to.x, to.y, to.z], w, 0x513f30, tip, 5);
    function elm(colour) {
        const wood = new Batch(), crown = new Batch();
        const trunk = new pc.Vec3(random(-0.4, 0.4), 4.9, random(-0.3, 0.3));
        branch(wood, new pc.Vec3(0, -0.1, 0), trunk, 0.37, 0.13);
        for (let i = 0; i < 20; i++) {
            const t = i / 20, a = i * 2.4;
            const r = random(2.1, 3.43) * Math.sqrt(1 - t * t);
            const fork = new pc.Vec3(r * cos(a), 3.1 + t * 4.2 + random(-0.57, 0.49), r * sin(a));
            const base = trunk.clone().mulScalar(0.31 + t * 0.68);
            branch(wood, base, fork, 0.133, 0.048);
            for (let j = -1; j <= 1; j++) {
                const angle = a + j * 1.17;
                const end = fork.clone().add(new pc.Vec3(0.94 * cos(angle), random(0.05, 1.3), 0.94 * sin(angle)));
                branch(wood, fork, end, 0.05, 0.013);
                for (let k = 0; k < 5; k++) {
                    const d = angle + k * 2.4;
                    const dest = end.clone().add(new pc.Vec3(1.37 * cos(d), random(-1.06, 1.84), 1.37 * sin(d)));
                    spray(crown, end, dest, random(0.91, 1.37), colour, random(0.81, 1.24) + t * 0.23);
                }
            }
        }
        return [wood.mesh(), crown.mesh()];
    }
    const elms = [0x8c955d, 0x657847, 0x78844c, 0x93904e].map(elm);
    function place(parent, x, z, scale) {
        const meshes = elms[Math.floor(random(0, elms.length))];
        const h = scale * random(0.9, 1.22);
        const turn = random(0, 360);
        for (const [i, mesh] of meshes.entries()) {
            const tree = draw('Elm', mesh, i ? leaves : bark, parent, x, -0.34, z);
            tree.setLocalScale(scale, h, scale);
            tree.setLocalEulerAngles(0, turn, 0);
        }
    }
    function bough(parent, x, y, z, direction, length) {
        const wood = new Batch(), crown = new Batch();
        const base = new pc.Vec3(x, y, z);
        const tip = new pc.Vec3(x + direction * length, y + 1.4, z - 1.2);
        branch(wood, base, tip, 0.17, 0.036);
        for (let i = 0; i < 19; i++) {
            const root = new pc.Vec3().lerp(base, tip, i / 19);
            const fork = root.clone().add(new pc.Vec3(direction * random(0.3, 1.12), random(-1.2, 0.94), random(-1.28, 1.1)));
            branch(wood, root, fork, 0.045, 0.012);
            for (let j = 0; j < 5; j++) {
                const end = fork.clone().add(new pc.Vec3(direction * random(0.12, 1.26), random(-1.1, 0.98), random(-0.87, 0.91)));
                spray(crown, fork, end, 0.77, j % 2 ? 0x838752 : 0x64713b, random(0.74, 1.22));
            }
        }
        wood.add(parent, bark);
        crown.add(parent, leaves);
    }
    return { trees: parent => (x, z, scale) => place(parent, x, z, scale), bough };
}
