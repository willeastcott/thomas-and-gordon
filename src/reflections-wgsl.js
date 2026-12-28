import { ShaderChunks } from 'playcanvas';
import { layout } from './probe-layout.js';
import { shedFrontZ, turntableZ } from './buffers.js';

const { width, height, border, columns, rows, elevation, spacing, track, runs } = layout;
const tileWidth = width + 2 * border;
const tileHeight = height + 2 * border;

function scenerySampler(device) {
    return `
        ${ShaderChunks.get(device, 'wgsl').get('reflectionEnvPS')?.replace('fn addReflection(', 'fn addSkyReflection(')}
    `;
}

const probeSampler = `
        var sceneryAtlas: texture_2d<f32>;
        var sceneryAtlasSampler: sampler;
        uniform sceneryStrength: f32;

        fn readScenery(index: f32, ray: vec3f) -> vec4f {
            let tile = vec2f((index % ${columns}.0), floor(index / ${columns}.0));
            var uv = toSphericalUv(normalize(ray));
            let pixel = uv * vec2f(${width}.0, ${height}.0) + ${border}.0;
            uv = (tile + pixel / vec2f(${tileWidth}.0, ${tileHeight}.0)) / vec2f(${columns}.0, ${rows}.0);
            let sampleColor = textureSampleLevel(sceneryAtlas, sceneryAtlasSampler, uv, 0.0);
            return vec4f(sampleColor.rgb * sampleColor.a, sampleColor.a);
        }
`;

// The front doors face the turntable. One panorama there serves the
// entire fan, with the live sky filling gaps between the trees and roofs.
export function shedReflectionsWGSL(device, chunks) {
    const probe = runs[0].first + Math.round((turntableZ - runs[0].start) / spacing);
    chunks.set('reflectionEnvPS', `
        ${scenerySampler(device)}
        ${probeSampler}
        fn addReflection(ray: vec3f, gloss: f32) {
            var sky = calcReflection(ray, gloss);
            let yard = readScenery(${probe}.0, ray) * uniform.sceneryStrength;
            let reflected = mix(sky, sky * (1.0 - yard.a) + yard.rgb * 2.2, 0.88);
            dReflection += vec4f(reflected, uniform.material_reflectivity * smoothstep(0.14, 0.88, gloss));
        }
    `);
}

