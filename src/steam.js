import {
    ADDRESS_CLAMP_TO_EDGE, ADDRESS_REPEAT, BLEND_NORMAL, BUFFER_DYNAMIC, BoundingBox, COMPOSESLOT_HDR,
    CameraFrameEffect, Color, FILTER_LINEAR, FRAMERESOURCE_DEPTH, Layer, LayerComposition, Mesh,
    PIXELFORMAT_RGBA8, RenderPassForward, RenderTarget, SEMANTIC_ATTR11, SEMANTIC_ATTR12,
    SEMANTIC_ATTR14, SEMANTIC_POSITION, ShaderMaterial, TYPE_FLOAT32, Texture, Vec3, VertexBuffer,
    VertexFormat
} from 'playcanvas';
import { app, camera, draw, frame, range } from './engine.js';

// A small repeating 3D noise field moves with the expanding steam. Use
// a separate random stream so this has no effect on the scenery layout.
function turbulence() {
    const size = 48;
    const noise = new Texture(app.graphicsDevice, {
        name: 'Steam turbulence',
        width: size,
        height: size,
        depth: size,
        volume: true,
        format: PIXELFORMAT_RGBA8,
        mipmaps: false,
        addressU: ADDRESS_REPEAT,
        addressV: ADDRESS_REPEAT,
        addressW: ADDRESS_REPEAT,
        minFilter: FILTER_LINEAR,
        magFilter: FILTER_LINEAR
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

// A transparent plume otherwise inherits the depth of the sky behind it.
// Draw it against the scene depth at reduced resolution, then blend it
// over the focused scene in linear light before grading and tone mapping.
const layer = new Layer({ name: 'Exhaust' });
// The layer belongs only to the steam pass, never the main colour pass.
const composition = new LayerComposition('Steam');
composition.pushTransparent(layer);
camera.camera.layers = [...camera.camera.layers, layer.id];
const clear = new Color(0, 0, 0, 0);
class SteamPass extends RenderPassForward {
    updateClears() {
        this.setClearColor(clear);
    }
}
class SteamEffect extends CameraFrameEffect {
    constructor(device) {
        super(device, 'steam', {
            slot: COMPOSESLOT_HDR,
            requires: [FRAMERESOURCE_DEPTH],
            glsl: `
                uniform sampler2D steamTexture;
                vec3 applySteam(vec3 colour, vec2 uv) {
                    vec4 steam = texture2D(steamTexture, uv);
                    return steam.rgb + colour * (1.0 - steam.a);
                }
            `,
            wgsl: `
                var steamTexture: texture_2d<f32>;
                var steamTextureSampler: sampler;
                fn applySteam(colour: vec3f, uv: vec2f) -> vec3f {
                    let steam = textureSample(steamTexture, steamTextureSampler, uv);
                    return steam.rgb + colour * (1.0 - steam.a);
                }
            `
        });
    }
    createPasses(resources, passes) {
        const colorBuffer = new Texture(this.device, {
            name: 'Steam', width: 1, height: 1, format: PIXELFORMAT_RGBA8, mipmaps: false,
            addressU: ADDRESS_CLAMP_TO_EDGE, addressV: ADDRESS_CLAMP_TO_EDGE,
            minFilter: FILTER_LINEAR, magFilter: FILTER_LINEAR
        });
        this.target = new RenderTarget({ colorBuffer, depth: false });
        this.pass = new SteamPass(this.device, app.scene, camera.camera);
        this.pass.init(this.target, { resizeSource: resources.depth.texture, scaleX: 0.66, scaleY: 0.66 });
        this.pass.layerComposition = composition;
        this.pass.addLayer(layer, true, false);
        passes.postScene.push(this.pass);
        this.setUniform('steamTexture', colorBuffer);
    }
    destroyPasses() {
        this.pass?.destroy();
        this.target?.destroyTextureBuffers();
        this.target?.destroy();
    }
}
frame.addEffect(new SteamEffect(app.graphicsDevice));

// A quad bounds the projection of each parcel. Sample its interior in
// world axes so turning the camera never rotates the turbulence.
const vertexGLSL = `
    attribute vec3 vertex_position;
    attribute vec4 parcel;
    attribute vec4 flow;
    attribute vec4 properties;
    uniform mat4 matrix_view;
    uniform mat4 matrix_viewProjection;
    varying vec3 offset;
    varying vec3 worldPos;
    varying vec2 screenUV;
    varying vec4 vapour;
    varying vec4 eddies;
    varying float defocus;
    void main() {
        offset = vertex_position * mat3(matrix_view);
        worldPos = parcel.xyz + parcel.w * offset;
        vapour = vec4(properties.xyz, parcel.w);
        eddies = flow;
        defocus = properties.w;
        gl_Position = matrix_viewProjection * vec4(worldPos, 1.0);
        screenUV = gl_Position.xy / gl_Position.w * 0.5 + 0.5;
    }
`;

const fragmentGLSL = `
    #include "screenDepthPS"
    varying vec3 offset;
    varying vec3 worldPos;
    varying vec2 screenUV;
    varying vec4 vapour;
    varying vec4 eddies;
    varying float defocus;
    uniform highp sampler3D turbulence;
    uniform vec3 railSun;
    uniform vec3 view_position;
    uniform vec4 chimneyMouth;
    void main() {
        float r2 = dot(offset, offset);
        if (r2 >= 1.0) discard;
        float radius = vapour.w;
        float gap = getLinearScreenDepth(screenUV) - 1.0 / gl_FragCoord.w;
        float coverage = smoothstep(0.0, min(0.85, radius * 0.74), gap);
        if (vapour.y < 0.5) {
            vec3 delta = worldPos - chimneyMouth.xyz;
            float rise = max(0.0, delta.y);
            float rim = chimneyMouth.w + rise * (0.32 + rise);
            float aperture = 1.0 - smoothstep(0.75 * rim, rim, length(delta.xz));
            coverage *= smoothstep(-0.002, 0.022, delta.y) * mix(aperture, 1.0, smoothstep(0.16, 0.54, rise));
        }
        // The jets spread across the ballast. Keep the low edge soft at
        // rail level even where the scene depth is several tracks away.
        if (vapour.y > 3.5) coverage *= smoothstep(-0.15, 0.09, worldPos.y);
        if (coverage <= 0.0) discard;

        // Follow a rolling, expanding parcel. Warp the large folds first,
        // then break up their edges with two finer scales of moving vapour.
        vec3 eye = normalize(view_position - worldPos);
        vec3 front = offset + eye * (0.55 * sqrt(1.0 - r2));
        vec3 p = eddies.xyz + 2.1 * front;
        vec4 fold = texture(turbulence, p / 48.0) - 0.5;
        vec3 curl = p * 2.67 + 1.55 * fold.yzx + vec3(0.0, eddies.w, 0.0);
        vec4 rolls = texture(turbulence, curl / 48.0) - 0.5;
        float fine = texture(turbulence, (p * 7.6 + 2.0 * rolls.xyz) / 48.0).x - 0.5;
        float mixIn = (0.34 + 0.66 * smoothstep(0.0, 0.21, eddies.w)) * (1.0 - 0.85 * defocus);
        float air = fold.w + 0.58 * rolls.w + 0.29 * fine;
        vec3 q = offset + (0.78 * fold.xyz + 0.32 * rolls.xyz) * mixIn;
        float thickness = 1.0 - smoothstep(0.12, 0.99, length(q) - air * mixIn * 0.74);
        thickness *= max(0.0, 1.0 + air * mixIn * 2.8) * (1.0 - smoothstep(0.61, 1.0, r2));

        // Dense condensate breaks into uneven wet folds as it leaves
        // the jet. Leave clearer pockets of air between the rolls.
        if (vapour.y > 4.5) thickness *= smoothstep(-0.28, 0.14, air) * 1.46;

        // Use the shaded underside of the billow and a second sample
        // towards the key light to pick out sunlit ridges and dark hollows.
        float shadow = texture(turbulence, (p + 0.74 * railSun) / 48.0).w;
        vec3 normal = normalize(front + mixIn * (fold.xyz + 0.52 * rolls.xyz));
        float lit = clamp(0.44 + 0.34 * dot(railSun, normal) + 0.25 * normal.y
                        + 0.97 * mixIn * (0.5 - shadow), 0.0, 1.0);
        vec3 colour = mix(vec3(0.235,0.27,0.335), vec3(1.055,1.05,1.028), lit);
        if (vapour.y > 3.5) {
            // Skylight reaches the upper folds, less so under the footplate.
            colour *= mix(vec3(0.62,0.68,0.76), vec3(1.08), smoothstep(-0.02, 0.76, worldPos.y));
        }
        colour *= 1.0 - vapour.z * (1.0 - 0.55 * lit);
        colour = mix(colour, vec3(0.58,0.68,0.75), 0.65 * defocus);
        float opacity = 1.0 - exp(-thickness * vapour.x * coverage);
        gl_FragColor = vec4(colour, opacity);
    }
`;

const vertexWGSL = `
    attribute vertex_position: vec3f;
    attribute parcel: vec4f;
    attribute flow: vec4f;
    attribute properties: vec4f;
    uniform matrix_view: mat4x4f;
    uniform matrix_viewProjection: mat4x4f;
    varying offset: vec3f;
    varying worldPos: vec3f;
    varying screenUV: vec2f;
    varying vapour: vec4f;
    varying eddies: vec4f;
    varying defocus: f32;
    @vertex
    fn vertexMain(input: VertexInput) -> VertexOutput {
        var output: VertexOutput;
        output.offset = vertex_position * mat3x3f(uniform.matrix_view[0].xyz, uniform.matrix_view[1].xyz, uniform.matrix_view[2].xyz);
        output.worldPos = parcel.xyz + parcel.w * output.offset;
        output.vapour = vec4f(properties.xyz, parcel.w);
        output.eddies = flow;
        output.defocus = properties.w;
        output.position = uniform.matrix_viewProjection * vec4f(output.worldPos, 1.0);
        // WebGPU depth textures start at the top left.
        output.screenUV = output.position.xy / output.position.w * vec2f(0.5, -0.5) + 0.5;
        return output;
    }
`;

const fragmentWGSL = `
    #include "screenDepthPS"
    varying offset: vec3f;
    varying worldPos: vec3f;
    varying screenUV: vec2f;
    varying vapour: vec4f;
    varying eddies: vec4f;
    varying defocus: f32;
    var turbulence: texture_3d<f32>;
    var turbulenceSampler: sampler;
    uniform railSun: vec3f;
    uniform view_position: vec3f;
    uniform chimneyMouth: vec4f;
    @fragment
    fn fragmentMain(input: FragmentInput) -> FragmentOutput {
        var output: FragmentOutput;
        let r2 = dot(offset, offset);
        if (r2 >= 1.0) { discard; }
        let radius = vapour.w;
        let gap = getLinearScreenDepth(screenUV) - 1.0 / pcPosition.w;
        var coverage = smoothstep(0.0, min(0.85, radius * 0.74), gap);
        if (vapour.y < 0.5) {
            let delta = worldPos - uniform.chimneyMouth.xyz;
            let rise = max(0.0, delta.y);
            let rim = uniform.chimneyMouth.w + rise * (0.32 + rise);
            let aperture = 1.0 - smoothstep(0.75 * rim, rim, length(delta.xz));
            coverage *= smoothstep(-0.002, 0.022, delta.y) * mix(aperture, 1.0, smoothstep(0.16, 0.54, rise));
        }
        // The jets spread across the ballast. Keep the low edge soft at
        // rail level even where the scene depth is several tracks away.
        if (vapour.y > 3.5) { coverage *= smoothstep(-0.15, 0.09, worldPos.y); }
        if (coverage <= 0.0) { discard; }

        // Follow a rolling, expanding parcel. Warp the large folds first,
        // then break up their edges with two finer scales of moving vapour.
        let eye = normalize(uniform.view_position - worldPos);
        let front = offset + eye * (0.55 * sqrt(1.0 - r2));
        let p = eddies.xyz + 2.1 * front;
        let fold = textureSampleLevel(turbulence, turbulenceSampler, p / 48.0, 0.0) - 0.5;
        let curl = p * 2.67 + 1.55 * fold.yzx + vec3f(0.0, eddies.w, 0.0);
        let rolls = textureSampleLevel(turbulence, turbulenceSampler, curl / 48.0, 0.0) - 0.5;
        let fine = textureSampleLevel(turbulence, turbulenceSampler, (p * 7.6 + 2.0 * rolls.xyz) / 48.0, 0.0).x - 0.5;
        let mixIn = (0.34 + 0.66 * smoothstep(0.0, 0.21, eddies.w)) * (1.0 - 0.85 * defocus);
        let air = fold.w + 0.58 * rolls.w + 0.29 * fine;
        let q = offset + (0.78 * fold.xyz + 0.32 * rolls.xyz) * mixIn;
        var thickness = 1.0 - smoothstep(0.12, 0.99, length(q) - air * mixIn * 0.74);
        thickness *= max(0.0, 1.0 + air * mixIn * 2.8) * (1.0 - smoothstep(0.61, 1.0, r2));

        // Dense condensate breaks into uneven wet folds as it leaves
        // the jet. Leave clearer pockets of air between the rolls.
        if (vapour.y > 4.5) { thickness *= smoothstep(-0.28, 0.14, air) * 1.46; }

        // Use the shaded underside of the billow and a second sample
        // towards the key light to pick out sunlit ridges and dark hollows.
        let shadow = textureSampleLevel(turbulence, turbulenceSampler, (p + 0.74 * uniform.railSun) / 48.0, 0.0).w;
        let normal = normalize(front + mixIn * (fold.xyz + 0.52 * rolls.xyz));
        let lit = clamp(0.44 + 0.34 * dot(uniform.railSun, normal) + 0.25 * normal.y
                        + 0.97 * mixIn * (0.5 - shadow), 0.0, 1.0);
        var colour = mix(vec3f(0.235,0.27,0.335), vec3f(1.055,1.05,1.028), lit);
        if (vapour.y > 3.5) {
            // Skylight reaches the upper folds, less so under the footplate.
            colour *= mix(vec3f(0.62,0.68,0.76), vec3f(1.08), smoothstep(-0.02, 0.76, worldPos.y));
        }
        colour *= 1.0 - vapour.z * (1.0 - 0.55 * lit);
        colour = mix(colour, vec3f(0.58,0.68,0.75), 0.65 * defocus);
        let opacity = 1.0 - exp(-thickness * vapour.x * coverage);
        output.color = vec4f(colour, opacity);
        return output;
    }
`;

let sharedSteam;
function createSteamMaterial() {
    const material = new ShaderMaterial({
        uniqueName: 'RailwaySteam',
        attributes: {
            vertex_position: SEMANTIC_POSITION,
            parcel: SEMANTIC_ATTR11, flow: SEMANTIC_ATTR12, properties: SEMANTIC_ATTR14
        },
        vertexGLSL, fragmentGLSL, vertexWGSL, fragmentWGSL
    });
    material.blendType = BLEND_NORMAL;
    material.depthWrite = false;
    material.setParameter('turbulence', turbulence());
    return material;
}

// One sorted instance stream per engine, including low vents and whistles.
// The layout is [centre, radius], [noise origin, age], [density, outlet, soot, defocus].
export function steamCloud(tag, capacity, mouth) {
    const device = app.graphicsDevice;
    const mesh = new Mesh(device);
    mesh.setPositions([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]);
    mesh.setIndices([0,1,2, 0,2,3]);
    mesh.update();
    const material = sharedSteam ??= createSteamMaterial();
    const entity = draw(tag + ' exhaust', mesh, material, app.root, 0, 0, 0, false);
    entity.render.layers = [];
    const batch = entity.render.meshInstances[0];
    batch.setParameter('chimneyMouth', mouth);
    const format = new VertexFormat(device, [SEMANTIC_ATTR11, SEMANTIC_ATTR12, SEMANTIC_ATTR14]
        .map(semantic => ({ semantic, components: 4, type: TYPE_FLOAT32 })));
    const buffer = new VertexBuffer(device, format, capacity, { usage: BUFFER_DYNAMIC });
    const data = new Float32Array(buffer.lock());
    batch.setInstancing(buffer, true);
    layer.addMeshInstances([batch]);
    entity.once('destroy', () => {
        layer.removeMeshInstances([batch]);
        buffer.destroy();
    });

    const bounds = new BoundingBox(), low = new Vec3(), high = new Vec3();
    const order = [];
    return (parcels) => {
        order.length = 0;
        const forward = camera.forward;
        const eyeDepth = camera.getPosition().dot(forward);
        const { focusDistance, focusRange } = frame.dof;
        low.set(Infinity, Infinity, Infinity);
        high.set(-Infinity, -Infinity, -Infinity);
        for (const p of parcels) {
            if (p.density <= 0.0001) continue;
            const { x, y, z, radius: r } = p;
            low.x = Math.min(low.x, x - r);
            low.y = Math.min(low.y, y - r);
            low.z = Math.min(low.z, z - r);
            high.x = Math.max(high.x, x + r);
            high.y = Math.max(high.y, y + r);
            high.z = Math.max(high.z, z + r);
            p.depth = x * forward.x + y * forward.y + z * forward.z;
            order.push(p);
        }
        batch.visible = order.length > 0;
        batch.instancingCount = order.length;
        if (!batch.visible) return;
        order.sort((a, b) => b.depth - a.depth);
        let cursor = 0;
        for (const p of order) {
            // A distant plume should recede with its own train. Use its
            // actual depth, not the bridge, tree or sky beyond the steam.
            const depth = p.depth - eyeDepth;
            const blur = frame.dof.enabled ? range(depth - focusDistance, focusRange * 0.55, focusRange * 2.2 + 8) : 0;
            data[cursor++] = p.x;
            data[cursor++] = p.y;
            data[cursor++] = p.z;
            data[cursor++] = p.radius;
            data[cursor++] = p.u;
            data[cursor++] = p.v;
            data[cursor++] = p.w;
            data[cursor++] = p.age;
            data[cursor++] = p.density * (1 - blur * 0.86) * range(depth - camera.camera.nearClip, 0, p.radius);
            data[cursor++] = p.kind;
            data[cursor++] = p.soot;
            data[cursor++] = blur;
        }
        buffer.unlock(0, cursor * 4);
        bounds.setMinMax(low, high);
        batch.setCustomAabb(bounds);
    };
}
