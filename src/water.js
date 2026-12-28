import { BLEND_NORMAL, Mesh, StandardMaterial, calculateNormals } from 'playcanvas';
import { app, node, draw, col, range, clamp, PI, sin, cos } from './engine.js';
import { sidingX, drinkZ } from './siding.js';

const tau = 2 * PI;
const spoutY = 4.151;
export const spoutZ = drinkZ + 1.145;
const filler = [sidingX - 1.107, 3.258, spoutZ];
const head = spoutY - filler[1];
const gravity = 9.81;
const initialSpeed = 1.37;
const start = 340.74;
const stop = 345.76;
export const pourVisible = (t) => t >= 340.55 && t < 347.2;
export const lidAngle = (t) => -106 * (range(t, 339.62, 340.53) - range(t, 346.49, 347.2));
const flight = (Math.sqrt(initialSpeed ** 2 + 2 * gravity * head) - initialSpeed) / gravity;
const pressure = (t) => range(t, start, start + 0.32) * (1 - range(t, stop - 0.51, stop));
const fall = (age) => age * (initialSpeed + 0.5 * gravity * age);

// Meshes share a ring topology, with the top ring first. The falling jet,
// impact pool and spray each use one dynamic vertex buffer.
function rings(parent, name, material, sides, rows, count = 1) {
    const mesh = new Mesh(app.graphicsDevice);
    const indices = [];
    const positions = new Float32Array(sides * rows * count * 3);
    for (let k = 0; k < count; k++) {
        for (let j = 0; j < rows - 1; j++) {
            for (let i = 0; i < sides; i++) {
                const a = (k * rows + j) * sides + i;
                const b = (k * rows + j) * sides + ((i + 1) % sides);
                indices.push(a, b, a + sides, b, b + sides, a + sides);
            }
        }
    }
    mesh.clear(true, false, positions.length / 3, indices.length);
    mesh.setIndices(indices);
    const update = () => {
        mesh.setPositions(positions);
        mesh.setNormals(calculateNormals(positions, indices));
        mesh.update();
    };
    mesh.setPositions(positions);
    mesh.setNormals(new Float32Array(positions.length));
    mesh.update();
    const entity = draw(name, mesh, material, parent, 0, 0, 0, false);
    entity.render.meshInstances[0].cull = false;
    const point = (row, i, x, y, z) => {
        const id = (row * sides + i) * 3;
        positions[id] = x;
        positions[id + 1] = y;
        positions[id + 2] = z;
    };
    return { point, update, entity };
}

function liquid(transmission, depth, gloss) {
    const mat = new StandardMaterial();
    Object.assign(mat, {
        diffuse: col('d0eef5'),
        useMetalness: true,
        metalness: 0.05,
        gloss,
        refraction: transmission,
        refractionIndex: 1 / 1.333,
        useDynamicRefraction: true,
        thickness: depth,
        blendType: BLEND_NORMAL,
        depthWrite: false,
        opacity: 0.96
    });
    mat.update();
    return mat;
}

