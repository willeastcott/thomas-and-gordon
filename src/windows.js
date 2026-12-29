import { railwayLookupWGSL } from './reflections-wgsl.js';
import {
    ADDRESS_CLAMP_TO_EDGE, ASPECT_MANUAL, BoundingBox, Frustum, Layer, Mat4, PIXELFORMAT_SRGBA8,
    RenderTarget, Texture, Vec4
} from 'playcanvas';
import { distantExpress, nextMorning, opening, pullingCoaches, inValley } from './direction.js';
import { app, camera, col, node, useScenery } from './engine.js';
import { windowDetail } from './scene-detail.js';
import { railwayLookup } from './reflections.js';

// The windows share one planar reflection on the straights. On the bend
// each coach has its own heading, so the glass keeps its sky reflection.
export function coachReflections() {
    const query = new URLSearchParams(location.search);
    const testProbes = query.has('benchmark') && query.has('probes');
    const layer = new Layer({ name: 'Window scenery' });
    app.scene.layers.pushOpaque(layer);
    const scenery = new Set([
        'Station',
        'Wayside',
        'Platform fence',
        'BayBraces',
        'Platform',
        'Roundhouse bay',
        'House',
        'SignalBox',
        'Signal',
        'Arm',
        'Clock',
        'Hour',
        'Minute',
        'Sign',
        'Bench',
        'Post',
        'Scenery',
        'Grass',
        'Hedge',
        'Fence',
        'Elm',
        'Mill',
        'Sails',
        'Bridge',
        'Ramp',
        'Flag',
        'Boarding passengers',
        'Suitcases',
        'Barrow axle',
        'Gull',
        'Wing',
        'Primaries',
        'Feet',
        'Mineral',
        'MineralLoad'
    ]);
    const fill = node('Window light');
    fill.addComponent('light', {
        type: 'directional',
        color: col('ffefd5'),
        intensity: 1.55,
        castShadows: false,
        layers: [layer.id]
    });
    fill.setEulerAngles(56, 28, 0);
    const reflection = new Texture(app.graphicsDevice, {
        name: 'Coach reflection',
        width: 512,
        height: 288,
        mipmaps: false,
        addressU: ADDRESS_CLAMP_TO_EDGE,
        addressV: ADDRESS_CLAMP_TO_EDGE,
        format: PIXELFORMAT_SRGBA8
    });
    const mirror = node('Coach reflection');
    mirror.addComponent('camera', {
        priority: -5,
        layers: [layer.id],
        renderTarget: new RenderTarget({ colorBuffer: reflection, depth: true }),
        farClip: 110,
        nearClip: 0.1,
        clearColor: col('a9d8fa'),
        aspectRatioMode: ASPECT_MANUAL
    });
    const panes = new Set();
    const windows = [];
    function register(names) {
        for (const component of app.root.findComponents('render')) {
            if (names.includes(component.entity.name)) windows.push(component.meshInstances[0]);
            const name = component.entity.name;
            if ((name.startsWith('Person') || scenery.has(name)) && !component.layers.includes(layer.id)) {
                component.layers = [...component.layers, layer.id];
            }
        }
        for (const name of names) {
            const glass = app.root.findByName(name).render.meshInstances[0].material;
            if (!panes.has(glass)) {
                prepareGlass(glass);
                panes.add(glass);
            }
        }
    }
    function prepareGlass(glass) {
        useScenery(glass);
        glass.shaderChunksVersion = '2.25';
        glass.getShaderChunks().set(
            'emissivePS',
            `
        ${railwayLookup}
        uniform sampler2D windowReflection;
        uniform bool useProbes;
        uniform float paneX;
        void getEmission() {
            // Sky-only shots and panes outside the picture.
            if (paneX == -100.0) {
                dEmission = vec3(0.0);
                return;
            }
            // Moving doors leave the shared mirror plane and retain sky reflections.
            float side = (1.0-smoothstep(0.01,0.2,abs(vPositionW.x-paneX))) * smoothstep(0.95,1.0,abs(vNormalW.x));
            vec3 ray = normalize(vPositionW - view_position);
            float strength = 0.38 + 0.59 * pow(1.0-abs(ray.x),3.0);
            vec3 reflected;
            if (useProbes) {
                if (side == 0.0) {
                    dEmission = vec3(0.0);
                    return;
                }
                ray.x = -ray.x;
                vec4 sampleColor = reflectScenery(ray);
                // The platform canopy shades the glass at Knapford.
                float exposure = mix(0.48, 1.0, smoothstep(50.0, 65.0, vPositionW.z));
                reflected = (sampleColor.rgb + (1.0 - sampleColor.a) * vec3(0.4, 0.69, 0.96)) * sceneryStrength * exposure;
            } else {
                vec4 clip = matrix_viewProjection * vec4(vPositionW,1.0);
                vec2 uv = 0.5 + vec2(-0.5,0.5) * clip.xy / clip.w;
                reflected = texture2D(windowReflection,uv).rgb;
            }
            dEmission = reflected * strength * side * abs(vNormalW.x);
        }
    `
        );
        glass.shaderChunks.wgsl.set(
            'emissivePS',
            `
        ${railwayLookupWGSL}
        var windowReflection: texture_2d<f32>;
        var windowReflectionSampler: sampler;
        uniform useProbes: f32;
        uniform paneX: f32;
        fn getEmission() {
            // Sky-only shots and panes outside the picture.
            if (uniform.paneX == -100.0) {
                dEmission = vec3f(0.0);
                return;
            }
            // Moving doors leave the shared mirror plane and retain sky reflections.
            let side = (1.0-smoothstep(0.01,0.2,abs(vPositionW.x-uniform.paneX))) * smoothstep(0.95,1.0,abs(vNormalW.x));
            var ray = normalize(vPositionW - uniform.view_position);
            let strength = 0.38 + 0.59 * pow(1.0-abs(ray.x),3.0);
            var reflected: vec3f;
            if (uniform.useProbes > 0.5) {
                if (side == 0.0) {
                    dEmission = vec3f(0.0);
                    return;
                }
                ray.x = -ray.x;
                let sampleColor = reflectScenery(ray);
                // The platform canopy shades the glass at Knapford.
                let exposure = mix(0.48, 1.0, smoothstep(50.0, 65.0, vPositionW.z));
                reflected = (sampleColor.rgb + (1.0 - sampleColor.a) * vec3f(0.4, 0.69, 0.96)) * uniform.sceneryStrength * exposure;
            } else {
                let clip = uniform.matrix_viewProjection * vec4f(vPositionW,1.0);
                let uv = 0.5 + vec2f(-0.5,-0.5) * clip.xy / clip.w;
                reflected = textureSampleLevel(windowReflection, windowReflectionSampler, uv, 0.0).rgb;
            }
            dEmission = reflected * strength * side * abs(vNormalW.x);
        }
    `
        );
        glass.setParameter('windowReflection', reflection);
        glass.setParameter('useProbes', false);
        glass.setParameter('paneX', -100);
        glass.update();
    }

    let normalSign, distance;
    // Replace the near plane with the glass plane. This clips the opposite
    // platform and the scenery behind the mirror camera's view of the glass.
    const lens = mirror.camera;
    lens.calculateProjection = (projection) => {
        projection.setPerspective(lens.fov, lens.aspectRatio, lens.nearClip, lens.farClip);
        const m = projection.data;
        const x = normalSign * mirror.right.x;
        const y = normalSign * mirror.up.x;
        const z = -normalSign * mirror.forward.x;
        const dot = Math.abs(x) / m[0] + Math.abs(y) / m[5] - z - distance / lens.farClip;
        if (dot >= 0.001) {
            const k = 2 / dot;
            m[2] = x * k;
            m[6] = y * k;
            m[10] = z * k + 1;
            m[14] = -distance * k;
        }
        // Crop the frustum as well as the viewport. The same reflection
        // lands at the same texel, but off-pane scenery can be culled.
        const rect = lens.rect;
        m[0] /= rect.z;
        m[5] /= rect.w;
        m[8] = (2 * rect.x + rect.z - 1) / rect.z;
        m[9] = (2 * rect.y + rect.w - 1) / rect.w;
    };
    // The mirror also draws the crowd and buildings. Skip the entire view
    // when none of the reflective panes, including moving doors, can be seen.
    const frustum = new Frustum();
    const projection = new Mat4();
    const view = new Mat4();
    const pane = new BoundingBox();
    const corner = new Vec4();
    function visibleGlass(x) {
        const { fov, nearClip, farClip } = camera.camera;
        const { width, height } = app.graphicsDevice;
        projection.setPerspective(fov, width / height, nearClip, farClip);
        view.copy(camera.getWorldTransform()).invert();
        frustum.setFromMat4(projection.mul(view));
        let left = 1, right = 0, bottom = 1, top = 0;
        for (const meshInstance of windows) {
            if (!meshInstance.node.enabled) continue;
            const { center, halfExtents } = meshInstance.aabb;
            // Only the facing side inside the shader's 20 cm band reflects.
            if (Math.abs(center.x - x) > halfExtents.x + 0.21) continue;
            pane.copy(meshInstance.aabb);
            pane.center.x = x;
            pane.halfExtents.x = 0.21;
            if (!frustum.containsAabb(pane)) continue;
            for (let i = 0; i < 8; i++) {
                corner.set(x + (i & 1 ? 0.21 : -0.21),
                    center.y + (i & 2 ? halfExtents.y : -halfExtents.y),
                    center.z + (i & 4 ? halfExtents.z : -halfExtents.z), 1);
                projection.transformVec4(corner, corner);
                // A pane crossing the eye plane has unbounded projection.
                if (corner.w <= 0) {
                    lens.rect.set(0, 0, 1, 1);
                    return true;
                }
                const u = 0.5 - 0.5 * corner.x / corner.w;
                const v = 0.5 + 0.5 * corner.y / corner.w;
                left = Math.min(left, u);
                right = Math.max(right, u);
                bottom = Math.min(bottom, v);
                top = Math.max(top, v);
            }
        }
        if (left >= right || bottom >= top) return false;
        // Leave a filter border and snap to whole pixels to keep moving
        // reflections steady when doors open or a coach enters the shot.
        const w = reflection.width, h = reflection.height;
        left = Math.max(0, Math.floor(left * w) - 2);
        right = Math.min(w, Math.ceil(right * w) + 2);
        bottom = Math.max(0, Math.floor(bottom * h) - 2);
        top = Math.min(h, Math.ceil(top * h) + 2);
        lens.rect.set(left / w, bottom / h, (right - left) / w, (top - bottom) / h);
        return true;
    }

    function animate(t, p) {
        const eye = camera.getPosition();
        const forward = camera.forward;
        normalSign = Math.sign(eye.x - p.cx);
        const x = p.cx + 1.489 * normalSign;
        distance = Math.abs(eye.x - p.cx) - 1.489;
        const reflect =
            ((t >= opening.station && t < opening.end) || pullingCoaches(t) || t >= nextMorning) &&
            !distantExpress && !inValley(t) && windowDetail !== 'sky' && distance > 0.02 &&
            Math.abs(eye.z - p.cz) < 94 && normalSign * forward.x < 0.8;
        const probes = reflect && (testProbes || windowDetail === 'scenery');
        mirror.enabled = reflect && !probes && visibleGlass(x);
        for (const glass of panes) {
            glass.setParameter('paneX', mirror.enabled || probes ? x : -100);
            glass.setParameter('useProbes', probes);
        }
        if (!mirror.enabled) return;
        const eyeX = 2 * x - eye.x;
        mirror.setPosition(eyeX, eye.y, eye.z);
        mirror.lookAt(eyeX - forward.x, eye.y + forward.y, eye.z + forward.z);
        lens.fov = camera.camera.fov;
        lens.aspectRatio = app.graphicsDevice.width / app.graphicsDevice.height;
    }
    register(['TeakCoachGlass']);
    return { animate, addStory: () => register(['CoachGlass', 'CoachDoorGlass', 'CoachSaloonDoorGlass']) };
}
