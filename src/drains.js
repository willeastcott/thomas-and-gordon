import * as pc from 'playcanvas';
import { app, draw, node } from './engine.js';
import { cylinderDrain } from './motion.js';

// "Gordon was ready to start". Gordon is still standing at the platform.
// Drive the entire volume from the narration so a seek needs no warm-up.
const open = 201.58;
const clear = 203.51;

// Both the camera-facing puffs and the cylinder slices are transparent.
// Compare the opaque scene with this fragment in perspective view metres.
export const steamDepth = `
    #include "screenDepthPS"
    float steamFade(float width) {
        float gap = getLinearScreenDepth() - 1.0 / gl_FragCoord.w;
        return smoothstep(0.0, width, gap);
    }
`;

// The camera stays ahead of both cylinders for this shot. Stack sections
// of the two plumes from back to front in one draw. Each section depth-tests
// against the wheels, beam and rails, including where the far jet is hidden.
function plumeMesh() {
    const positions = [],
        samples = [],
        indices = [];
    const slices = 144;
    const distance = (u) => u * (2.35 + 3.15 * u);
    for (let i = 0; i < slices; i++) {
        const back = distance(i / slices);
        const front = distance((i + 1) / slices);
        const z = (back + front) / 2;
        const radius = 0.083 + z * (0.28 + 0.073 * z);
        for (const side of [-1, 1]) {
            const start = positions.length / 3;
            for (const [x, y] of [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1]
            ]) {
                // Trim the expanding quads at the ballast before rasterising.
                const height = Math.max(y * radius, -cylinderDrain.height - 0.31);
                positions.push(side * cylinderDrain.lateral + x * radius, height, z);
                samples.push(side, front - back);
            }
            indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
        }
    }
    const mesh = new pc.Mesh(app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setUvs(0, samples);
    mesh.setIndices(indices);
    mesh.update();
    return mesh;
}

// A small repeating 3D noise field moves with the expanding steam. Use
// a separate random stream so this has no effect on the scenery layout.
function turbulence() {
    const size = 48;
    const noise = new pc.Texture(app.graphicsDevice, {
        name: 'Drain turbulence',
        width: size,
        height: size,
        depth: size,
        volume: true,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: false,
        addressU: pc.ADDRESS_REPEAT,
        addressV: pc.ADDRESS_REPEAT,
        addressW: pc.ADDRESS_REPEAT,
        minFilter: pc.FILTER_LINEAR,
        magFilter: pc.FILTER_LINEAR
    });
    let seed = 1984;
    const bytes = noise.lock();
    for (let i = 0; i < bytes.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        bytes[i] = seed >>> 24;
    }
    noise.unlock();
    return noise;
}

const vertexGLSL = `
    attribute vec3 vertex_position;
    attribute vec2 vertex_texCoord0;
    uniform mat4 matrix_model;
    uniform mat4 matrix_viewProjection;
    uniform float drainOffset;
    varying vec3 local;
    varying vec2 section;
    void main() {
        section = vertex_texCoord0;
        local = vertex_position - vec3(section.x * drainOffset, 0.0, 0.0);
        gl_Position = matrix_viewProjection * matrix_model * vec4(vertex_position, 1.0);
    }
`;

const fragmentGLSL = `
    ${steamDepth}
    varying vec3 local;
    varying vec2 section;
    uniform highp sampler3D turbulence;
    uniform float elapsed;
    uniform float bore;
    uniform float outletHeight;
    void main() {
        float side = section.x;
        float z = local.z;
        // The narrow jet shoots forward, slows as it entrains air and
        // curls upwards. At each slice sample the pressure at emission.
        float flight = z * (0.044 + 0.022*z);
        float release = elapsed - flight - 0.017*side;
        float pressure = smoothstep(0.0, 0.085, release) * (1.0 - smoothstep(0.94, 1.18, release));
        if (pressure <= 0.0) discard;
        float radius = bore + z * (0.123 + 0.040*z);
        vec2 centre = vec2(side * z * 0.045, z * (0.046*z - 0.046));
        vec2 offset = local.xy - centre;
        // Rotate the sampling grid off the slice axes so the fine eddies
        // cannot line up in vertical bands as the steam passes the camera.
        vec3 flow = mat3(0.8,0.36,0.48, -0.6,0.48,0.64, 0.0,-0.8,0.6)
                  * vec3(offset * 2.95, side * 11.0 - release * 6.5);
        vec4 eddy = texture(turbulence, flow / 48.0) - 0.5;
        vec4 roll = texture(turbulence, (flow * 2.43 + eddy.yzx + vec3(0.0,elapsed,0.0)) / 48.0) - 0.5;
        float fine = texture(turbulence, (flow * 6.7 + 1.8*roll.zxy) / 48.0).x - 0.5;
        float mixIn = smoothstep(0.0, 2.35, z);
        vec2 q = offset / radius + (1.07*eddy.xy + 0.44*roll.xy) * mixIn;
        float air = eddy.a + roll.a*0.69 + fine*0.36;
        float edge = length(q) - mixIn * (air * 0.94 + 0.13);
        float density = 1.0 - smoothstep(0.1, 1.14, edge);
        density *= max(0.0, 1.0 + air*2.15*mixIn);
        density *= 1.0 - smoothstep(2.28, 5.46, z - air*0.62);
        density *= smoothstep(-0.31, 0.04, outletHeight + local.y);
        if (density <= 0.0) discard;
        density *= steamFade(min(0.16, 0.5*radius));
        float light = clamp(0.64 + 0.32*q.y + 0.52*eddy.z + 0.29*roll.w, 0.0, 1.0);
        vec3 colour = mix(vec3(0.45,0.53,0.64), vec3(1.08,1.07,1.035), light);
        float opacity = 1.0 - exp(-1.58 * density * pressure * section.y / radius);
        gl_FragColor = vec4(colour, opacity);
    }
`;

export function cylinderSteam(chassis) {
    const material = new pc.ShaderMaterial({
        uniqueName: 'CylinderSteam',
        attributes: { vertex_position: pc.SEMANTIC_POSITION, vertex_texCoord0: pc.SEMANTIC_TEXCOORD0 },
        vertexGLSL,
        fragmentGLSL
    });
    material.blendType = pc.BLEND_NORMAL;
    material.depthWrite = false;
    material.setParameter('turbulence', turbulence());
    material.setParameter('drainOffset', cylinderDrain.lateral);
    material.setParameter('outletHeight', cylinderDrain.height);
    material.setParameter('bore', cylinderDrain.bore);
    const drains = node('Cylinder drain steam', chassis, 0, cylinderDrain.height, cylinderDrain.forward);
    draw('Billow', plumeMesh(), material, drains, 0, 0, 0, false);
    return (t) => {
        drains.enabled = t >= open && t < clear;
        if (drains.enabled) material.setParameter('elapsed', t - open);
    };
}