// Break up the long sky reflections with fine ripples moving with the stream.
// The standard material still handles Fresnel reflection and scene refraction.
function streamMaterial() {
    const mat = liquid(0.91, 0.22, 0.94);
    mat.shaderChunksVersion = '2.25';
    mat.getShaderChunks().set(
        'emissivePS',
        `
        uniform float pourTime;
        void getEmission() {
            vec3 normal = normalize(vNormalW);
            vec3 view = normalize(view_position - vPositionW);
            float drop = max(0.0, ${spoutY}-vPositionW.y);
            float age = (sqrt(${initialSpeed ** 2}+${2 * gravity}*drop)-${initialSpeed})/${gravity};
            float phase = pourTime-age;
            vec2 radial = vPositionW.xz - vec2(${filler[0]},${filler[2]});
            float a = atan(radial.y,radial.x);
            float ridge = sin(a*8.0+phase*18.0+sin(54.0*phase+a*3.0));
            float flow = 0.6*sin(a*22.0+ridge*2.7+phase*43.0)+0.4*sin(127.0*phase+a*11.0);
            vec3 slope = vec3(-normal.z,0.0,normal.x)*flow;
            vec3 r = reflect(-view,normalize(normal+slope*0.19+vec3(0.0,0.095*ridge,0.0)));
            float edge = pow(1.0-max(0.0,dot(normal,view)),2.0);
            float sun = max(dot(r,normalize(vec3(-0.4,0.65,0.55))),0.0);
            float glint = pow(abs(dot(normalize(r.xz), normalize(vec2(.68,.73)))),42.0);
            float fine = smoothstep(0.53,0.95,flow+ridge*.25);
            float silver = (0.035+0.65*edge+glint*0.67+fine*0.42)*(0.72+0.28*ridge);
            float aeration = smoothstep(0.47,0.94,drop)*smoothstep(0.13,0.9,abs(flow));
            dEmission = vec3(0.68,0.91,1.0)*(silver+aeration*.4)+vec3(1.0,.97,.86)*2.3*pow(sun,60.0);
        }
    `
    );
    mat.shaderChunks.wgsl.set(
        'emissivePS',
        `
        uniform pourTime: f32;
        fn getEmission() {
            let normal = normalize(vNormalW);
            let view = normalize(uniform.view_position - vPositionW);
            let drop = max(0.0, ${spoutY}-vPositionW.y);
            let age = (sqrt(${initialSpeed ** 2}+${2 * gravity}*drop)-${initialSpeed})/${gravity};
            let phase = uniform.pourTime-age;
            let radial = vPositionW.xz - vec2f(${filler[0]},${filler[2]});
            let a = atan2(radial.y,radial.x);
            let ridge = sin(a*8.0+phase*18.0+sin(54.0*phase+a*3.0));
            let flow = 0.6*sin(a*22.0+ridge*2.7+phase*43.0)+0.4*sin(127.0*phase+a*11.0);
            let slope = vec3f(-normal.z,0.0,normal.x)*flow;
            let r = reflect(-view,normalize(normal+slope*0.19+vec3f(0.0,0.095*ridge,0.0)));
            let edge = pow(1.0-max(0.0,dot(normal,view)),2.0);
            let sun = max(dot(r,normalize(vec3f(-0.4,0.65,0.55))),0.0);
            let glint = pow(abs(dot(normalize(r.xz), normalize(vec2f(.68,.73)))),42.0);
            let fine = smoothstep(0.53,0.95,flow+ridge*.25);
            let silver = (0.035+0.65*edge+glint*0.67+fine*0.42)*(0.72+0.28*ridge);
            let aeration = smoothstep(0.47,0.94,drop)*smoothstep(0.13,0.9,abs(flow));
            dEmission = vec3f(0.68,0.91,1.0)*(silver+aeration*.4)+vec3f(1.0,.97,.86)*2.3*pow(sun,60.0);
        }
    `
    );
    mat.setParameter('pourTime', 0);
    mat.update();
    return mat;
}