// Each run starts on a multiple of the same four-metre grid.
const origin = (run) => (run.first - run.start / spacing).toFixed(1);
export const railwayLookupWGSL = `
        ${probeSampler}
        uniform restingOnSiding: f32;

        fn reflectScenery(ray: vec3f) -> vec4f {
            let p = vPositionW;
            let rightTrack = select(0.0, step(${track / 2}, p.x), p.z < 200.0);
            var base = mix(${origin(runs[0])}, ${origin(runs[1])}, rightTrack);
            var trackX = rightTrack * ${track};
            // During the morning exchange Gordon is on the goods road
            // while Thomas needs the regular yard and platform panoramas.
            if (uniform.restingOnSiding > 0.5 && p.z >= ${runs[4].start}.0 && p.z < ${runs[4].end}.0) {
                let goodsRoad = step(${track / 2}, -p.x);
                base = mix(${origin(runs[4])}, ${origin(runs[3])}, goodsRoad);
                trackX = -goodsRoad * ${track};
            } else if (p.z >= ${runs[2].start}.0 && p.z < ${runs[2].end}.0 && p.x > ${runs[2].x / 2}) {
                base = ${origin(runs[2])};
                trackX = ${runs[2].x};
            }
            // The rear coaches can overhang the short Knapford probe run.
            // Hold the last valid panorama at either end of that track.
            var grid = p.z / ${spacing}.0;
            if (rightTrack > 0.5) { grid = clamp(grid, ${(runs[1].start / spacing).toFixed(1)}, ${(runs[1].end / spacing - 0.001).toFixed(3)}); }
            let index = base + floor(grid);
            let t = fract(grid);

            // Project the ray onto the surrounding walls, roof or ground.
            // Correcting each sample to this same point stops canopy ribs
            // and hedge tops following the engine as it travels.
            let shed = 1.0 - smoothstep(${(shedFrontZ - 1).toFixed(1)}, ${(shedFrontZ + 2.5).toFixed(1)}, p.z);
            let town = 1.0 - smoothstep(50.0, 60.0, abs(p.z));
            let platform = smoothstep(1224.0, 1231.0, p.z) - smoothstep(1273.0, 1281.0, p.z);
            let side = sign(ray.x);
            var wall = mix(15.0, 8.6, town) + side * (2.8 - p.x);
            wall = mix(wall, 2.73 - p.x * side, shed);
            if (ray.x < 0.0) { wall = mix(wall, 5.1 + p.x, platform); }
            var roof = mix(mix(12.0, 9.0, town), 6.4, shed);
            if (ray.x < 0.0) { roof = mix(roof, 5.3, platform); }
            let vertical = select(p.y + 0.15, roof - p.y, ray.y > 0.0);
            let travel = vec2f(wall, vertical) / max(abs(ray.xy), vec2f(0.001));
            let distanceAlongRay = clamp(min(travel.x, travel.y), 0.25, 38.0);
            let hit = ray * distanceAlongRay + vec3f(p.x - trackX, p.y - ${elevation}.0, t * ${spacing}.0);
            let first = readScenery(index, hit);
            let next = readScenery(index + 1.0, hit - vec3f(0.0, 0.0, ${spacing}.0));
            return mix(first, next, smoothstep(0.0, 1.0, t));
        }
`;

function railwayEnvironment(device) {
    return `
        ${scenerySampler(device)}
        ${railwayLookupWGSL}
        var<private> lineside: vec4f;
        fn railwayLight(ray: vec3f, gloss: f32) -> vec3f {
            let sky = calcReflection(ray, gloss);
            // The dark track bed sits below the bright lineside scenery.
            let exposure = mix(1.75, 0.84, smoothstep(0.10, 0.66, -ray.y));
            return sky * (1.0 - lineside.a) + lineside.rgb * exposure;
        }
    `;
}

export function surfaceReflectionsWGSL(device, chunks) {
    chunks.set('reflectionEnvPS', `
        ${railwayEnvironment(device)}
        fn addReflection(ray: vec3f, gloss: f32) {
            // The title sets lie outside the probe atlas and only see the sky.
            lineside = vec4f(0.0);
            if (vPositionW.z >= ${runs[0].start.toFixed(1)}) {
                lineside = reflectScenery(ray) * uniform.sceneryStrength;
            }
            dReflection += vec4f(railwayLight(ray, gloss), uniform.material_reflectivity);
        }
    `);
}

export function enamelReflectionsWGSL(device, chunks) {
    // Both layers have the same surface normal. PlayCanvas evaluates the
    // clear coat first, so share its two scenery samples with the paint.
    chunks.set(
        'reflectionEnvPS',
        `
        ${railwayEnvironment(device)}
        fn addReflection(ray: vec3f, gloss: f32) {
            dReflection += vec4f(railwayLight(ray, gloss), uniform.material_reflectivity);
        }
    `
    );
    chunks.set(
        'reflectionCCPS',
        `
        fn addReflectionCC(ray: vec3f, gloss: f32) {
            // The rough black smokebox picks up much less detail than the enamel.
            let paint = (1.0 - step(0.01, vFinish.y)) * smoothstep(0.59, 0.755, 1.0 - vFinish.x);
            lineside = vec4f(0.0);
            if (vPositionW.z >= ${runs[0].start.toFixed(1)}) {
                lineside = reflectScenery(ray) * (uniform.sceneryStrength * paint);
            }
            ccReflection += railwayLight(ray, gloss);
        }
    `
    );
}
