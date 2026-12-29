import { surfaceReflectionsWGSL } from './reflections-wgsl.js';
import {
    AppBase, AppOptions, Asset, BLEND_NONE, BLEND_NORMAL, CLOUDTYPE_VOLUMETRIC, CULLFACE_NONE,
    CameraComponentSystem, CameraFrame, Color, ContainerHandler, Entity, FOG_EXP2,
    LightComponentSystem, Mesh, MeshInstance, MorphInstance, PIXELFORMAT_RG11B10F, PIXELFORMAT_RGBA16F,
    PIXELFORMAT_RGBA32F, PIXELFORMAT_SRGBA8, RenderComponentSystem,
    SEMANTIC_TANGENT, SEMANTIC_TEXCOORD0, SEMANTIC_TEXCOORD1, SHADER_PREPASS, SHADOW_PCF5_32F,
    SPECOCC_AO, SPECOCC_NONE, ShaderChunks, ShaderPass, StandardMaterial, TONEMAP_LINEAR,
    TONEMAP_NEUTRAL, Texture, TextureHandler, Vec3, basisInitialize,
    calculateTangents, meshoptInitialize
} from 'playcanvas';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { canvas, device } from './graphics.js';
import { RailwaySky } from './sky.js';
import { SceneDepthFrame } from './scene-depth.js';
import { shadowCache, shadowCulling } from './shadow-culling.js';
import { cacheShadows } from './shadow-cache.js';
import { registerVehicles, vehicleFinish } from './vehicle-batch.js';
import { bindDepthProxies } from './facing.js';
import { registerDetail } from './scene-detail.js';
import { fixedSize, prepass } from './benchmark.js';
import { engineFinish } from './livery.js';
import { surfaceReflections, loadProbes } from './reflections.js';
import { wheelShade, wheelRows, gearShade } from './wheel-shade.js';