export function waterStop(parent) {
    const group = node('Water crane flow', parent, ...filler);
    const material = streamMaterial();
    const jet = rings(group, 'Falling water', material, 36, 60);
    const pool = rings(group, 'Rippled surface', liquid(0.84, 0.06, 0.94), 52, 20);
    const splashes = 74,
        drips = 10;
    const spray = rings(group, 'Splash droplets', liquid(0.43, 0.019, 0.93), 7, 6, splashes + drips);
    const dart = (k, x, y, z, r, stretch, dx, dz) => {
        for (let j = 0; j < 6; j++) {
            const angle = (PI * (j + 0.01)) / 5.02;
            const along = cos(angle) * r * stretch;
            const radius = sin(angle) * r;
            for (let i = 0; i < 7; i++) {
                const a = (tau * i) / 7;
                spray.point(
                    k * 6 + j,
                    i,
                    x + radius * cos(a) + along * dx,
                    y + along,
                    z + radius * sin(a) + along * dz
                );
            }
        }
    };
    return (t) => {
        group.enabled = pourVisible(t);
        if (!group.enabled) return;
        // Parameterize the column by time since leaving the spout. Parcels
        // accelerate under gravity and keep their original volume flux.
        const first = Math.max(t - stop, 0);
        const last = Math.min(t - start, flight);
        jet.entity.enabled = last > first;
        if (jet.entity.enabled) {
            material.setParameter('pourTime', t - start);
            for (let j = 0; j < 60; j++) {
                const u = j / 59;
                const age = first + (last - first) * u;
                const born = t - age;
                const speed = initialSpeed + gravity * age;
                const weight = pressure(born);
                const r = 0.126 * Math.sqrt((initialSpeed * weight) / speed);
                const y = head - fall(age);
                const amplitude = age / flight;
                const cx = amplitude * (0.01 * sin(17 * born) + 0.006 * cos(43 * born));
                const cz = amplitude * (0.008 * cos(13 * born) + 0.004 * sin(36 * born));
                for (let i = 0; i < 36; i++) {
                    const a = (tau * i) / 36;
                    const ridges =
                        0.052 * sin(5 * a + 11 * born) +
                        0.033 * cos(9 * a - 16 * born) +
                        0.024 * sin(3 * a + 71 * born);
                    const wave =
                        0.036 * sin(58 * born) + 0.021 * sin(101 * born + 6 * a) + 0.018 * cos(147 * born - 3 * a);
                    const radius = Math.max(0.00005, r * (1 + ridges + wave * (0.4 + amplitude)));
                    jet.point(j, i, cx + radius * cos(a), y, cz + radius * sin(a));
                }
            }
            jet.update();
        }

        // A small impact crown spreads to the inside of the filler neck.
        const impact = pressure(t - flight);
        const agitation = pressure(t - flight - 0.46);
        const level =
            0.027 * range(t, start + flight, stop) - 0.011 * (1 - range(t, start + flight, start + flight + 0.3));
        pool.entity.enabled = t >= start + flight;
        if (pool.entity.enabled) {
            for (let j = 0; j < 20; j++) {
                const r = 0.0002 + (0.1814 * j) / 19;
                const ridge = Math.exp(-((r - 0.096) ** 2) / 0.0008);
                for (let i = 0; i < 52; i++) {
                    const a = (tau * i) / 52;
                    const ripple = 0.006 * sin(98 * r - 21 * t + sin(5 * a + 6 * t));
                    const crest = 0.049 + 0.024 * sin(9 * a + 12 * t) + 0.015 * cos(13 * a - 24 * t);
                    const surface = level + Math.max(agitation, impact) * ripple + impact * ridge * crest;
                    pool.point(j, i, r * cos(a), surface, r * sin(a));
                }
            }
            pool.update();
        }
        // Sample ballistic arcs by absolute story time, including the last
        // drops already airborne when the valve shuts. No accumulated state.
        spray.entity.enabled = t > start + flight && t < stop + flight + 0.39;
        if (!spray.entity.enabled) return;
        for (let k = 0; k < splashes; k++) {
            const period = 0.24 + 0.13 * (0.5 + 0.5 * sin(37.19 * k));
            const cycle = Math.floor(t / period + k * 0.381966);
            const age = t - (cycle - k * 0.381966) * period;
            const phase = cycle * 47.83 + k * 56.1;
            const force = pressure(t - age - flight);
            const a = phase * 4.2;
            const high = 0.5 + 0.5 * sin(phase);
            const vy = (0.83 + 1.31 * high) * force;
            const vr = 0.26 + 0.52 * (0.5 + 0.5 * cos(31 * phase));
            const d = 0.068 + vr * age;
            const y = level + 0.021 + vy * age - gravity * age * age * 0.5;
            const radius =
                (0.0028 + 0.0071 * (0.5 + 0.5 * sin(16 * phase))) *
                force *
                clamp((period - age) / 0.047) *
                range(y, 0.018, 0.061);
            const tilt = (vy - gravity * age) * 0.23;
            dart(k, d * cos(a), y, d * sin(a), radius, 1.14 + Math.abs(tilt) * 2.8, tilt * cos(a), tilt * sin(a));
        }
        // The hose drains from several points on its lip as the jet pinches off.
        for (let k = 0; k < drips; k++) {
            const age = Math.max(0, t - stop + 0.055 - k * 0.036);
            const a = 2.4 * k;
            const y = Math.max(0, head - age * (0.25 + 0.5 * gravity * age));
            const radius = (0.01 + 0.004 * sin(a * 3)) * range(age, 0, 0.038) * range(y, level, level + 0.035);
            dart(splashes + k, 0.11 * cos(a), y, 0.11 * sin(a), radius, 1.1 + 2.4 * age, 0, 0);
        }
        spray.update();
    };
}
