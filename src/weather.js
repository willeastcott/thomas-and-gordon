import * as pc from 'playcanvas';
import { app, sky, sun, texture, PI, cos, sin, range } from './engine.js';

// Keep the procedural scenery's random sequence intact. Only the time of
// day within the wind and cloud cycle varies from one performance to another.
let phase;
export const breezeTime = (t) => t + phase;
const strength = (time) => 0.71 + 0.19 * cos(time * 0.82) + 0.13 * sin(time * 1.83);
export function newBreeze() {
    phase = Math.random() * 173;
}
newBreeze();

// One seamless, soft coverage map for sunlit surfaces. Project along the
// sun ray so the same patch passes over rails, rolling stock and hills.
function cloudCover() {
    return texture(256, (g, n) => {
        const map = g.createImageData(n, n);
        for (let j = 0; j < n; j++) {
            for (let i = 0; i < n; i++) {
                const u = (i * 2 * PI) / n,
                    v = (j * 2 * PI) / n;
                const x = u + 0.26 * cos(v * 2) + 0.09 * sin(u * 3 - v * 4);
                const y = v + 0.34 * sin(u + v) + 0.07 * cos(u * 5 + v * 3);
                const banks = sin(x * 2 + y) + 0.73 * cos(y * 3 - x) + 0.64 * cos(x * 3 + y * 2);
                const edge = 0.23 * sin(7 * x - 5 * y) + 0.16 * sin(9 * y + x * 4) + 0.08 * cos(13 * x + 17 * y);
                map.data[4 * (j * n + i) + 3] = 255 * range(banks + edge, -0.61, 1.56);
            }
        }
        g.putImageData(map, 0, 0);
    });
}

export function weather() {
    const device = app.graphicsDevice;
    const chunks = pc.ShaderChunks.get(device);
    chunks.set(
        'lightDiffuseLambertPS',
        `
        uniform sampler2D railClouds;
        uniform vec3 railSun;
        uniform vec2 cloudTravel;
        float getLightDiffuse(vec3 normal, vec3 viewDir, vec3 lightDir) {
            float light = max(dot(normal, -lightDir), 0.0);
            if (dot(-lightDir, railSun) > 0.999) {
                vec2 ground = vPositionW.xz - vPositionW.y * railSun.xz / railSun.y;
                float cover = texture2D(railClouds, (ground - cloudTravel) / 284.0).a;
                light *= 1.06 - 0.35 * cover;
            }
            return light;
        }
    `
    );
    const scope = device.scope;
    scope.resolve('railClouds').setValue(cloudCover());
    const wind = new Float32Array(4),
        travel = new Float32Array(2),
        ray = new Float32Array(3);
    const angle = (sky.windDirection * PI) / 180;
    const dx = -cos(angle),
        dz = sin(angle);
    return (t) => {
        const time = breezeTime(t);
        wind.set([time, dx, dz, strength(time)]);
        travel.set([time * dx * 10, time * dz * 10]);
        const up = sun.up;
        ray.set([up.x, up.y, up.z]);
        scope.resolve('railSun').setValue(ray);
        scope.resolve('cloudTravel').setValue(travel);
        scope.resolve('railBreeze').setValue(wind);
        return time;
    };
}

// Sample gusts near the emitter. An exhaust puff only catches the wind
// after clearing the lip. The same wave passes through the nearby trees.
export function gust(t, z) {
    const time = breezeTime(t);
    const speed = strength(time) * (0.82 + 0.33 * sin(time * 2.1 - z * 0.17));
    const direction = (sky.windDirection * PI) / 180 + 0.24 * sin(time * 0.64 + z * 0.13);
    return [-cos(direction) * speed, sin(direction) * speed];
}

// Both the colour and shadow passes bend the existing batches. No per-blade
// entities or updates to the scenery's vertex buffers are needed.
export function sway(material, blades = false) {
    material.movesVertices = true;
    material.shaderChunksVersion = '2.25';
    const chunks = material.getShaderChunks();
    chunks.set('litUserDeclarationVS', 'uniform vec4 railBreeze;');
    chunks.set(
        'litUserMainEndVS',
        `
        float time = railBreeze.x;
        vec2 p = vPositionW.xz;
        vec2 breeze = railBreeze.yz;
        float gust = railBreeze.w * (0.82 + 0.33 * sin(2.1*time - 0.32 * dot(p, breeze)));
        ${
            blades
                ? `
            float tip = max(0.0, vPositionW.y + 0.366);
            float ripple = sin(5.3*time - 2.9 * dot(p, breeze) + sin(p.x*3.0 + p.y*1.6));
            float bend = tip * min(1.0, tip*4.4) * (0.40*gust + 0.13*ripple);
            // Sink distant blades into the turf before the detail tiles switch off.
            float sink = smoothstep(13.0, 35.0, gl_Position.w) * (vPositionW.y + 0.385);
            vec3 delta = vec3(breeze.x * bend, -sink - abs(bend)*0.13, breeze.y * bend);
        `
                : `
            float weight = smoothstep(0.0, 8.5, vPositionW.y + 0.32);
            float flutter = sin(time*3.6 - p.x*0.81 - p.y*0.73 + vPositionW.y);
            float bend = weight * (0.32*gust + 0.049*flutter);
            vec3 delta = vec3(breeze.x*bend, weight*0.027*flutter, breeze.y*bend);
        `
        }
        vPositionW += delta;
        gl_Position += matrix_viewProjection * vec4(delta, 0.0);
    `
    );
    material.update();
    return material;
}
