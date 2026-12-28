import { FILTER_LINEAR, PIXELFORMAT_SRGBA8, ShaderChunks, Texture } from 'playcanvas';
import { layout } from './probe-layout.js';
import { shedFrontZ, turntableZ } from './buffers.js';

const { width, height, border, columns, rows, elevation, spacing, track, runs } = layout;
const tileWidth = width + 2 * border;
const tileHeight = height + 2 * border;

export async function loadProbes(device) {
    const response = await fetch(window.sceneryURL || './media/scenery-probes.webp?v=glazing');
    if (!response.ok) throw Error('Reflection atlas download failed (' + response.status + ')');
    const image = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' });
    if (image.width !== tileWidth * columns || image.height !== tileHeight * rows) {
        throw Error('Rebake the scenery probes for the current layout');
    }
    const atlas = new Texture(device, {
        name: 'Lineside reflections',
        width: image.width,
        height: image.height,
        format: PIXELFORMAT_SRGBA8,
        mipmaps: false,
        minFilter: FILTER_LINEAR,
        magFilter: FILTER_LINEAR
    });
    atlas.setSource(image);
    return atlas;
}

function scenerySampler(device) {
    return `
        #define addReflection addSkyReflection
        ${ShaderChunks.get(device).get('reflectionEnvPS')}
        #undef addReflection
    `;
}

const probeSampler = `
        uniform sampler2D sceneryAtlas;
        uniform float sceneryStrength;

        vec4 readScenery(float index, vec3 ray) {
            vec2 tile = vec2(mod(index, ${columns}.0), floor(index / ${columns}.0));
            vec2 uv = toSphericalUv(normalize(ray));
            vec2 pixel = uv * vec2(${width}.0, ${height}.0) + ${border}.0;
            uv = (tile + pixel / vec2(${tileWidth}.0, ${tileHeight}.0)) / vec2(${columns}.0, ${rows}.0);
            vec4 sampleColor = texture2D(sceneryAtlas, uv);
            return vec4(sampleColor.rgb * sampleColor.a, sampleColor.a);
        }
`;

// The front doors face the turntable. One panorama there serves the
// entire fan, with the live sky filling gaps between the trees and roofs.
export function shedReflections(device, chunks) {
    const probe = runs[0].first + Math.round((turntableZ - runs[0].start) / spacing);
    chunks.set('reflectionEnvPS', `
        ${scenerySampler(device)}
        ${probeSampler}
        void addReflection(vec3 ray, float gloss) {
            vec3 sky = calcReflection(ray, gloss);
            vec4 yard = readScenery(${probe}.0, ray) * sceneryStrength;
            vec3 reflected = mix(sky, sky * (1.0 - yard.a) + yard.rgb * 2.2, 0.88);
            dReflection += vec4(reflected, material_reflectivity * smoothstep(0.14, 0.88, gloss));
        }
    `);
}