export const { PI, sin, cos, sqrt, abs, min, max, floor } = Math;
export const clamp = (x) => Math.max(0, Math.min(1, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const range = (t, a, b) => smooth((t - a) / (b - a));
// Preserve the layout after separating the ballast and steam random streams.
let seed = 1571360371;
export const random = (a = 0, b = 1) => mix(a, b, (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
export function setSeed(value) {
    seed = value;
}
export function withSeed(initial, build) {
    const saved = seed;
    seed = initial;
    try {
        return build();
    } finally {
        seed = saved;
    }
}
export const col = (h) => new Color().fromString('#' + h);
export { canvas };
export const app = new AppBase(canvas);
const options = new AppOptions();
// Only CameraFrame needs multisampling, not the final composite.
options.graphicsDevice = device;
options.componentSystems = [RenderComponentSystem, CameraComponentSystem, LightComponentSystem];
options.resourceHandlers = [TextureHandler, ContainerHandler];
app.init(options);
app.graphicsDevice.maxPixelRatio = 1.5;
// Only directional lights. PlayCanvas requires clustered lighting on
// WebGPU, while WebGL can skip the grid entirely.
if (!device.isWebGPU) app.scene.clusteredLightingEnabled = false;
export function node(name, parent = app.root, x = 0, y = 0, z = 0) {
    const obj = new Entity(name);
    parent.addChild(obj);
    obj.setLocalPosition(x, y, z);
    return obj;
}
// A rigid opaque part needs only its transformed position in our linear
// depth and shadow maps. Use one material to generate those programs so
// colour textures, UV layouts, enamel and reflection chunks don't split
// them. PlayCanvas still selects instanced transforms from the mesh.
const depthOnly = new StandardMaterial();
depthOnly.useLighting = false;
depthOnly.useSkybox = false;
// All four lights are directional. Keep the WebGPU view bindings PlayCanvas
// requires, but omit the unused point/spot light loop from the material WGSL.
function directionalLighting(options) {
    options.litOptions.clusteredLightingEnabled = false;
    options.litOptions.clusteredLightingShadowsEnabled = false;
    return options;
}

class RailwayMaterial extends StandardMaterial {
    onUpdateShader = device.isWebGPU ? directionalLighting : undefined;

    getShaderVariant(params) {
        if (!this.movesVertices && !this.alphaTest && !this.opacityMap && this.blendType === BLEND_NONE &&
            (params.pass === SHADER_PREPASS || ShaderPass.get(params.device).getByIndex(params.pass).isShadow)) {
            return depthOnly.getShaderVariant(params);
        }
        return super.getShaderVariant(params);
    }
}
export function paint(options = {}) {
    const m = Object.assign(
        new RailwayMaterial(),
        {
            diffuseVertexColor: true,
            vertexColorGamma: true,
            occludeSpecular: SPECOCC_AO,
            useMetalness: true,
            metalness: 0,
            gloss: 0.19
        },
        options
    );
    m.update();
    return m;
}
export function texture(size, draw, height = size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = height;
    draw(c.getContext('2d'), size, height);
    const tex = new Texture(app.graphicsDevice, {
        width: size,
        height,
        format: PIXELFORMAT_SRGBA8,
        mipmaps: true,
        anisotropy: 8
    });
    tex.setSource(c);
    return tex;
}
export const camera = node('Camera');
camera.addComponent('camera', {
    nearClip: 0.85,
    farClip: 212,
    clearColor: col('c5e0ed'),
    toneMapping: TONEMAP_LINEAR
});
export const geometry = bindDepthProxies(app.scene, camera.camera, mergeVehicle, prepass);
const Frame = prepass ? CameraFrame : SceneDepthFrame;
export const frame = new Frame(app, camera.camera);
// Keep the same MSAA allocation through rotation and Safari toolbar changes.
// Leave the fixed-size benchmarks on their original settings.
const phone = !fixedSize && matchMedia('(pointer: coarse)').matches &&
    Math.min(screen.width, screen.height) <= 540 && new URLSearchParams(location.search).get('quality') !== 'original';

function supportsTwoSamples(device) {
    // WebGL can round a 2× request up to 4×. The two scene renderbuffers
    // must support the same count, including the depth used for steam.
    const gl = device.gl;
    const formats = {
        [PIXELFORMAT_RG11B10F]: gl.R11F_G11F_B10F,
        [PIXELFORMAT_RGBA16F]: gl.RGBA16F,
        [PIXELFORMAT_RGBA32F]: gl.RGBA32F
    };
    const hdr = device.getRenderableHdrFormat(frame.rendering.renderFormats, true, 2);
    return [formats[hdr] ?? gl.RGBA8, gl.DEPTH_COMPONENT32F].every(format =>
        gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)?.includes(2));
}
frame.rendering.samples = phone && !device.isWebGPU && supportsTwoSamples(device) ? 2 : 4;
// Steam reads the same depth map as the depth-of-field effect.
frame.rendering.sceneDepthMap = true;
// Apply Neutral once at composition, after the HDR effects and grading.
frame.rendering.toneMapping = TONEMAP_NEUTRAL;
// Full-size blur output keeps slow pans off the quarter-resolution sampling
// grid. PlayCanvas already scales this radius with the render height.
Object.assign(frame.dof, { enabled: true, nearBlur: false, highQuality: true });
Object.assign(frame.grading, { enabled: true, saturation: 1.07, contrast: 0.98, brightness: 1.16 });
Object.assign(frame.bloom, { intensity: 0.049, threshold: 0.676, blurLevel: 4 });
app.scene.fog.type = FOG_EXP2;
app.scene.fog.density = 0.0103;
app.scene.skyboxIntensity = 0.53;
app.scene.fog.color = col('c3d6da');
export const sun = node('Late morning');
sun.addComponent('light', {
    type: 'directional',
    color: col('fff0d9'),
    intensity: 1.27,
    castShadows: true,
    shadowResolution: 2048,
    shadowDistance: 54,
    shadowBias: 0.18,
    normalOffsetBias: 0.035,
    shadowType: SHADOW_PCF5_32F,
    numCascades: 2,
    cascadeDistribution: 0.58
});

export const inView = shadowCulling(app.scene, camera.camera, sun.light);
if (shadowCache) cacheShadows(app, sun.light.light);

const bounce = node('Bounce');
bounce.addComponent('light', { type: 'directional', color: col('cadfff'), intensity: 0.66 });
bounce.setEulerAngles(68, 142, 0);
// Fixed-resolution performance comparisons always use the wide master.
if (fixedSize) {
    // Match the poster to the fixed 16:9 camera even on an upright phone.
    document.querySelector('#stage picture source').remove();
    document.querySelector('#stage').classList.remove('adaptive');
}
let displayRatio;
function resize() {
    displayRatio = window.devicePixelRatio;
    if (fixedSize) {
        const [width, height] = fixedSize;
        if (canvas.width !== width || canvas.height !== height) app.graphicsDevice.setResolution(width, height);
    } else if (canvas.clientWidth < canvas.clientHeight) {
        // Keep the additional 1.1-megapixel ceiling for large portrait views.
        const w = canvas.clientWidth, h = canvas.clientHeight;
        const scale = Math.min(displayRatio, app.graphicsDevice.maxPixelRatio, Math.sqrt(1398 * 786 / (w * h)));
        const width = Math.round(w * scale), height = Math.round(h * scale);
        if (canvas.width !== width || canvas.height !== height) app.graphicsDevice.setResolution(width, height);
    } else app.graphicsDevice.resizeCanvas(canvas.clientWidth, canvas.clientHeight);
    // Four rings with six points per sector give 61 taps on tall phones.
    // Shorter views already use 51. Keep the full-size blur output.
    const compact = canvas.height <= 810;
    const fourRings = compact || (phone && canvas.height > canvas.width);
    frame.dof.blurRings = fourRings ? 4 : 5;
    frame.dof.blurRingPoints = compact ? 5 : 6;
    frame.dof.blurRadius = fourRings ? 4.43 : 4.5;
    app.renderNextFrame = true;
}
new ResizeObserver(resize).observe(canvas);
resize();
// Moving between displays can change DPR without changing the CSS box.
app.on('update', () => {
    if (window.devicePixelRatio !== displayRatio) resize();
});

export const sky = new RailwaySky(app.graphicsDevice, prepass);
Object.assign(sky, {
    light: sun.light,
    elevation: 42,
    azimuth: -34,
    sunIntensity: 1.53,
    luminance: 0.82,
    rayleigh: 1.55,
    turbidity: 2.1,
    cloudType: CLOUDTYPE_VOLUMETRIC,
    cloudCoverage: 0.43,
    cloudResolution: 0.5,
    cloudQuality: 0.46,
    cloudBrightness: 0.65,
    cloudSunDimming: 0.39,
    cloudHeight: 1650,
    cloudSize: 5350,
    cloudThickness: 1450,
    windDirection: 32,
    lighting: true
});
frame.addEffect(sky);
frame.update();

const meshes = new Map();
const bakedMaterials = new Set();
const shadeTyre = wheelShade(app.graphicsDevice);
const shadeGear = gearShade(app.graphicsDevice);
let aoEnabled = true, reflectionsEnabled = true;
meshoptInitialize({ decoder: MeshoptDecoder });
// Start the transcoder alongside the opening download. PlayCanvas chooses
// a supported GPU format and keeps the linear mip chain from each KTX2.
basisInitialize({
    glueUrl: './basis/basis.wasm.js',
    wasmUrl: './basis/basis.wasm.wasm',
    numWorkers: 2,
    eagerWorkers: false
});

// Returning null lets PlayCanvas decode each embedded image as usual.
// Spread the story texture uploads over the opening instead of submitting
// a hundred images to WebGL in a single frame.
function storyImages() {
    const pending = [];
    function next() {
        for (const decode of pending.splice(0, 4)) decode(null, null);
        if (pending.length) requestAnimationFrame(next);
    }
    return (image, decode) => {
        if (pending.length === 0) requestAnimationFrame(next);
        pending.push(decode);
    };
}

// Fetch delivers decoded bytes even when Content-Length counts compressed bytes.
// The GLB header gives the decoded length and can span several stream chunks.
function modelProgress(progress) {
    const header = new Uint8Array(12);
    let received = 0, size = 0;
    return new TransformStream({
        transform(chunk, controller) {
            if (received < header.length) {
                header.set(chunk.subarray(0, header.length - received), received);
                if (received + chunk.length >= header.length) size = new DataView(header.buffer).getUint32(8, true);
            }
            received += chunk.byteLength;
            if (received < size) progress(received / size);
            controller.enqueue(chunk);
        }
    });
}

async function loadLibrary(name, source, progress) {
    const response = await fetch(source);
    if (!response.ok) throw new Error('Railway download failed (' + response.status + ')');
    let body = response.body;
    if (source.startsWith('data:application/gzip;')) {
        body = body.pipeThrough(new DecompressionStream('gzip'));
    } else if (progress) {
        body = body.pipeThrough(modelProgress(progress));
    }
    const contents = await new Response(body).arrayBuffer();
    progress?.(1);
    // Hand the decoded bytes straight to PlayCanvas. A second request
    // through a blob URL would copy the whole model again.
    return new Promise((resolve, reject) => {
        const asset = new Asset(name, 'container', { url: name + '.glb', contents }, {}, {
            image: { processAsync: name === 'Railway' ? storyImages() : undefined }
        });
        asset.once('load', () => {
            asset.file.contents = null;
            resolve(asset.resource);
        });
        asset.once('error', (err) => {
            app.assets.remove(asset);
            reject(err);
        });
        app.assets.add(asset);
        app.assets.load(asset);
    });
}
// The opening sets lie outside the probe grid. Keep the sampler valid
// until the story atlas arrives, then switch all reflective materials.
let sceneryAtlas = texture(1, () => {});
const reflective = new Set();
export function useScenery(material) {
    reflective.add(material);
    material.setParameter('sceneryAtlas', sceneryAtlas);
    material.setParameter('sceneryStrength', reflectionsEnabled ? 1 : 0);
}

function registerModels(resource) {
    const extras = new Map(resource.data.gltf.nodes.map(n => [n.name, n.extras]));
    const template = resource.instantiateRenderEntity();
    for (const render of template.findComponents('render')) {
        const t = render.entity;
        const { mesh, material } = render.meshInstances[0];
        const map = material.aoMap;
        if (!map) throw new Error('Missing AO texture on ' + t.name);
        map.anisotropy = 4;
        const liveried = mesh.vertexBuffer.format.elements.some((e) => e.name === SEMANTIC_TEXCOORD1);
        const data = extras.get(t.name);
        if (data?.distant) registerDetail(mesh, t.name, data.distant.start);
        // Keep the vertex animation on passenger bodies only. Scenery and
        // rigid parts use their own finishes and can share depth programs.
        const finish = liveried ? enamel : data?.figure?.passenger ? passenger : surface(t.name);
        if (!bakedMaterials.has(finish)) {
            bakedMaterials.add(finish);
            if (liveried || finish === eyes || finish === cabGlass) useScenery(finish);
            // The first map enables AO in the shared shader. Every instance
            // binds its own linear texture, including the first one.
            finish.aoMap = map;
            finish.aoMapChannel = 'r';
            finish.aoMapUv = 0;
            finish.aoIntensity = aoEnabled ? 1 : 0;
            if (finish === turnedSteel) shadeTyre(finish);
            if (finish === motionSteel) shadeGear(finish);
            finish.update();
        }
        const pivot = t.getLocalPosition().clone();
        const rows = finish === turnedSteel ? wheelRows(t.name, pivot.x) : null;
        meshes.set(t.name, { mesh, pivot, material: finish, map, rows, extras: data });
    }
    registerVehicles(app.graphicsDevice, resource, meshes, distantEnamel);
    if (!bakedMaterials.has(distantEnamel)) {
        bakedMaterials.add(distantEnamel);
        useScenery(distantEnamel);
        shadeTyre(distantEnamel, true);
        distantEnamel.aoMap = meshes.get('Distant Thomas').map;
        distantEnamel.aoMapChannel = 'r';
        distantEnamel.aoMapUv = 0;
        distantEnamel.aoIntensity = aoEnabled ? 1 : 0;
        distantEnamel.update();
    }
    template.destroy();
}

export async function loadIntro(progress) {
    const url = window.introURL || document.querySelector('#intro-model').href;
    const opening = await loadLibrary('Intro', url, progress);
    registerModels(opening);
}

// Keep a successful download if the other request needs retrying.
let railway, atlas;
export async function loadStory(progress) {
    railway ??= loadLibrary('Railway', window.railwayURL || './media/railway.glb?v=scenery1', progress)
        .catch((error) => { railway = null; throw error; });
    atlas ??= loadProbes(app.graphicsDevice).catch((error) => { atlas = null; throw error; });
    const [resource, probes] = await Promise.all([railway, atlas]);
    for (const material of reflective) material.setParameter('sceneryAtlas', probes);
    sceneryAtlas.destroy();
    sceneryAtlas = probes;
    registerModels(resource);
}
export const matte = paint();
const bakedMatte = paint();
const passenger = paint();
const limb = paint();
const enamel = engineFinish(
    app.graphicsDevice,
    paint({ gloss: 0.755, clearCoat: 0.31, clearCoatGloss: 0.835, reflectivity: 1.65 })
);
const distantEnamel = vehicleFinish(enamel);
const brightwork = paint({ gloss: 0.61, metalness: 0.48 });
const turnedSteel = paint({ gloss: 0.892, metalness: 0.96 });
// DynamicSky supplies the upper hemisphere. Close to the track, a plain
// sky probe misses the contrast between the bright horizon, the underframe
// and the rail head. Approximate that part of the reflection in world space.
// The rounded, turned profile carries the highlights as the view changes.
turnedSteel.shaderChunksVersion = '2.25';
turnedSteel.getShaderChunks().set(
    'reflectionEnvPS',
    `
    #define addReflection addSkyReflection
    ${ShaderChunks.get(app.graphicsDevice).get('reflectionEnvPS')}
    #undef addReflection
    void addReflection(vec3 ray, float gloss) {
        vec3 sky = calcReflection(ray, gloss);
        float h = ray.y;
        float blur = max(0.055, fwidth(h) * 0.52);
        float horizon = smoothstep(-0.02-blur, 0.02+blur, h);
        float skyLight = 1.0 - smoothstep(0.01, 0.26+blur, abs(h-0.18));
        float rail = 1.0 - smoothstep(0.016, 0.104+blur, abs(h+0.69));
        float groundLight = smoothstep(-0.16, 0.68, -h);
        vec3 ground = mix(vec3(0.038,0.044,0.056), vec3(0.31,0.305,0.30), groundLight);
        ground += vec3(0.79,0.81,0.85) * rail;
        vec3 upper = sky * 1.15 + vec3(0.11,0.13,0.16) + vec3(0.82) * skyLight;
        vec3 reflected = mix(ground, upper, horizon);
        #ifdef POLISHED_MOTION
            // The broad faces of the rods cross the horizon together. A
            // softer reflection here keeps the whole linkage from flashing.
            float face = smoothstep(0.74, 0.97, abs(dot(vNormalW.xz, gearFrame.zw)));
            float band = 1.0 - smoothstep(0.0, 0.19+blur, abs(ray.z - 0.48*h - 0.19));
            vec3 soft = mix(vec3(0.23,0.27,0.32), vec3(0.72,0.78,0.84), smoothstep(-0.25,0.10,h));
            reflected = mix(reflected, soft + 0.46*band, 0.78*face);
        #endif
        // Soften the brightest steel reflections before tone mapping.
        vec3 peak = max(reflected - 0.54, vec3(0.0));
        reflected += peak / (1.0 + 1.28 * peak) - peak;
        dReflection += vec4(reflected, material_reflectivity);
    }
`
);
turnedSteel.shaderChunks.wgsl.set(
    'reflectionEnvPS',
    `
    ${ShaderChunks.get(app.graphicsDevice, 'wgsl').get('reflectionEnvPS')?.replace('fn addReflection(', 'fn addSkyReflection(')}
    fn addReflection(ray: vec3f, gloss: f32) {
        let sky = calcReflection(ray, gloss);
        let h = ray.y;
        let blur = max(0.055, fwidth(h) * 0.52);
        let horizon = smoothstep(-0.02-blur, 0.02+blur, h);
        let skyLight = 1.0 - smoothstep(0.01, 0.26+blur, abs(h-0.18));
        let rail = 1.0 - smoothstep(0.016, 0.104+blur, abs(h+0.69));
        let groundLight = smoothstep(-0.16, 0.68, -h);
        var ground = mix(vec3f(0.038,0.044,0.056), vec3f(0.31,0.305,0.30), groundLight);
        ground += vec3f(0.79,0.81,0.85) * rail;
        let upper = sky * 1.15 + vec3f(0.11,0.13,0.16) + vec3f(0.82) * skyLight;
        var reflected = mix(ground, upper, horizon);
        #ifdef POLISHED_MOTION
            // The broad faces of the rods cross the horizon together. A
            // softer reflection here keeps the whole linkage from flashing.
            let face = smoothstep(0.74, 0.97, abs(dot(vNormalW.xz, uniform.gearFrame.zw)));
            let band = 1.0 - smoothstep(0.0, 0.19+blur, abs(ray.z - 0.48*h - 0.19));
            let soft = mix(vec3f(0.23,0.27,0.32), vec3f(0.72,0.78,0.84), smoothstep(-0.25,0.10,h));
            reflected = mix(reflected, soft + 0.46*band, 0.78*face);
        #endif
        // Soften the brightest steel reflections before tone mapping.
        let peak = max(reflected - 0.54, vec3f(0.0));
        reflected += peak / (1.0 + 1.28 * peak) - peak;
        dReflection += vec4f(reflected, uniform.material_reflectivity);
    }
`
);
turnedSteel.update();
const motionSteel = turnedSteel.clone();
motionSteel.setDefine('POLISHED_MOTION', true);
motionSteel.gloss = 0.855;
motionSteel.update();
const polishedBrass = paint({ gloss: 0.84, metalness: 0.9 });
const china = paint({ gloss: 0.391 });
// The black pupil and porcelain white share one polished surface.
const eyes = paint({
    gloss: 0.79,
    reflectivity: 1.55,
    useMetalnessSpecularColor: true,
    specular: Color.WHITE.clone(),
    specularityFactor: 0.53
});
eyes.shaderChunksVersion = '2.25';
surfaceReflections(app.graphicsDevice, eyes.getShaderChunks());
surfaceReflectionsWGSL(app.graphicsDevice, eyes.shaderChunks.wgsl);
eyes.update();
// Gordon's uncoated face has 44% of the usual dielectric reflectance
// at normal incidence. Express it through the same Fresnel term as china
// so the two faces share a shader. PlayCanvas takes the reciprocal IOR.
const faceFresnel = Math.sqrt(0.04 * 0.44);
const gordonFace = paint({ gloss: 0.35, refractionIndex: (1 - faceFresnel) / (1 + faceFresnel) });
const lacquer = paint({ gloss: 0.57, metalness: 0.075 });
// A single sheet per aperture. Preserve the environment highlights as
// the passengers' view through the glass becomes more transparent.
const glazing = paint({
    diffuseVertexColor: false,
    diffuse: col('608894'),
    gloss: 0.967,
    metalness: 0.18,
    opacity: 0.29,
    opacityFadesSpecular: false,
    blendType: BLEND_NORMAL,
    depthWrite: false,
    cull: CULLFACE_NONE,
    twoSidedLighting: true
});
const cabGlass = glazing.clone();
// Keep the small panes legible against the shaded cab interior. The
// frame occludes diffuse light, but the glass still reflects the sky.
cabGlass.diffuse = col('213842');
cabGlass.opacity = 0.47;
cabGlass.occludeSpecular = SPECOCC_NONE;
cabGlass.reflectivity = 3.6;
cabGlass.shaderChunksVersion = '2.25';
surfaceReflections(app.graphicsDevice, cabGlass.getShaderChunks());
surfaceReflectionsWGSL(app.graphicsDevice, cabGlass.shaderChunks.wgsl);
cabGlass.update();
// Compare the baked and unoccluded views without recompiling the shaders.
export function setBakedAO(enabled) {
    aoEnabled = enabled;
    for (const material of bakedMaterials) {
        material.aoIntensity = enabled ? 1 : 0;
        material.update();
    }
    app.renderNextFrame = true;
}
export function setSceneryReflections(enabled) {
    reflectionsEnabled = enabled;
    for (const material of reflective) material.setParameter('sceneryStrength', enabled ? 1 : 0);
    app.renderNextFrame = true;
}
export function draw(name, mesh, material, parent, x, y, z, shadows = true) {
    const e = node(name, parent, x, y, z);
    const mi = new MeshInstance(mesh, material, e);
    if (shadows) mi.isVisibleFunc = (view) => inView(view, mi.aabb);
    if (material.visibleAt) {
        mi.isVisibleFunc = (view) => inView(view, mi.aabb) && material.visibleAt(e.getWorldTransform().data);
    }
    if (mesh.morph) mi.morphInstance = new MorphInstance(mesh.morph);
    e.addComponent('render', { meshInstances: [mi], castShadows: shadows });
    return e;
}
function surface(name) {
    if (/^Person.*(Arm|Leg)$/.test(name)) return limb;
    if (name.endsWith('Whistle')) return polishedBrass;
    if (name.startsWith('Tyre')) return turnedSteel;
    if (name === 'GordonGlass' || name === 'ThomasGlass') return cabGlass;
    if (name.endsWith('Buffer')) return brightwork;
    if (name.endsWith('Glass')) return glazing;
    if (name.startsWith('Gear')) return motionSteel;
    if (name.startsWith('Coach') || ['TeakCoach', 'Annie', 'Clarabel'].includes(name)) return lacquer;
    if (name === 'Gface') return gordonFace;
    if (name.includes('eye')) return eyes;
    return /^[GT][a-z]+$/.test(name) && name !== 'Tank' ? china : bakedMatte;
}
// Derived meshes (instance batches and Gordon’s split tender) keep the
// source UVs and therefore need the same texture override.
export function copyBakedAO(source, target) {
    const map = source.getParameter('texture_aoMap');
    if (map) {
        target.setParameter('texture_aoMap', map.data);
        target.drawBucket = source.drawBucket;
    }
}
function mergeVehicle(root, vehicle) {
    let name = root.name;
    if (name === 'T') name = 'Thomas';
    if (name === 'G') name = 'Gordon';
    if (name === 'TeakCoach') name = root.findByName('Annie') ? 'Annie' : 'Clarabel';
    const batch = 'Distant ' + name;
    const source = root.findComponents('render').map(r => r.meshInstances[0]);
    const items = modelExtras(batch).parts.map(key => {
        const index = source.findIndex(mi => mi.node.name === key);
        if (index < 0) throw Error('Missing ' + key + ' on ' + batch);
        return source.splice(index, 1)[0];
    });
    // The empty wagon already takes just one draw.
    if (name === 'Mineral' && !items[1].node.enabled) return;
    const merged = part(batch, root);
    const [target] = merged.render.meshInstances;
    // Vertices in the combined buffer still use their individual pivot
    // spaces. Keep the two original visibility tests for static wagons,
    // where the load and wagon can straddle the edge of a shadow cascade.
    if (name === 'Mineral') {
        target.isVisibleFunc = view => inView(view, items[0].aabb) || inView(view, items[1].aabb);
    } else {
        const main = root.render ?? root.findByName(name).render;
        const bounds = main.meshInstances[0].mesh.aabb.clone();
        bounds.halfExtents.addScalar(0.65);
        target.setCustomAabb(bounds);
    }
    const pose = new Float32Array(items.length * 16);
    target.setParameter('vehiclePose[0]', pose);
    target.visible = false;
    app.on('prerender', () => {
        const low = vehicle.level === 3;
        if (low !== target.visible) {
            target.visible = low;
            for (const mi of items) mi.visible = !low;
        }
        if (!low || !root.enabled) return;
        for (let i = 0; i < items.length; i++) {
            const entity = items[i].node;
            if (entity.enabled) pose.set(entity.getWorldTransform().data, i * 16);
            else pose.fill(0, i * 16, i * 16 + 16);
        }
    });
}

export function modelExtras(name) {
    return meshes.get(name).extras;
}
export function part(name, parent, x = 0, y = 0, z = 0, rot = 0) {
    const { mesh, pivot, material, map, rows, extras } = meshes.get(name);
    const e = draw(name, mesh, material, parent, x + pivot.x, y + pivot.y, z + pivot.z, !name.endsWith('Glass'));
    const mi = e.render.meshInstances[0];
    mi.setParameter('texture_aoMap', map);
    // Material IDs change as libraries load. Keep the opaque train and
    // buildings ahead of the ground, so hidden grass and ballast cost less.
    if (material.blendType === BLEND_NONE) mi.drawBucket = 128;
    if (rows) mi.setParameter('wheelRows', rows);
    if (extras?.depth || extras?.facing || extras?.near || extras?.medium || extras?.low) geometry.register(mi, extras);
    if (rot) e.setLocalEulerAngles(0, rot, 0);
    return e;
}

// Round members, including bicycle spokes and lamp brackets, share a mesh
// with the rest of the set. Build a ring perpendicular to the member.
export function rod(batch, from, to, radius, colour = 0x292728, top = radius, sides = 8) {
    const axis = new Vec3(...to).sub(new Vec3(...from)).normalize();
    const u = new Vec3().cross(axis, Math.abs(axis.y) > 0.9 ? Vec3.RIGHT : Vec3.UP).normalize();
    const v = new Vec3().cross(axis, u);
    const start = batch.p.length / 3;
    for (let i = 0; i < sides; i++) {
        const a = i * (2 * PI) / sides;
        const n = u.clone().mulScalar(cos(a)).addScaled(v, sin(a));
        for (const [p, r] of [[from, radius], [to, top]]) {
            batch.vertex(p[0] + r * n.x, p[1] + r * n.y, p[2] + r * n.z, n.x, n.y, n.z, colour);
        }
        const j = start + i * 2, k = start + ((i + 1) % sides) * 2;
        batch.f.push(j, k, j + 1, k, k + 1, j + 1);
    }
}

// Small static batches keep the CPU cost independent of the number of sleepers,
// leaves and fence posts in a shot. The positions are local to a scenery tile.
export class Batch {
    p = [];
    n = [];
    c = [];
    f = [];
    uv = [];
    vertex(x, y, z, nx, ny, nz, c, k = 1, u = 0, v = 0) {
        this.p.push(x, y, z);
        this.n.push(nx, ny, nz);
        this.c.push(min(255, (c >> 16) * k), min(255, ((c >> 8) & 255) * k), min(255, (c & 255) * k), 255);
        this.uv.push(u, v);
    }
    box(x, y, z, w, h, d, c) {
        const half = [w / 2, h / 2, d / 2];
        for (let a = 0; a < 3; a++)
            for (let s = -1; s <= 1; s += 2) {
                const b = (a + 1) % 3,
                    l = (a + 2) % 3;
                const n = [0, 0, 0];
                n[a] = s;
                const k = this.p.length / 3;
                for (const sign of [
                    [-1, -1],
                    [1, -1],
                    [1, 1],
                    [-1, 1]
                ]) {
                    const p = [x, y, z];
                    p[a] += s * half[a];
                    p[b] += s * sign[0] * half[b];
                    p[l] += sign[1] * half[l];
                    this.vertex(...p, ...n, c, 1, p[a === 0 ? 1 : 0] / 4, p[a === 2 ? 1 : 2] / 4);
                }
                this.f.push(k, k + 1, k + 2, k, k + 2, k + 3);
            }
    }
    blob(x, y, z, w, h, d, c, rough = 0.15, rings = 6, segments = 10, contrast = 0.16) {
        const base = this.p.length / 3;
        for (let i = 0; i <= rings; i++) {
            const a = (i * PI) / rings,
                b = sin(a),
                ny = cos(a);
            for (let j = 0; j < segments; j++) {
                const t = ((j + i * 0.5) * 2 * PI) / segments,
                    nx = b * cos(t),
                    nz = b * sin(t),
                    r = 1 + random(-rough, rough) * b;
                const f = 1 / Math.hypot(nx / w, ny / h, nz / d);
                this.vertex(
                    x + w * nx * r,
                    y + h * ny * r,
                    z + d * nz * r,
                    (nx * f) / w,
                    (ny * f) / h,
                    (nz * f) / d,
                    c,
                    0.92 + ny * contrast + random(-rough, rough)
                );
                if (i) {
                    const p = base + i * segments + j,
                        q = base + i * segments + ((j + 1) % segments);
                    this.f.push(p - segments, q - segments, p, q - segments, q, p);
                }
            }
        }
    }
    mesh(tangents = false, centres = null) {
        const mesh = new Mesh(app.graphicsDevice);
        mesh.setPositions(this.p);
        mesh.setNormals(this.n);
        mesh.setColors32(new Uint8Array(this.c));
        if (centres) mesh.setVertexStream(SEMANTIC_TEXCOORD0, centres, 3);
        else mesh.setUvs(0, this.uv);
        if (tangents)
            mesh.setVertexStream(SEMANTIC_TANGENT, calculateTangents(this.p, this.n, this.uv, this.f), 4);
        mesh.setIndices(this.f);
        mesh.update();
        return mesh;
    }
    add(parent, mat = matte, shadow = true) {
        return draw('Scenery', this.mesh(), mat, parent, 0, 0, 0, shadow);
    }
}