// Each run starts on a multiple of the same four-metre grid.
const origin = (run) => (run.first - run.start / spacing).toFixed(1);
export const railwayLookup = `
        ${probeSampler}
        uniform float restingOnSiding;

        vec4 reflectScenery(vec3 ray) {
            vec3 p = vPositionW;
            float rightTrack = p.z < 200.0 ? step(${track / 2}, p.x) : 0.0;
            float base = mix(${origin(runs[0])}, ${origin(runs[1])}, rightTrack);
            float trackX = rightTrack * ${track};
            // During the morning exchange Gordon is on the goods road
            // while Thomas needs the regular yard and platform panoramas.
            if (restingOnSiding > 0.5 && p.z >= ${runs[4].start}.0 && p.z < ${runs[4].end}.0) {
                float goodsRoad = step(${track / 2}, -p.x);
                base = mix(${origin(runs[4])}, ${origin(runs[3])}, goodsRoad);
                trackX = -goodsRoad * ${track};
            } else if (p.z >= ${runs[2].start}.0 && p.z < ${runs[2].end}.0 && p.x > ${runs[2].x / 2}) {
                base = ${origin(runs[2])};
                trackX = ${runs[2].x};
            }
            // The rear coaches can overhang the short Knapford probe run.
            // Hold the last valid panorama at either end of that track.
            float grid = p.z / ${spacing}.0;
            if (rightTrack > 0.5) grid = clamp(grid, ${(runs[1].start / spacing).toFixed(1)}, ${(runs[1].end / spacing - 0.001).toFixed(3)});
            float index = base + floor(grid);
            float t = fract(grid);

            // Project the ray onto the surrounding walls, roof or ground.
            // Correcting each sample to this same point stops canopy ribs
            // and hedge tops following the engine as it travels.
            float shed = 1.0 - smoothstep(${(shedFrontZ - 1).toFixed(1)}, ${(shedFrontZ + 2.5).toFixed(1)}, p.z);
            float town = 1.0 - smoothstep(50.0, 60.0, abs(p.z));
            float platform = smoothstep(1224.0, 1231.0, p.z) - smoothstep(1273.0, 1281.0, p.z);
            float side = sign(ray.x);
            float wall = mix(15.0, 8.6, town) + side * (2.8 - p.x);
            wall = mix(wall, 2.73 - p.x * side, shed);
            if (ray.x < 0.0) wall = mix(wall, 5.1 + p.x, platform);
            float roof = mix(mix(12.0, 9.0, town), 6.4, shed);
            if (ray.x < 0.0) roof = mix(roof, 5.3, platform);
            float vertical = ray.y > 0.0 ? roof - p.y : p.y + 0.15;
            vec2 travel = vec2(wall, vertical) / max(abs(ray.xy), vec2(0.001));
            float distanceAlongRay = clamp(min(travel.x, travel.y), 0.25, 38.0);
            vec3 hit = ray * distanceAlongRay + vec3(p.x - trackX, p.y - ${elevation}.0, t * ${spacing}.0);
            vec4 first = readScenery(index, hit);
            vec4 next = readScenery(index + 1.0, hit - vec3(0.0, 0.0, ${spacing}.0));
            return mix(first, next, smoothstep(0.0, 1.0, t));
        }
`;

function railwayEnvironment(device) {
    return `
        ${scenerySampler(device)}
        ${railwayLookup}
        vec4 lineside;
        vec3 railwayLight(vec3 ray, float gloss) {
            vec3 sky = calcReflection(ray, gloss);
            // The dark track bed sits below the bright lineside scenery.
            float exposure = mix(1.75, 0.84, smoothstep(0.10, 0.66, -ray.y));
            return sky * (1.0 - lineside.a) + lineside.rgb * exposure;
        }
    `;
}

export function surfaceReflections(device, chunks) {
    chunks.set('reflectionEnvPS', `
        ${railwayEnvironment(device)}
        void addReflection(vec3 ray, float gloss) {
            // The title sets lie outside the probe atlas and only see the sky.
            lineside = vec4(0.0);
            if (vPositionW.z >= ${runs[0].start.toFixed(1)}) {
                lineside = reflectScenery(ray) * sceneryStrength;
            }
            dReflection += vec4(railwayLight(ray, gloss), material_reflectivity);
        }
    `);
}

export function enamelReflections(device, chunks) {
    // Both layers have the same surface normal. PlayCanvas evaluates the
    // clear coat first, so share its two scenery samples with the paint.
    chunks.set(
        'reflectionEnvPS',
        `
        ${railwayEnvironment(device)}
        void addReflection(vec3 ray, float gloss) {
            dReflection += vec4(railwayLight(ray, gloss), material_reflectivity);
        }
    `
    );
    chunks.set(
        'reflectionCCPS',
        `
        void addReflectionCC(vec3 ray, float gloss) {
            // The rough black smokebox picks up much less detail than the enamel.
            float paint = (1.0 - step(0.01, vFinish.y)) * smoothstep(0.59, 0.755, 1.0 - vFinish.x);
            lineside = vec4(0.0);
            if (vPositionW.z >= ${runs[0].start.toFixed(1)}) {
                lineside = reflectScenery(ray) * (sceneryStrength * paint);
            }
            ccReflection += railwayLight(ray, gloss);
        }
    `
    );
}
