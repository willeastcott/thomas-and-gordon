import {
    ADDRESS_CLAMP_TO_EDGE, ADDRESS_REPEAT, FILTER_LINEAR, PIXELFORMAT_RGBA8, ShaderChunks, Texture
} from 'playcanvas';
import atlas from './wheel-shade.json';

function lookup(device, name, { width, height, rgba }, addressU) {
    return new Texture(device, {
        name, width, height, addressU,
        format: PIXELFORMAT_RGBA8,
        addressV: ADDRESS_CLAMP_TO_EDGE,
        mipmaps: false,
        minFilter: FILTER_LINEAR,
        magFilter: FILTER_LINEAR,
        levels: [Uint8Array.from(atob(rgba), (c) => c.charCodeAt(0))]
    });
}

export function wheelRows(name, centreX) {
    const [left, right] = atlas.rows[name];
    return new Float32Array([
        (left + 0.5) / atlas.height,
        (right + 0.5) / atlas.height,
        centreX,
        0.5 / atlas.width
    ]);
}

// In a vehicle batch zero marks non-tyres. The other codes select both
// the correct row and the outer normal direction without per-axle uniforms.
export function tyreCode(rows, x) {
    const left = x + rows[2] < 0;
    return 1 + Math.floor(rows[left ? 0 : 1] * atlas.height) + (left ? atlas.height : 0);
}

// Each row is a circle of visibility samples around a fixed axle. The tyre
// still has its ordinary UV bake for its own details and the rotating spokes.
export function wheelShade(device) {
    const visibility = lookup(device, 'Chassis and rail visibility', atlas, ADDRESS_REPEAT);
    const standardAO = ShaderChunks.get(device).get('aoPS');
    return (material, batch = false) => {
        const chunks = material.getShaderChunks();
        chunks.set(
            'litUserDeclarationVS',
            (batch ? chunks.get('litUserDeclarationVS') : '') + `
            #ifdef FORWARD_PASS
                uniform highp sampler2D wheelVisibility;
                #ifndef BATCH
                    uniform vec4 wheelRows;
                #endif
                varying float vWheelShade;
            #endif
        `
        );
        chunks.set(
            'litUserMainEndVS',
            (batch ? chunks.get('litUserMainEndVS') : '') + `
            #ifdef FORWARD_PASS
                #ifdef BATCH
                    vWheelShade = 1.0;
                    if (vehicleSlot.y > 0.0) {
                        float code = floor(vehicleSlot.y * 255.0 + 0.5) - 1.0;
                        float side = code >= ${atlas.height}.0 ? -1.0 : 1.0;
                        float row = (mod(code, ${atlas.height}.0) + 0.5) / ${atlas.height}.0;
                        float offset = ${0.5 / atlas.width};
                #endif
                // Project onto the axle and its horizontal perpendicular.
                // The visibility map stays under the footplate on curves.
                vec3 axle = normalize(dModelMatrix[0].xyz);
                vec3 p = mat3(dModelMatrix) * vertex_position.xyz;
                #ifndef BATCH
                    float side = sign(dot(p, axle) + wheelRows.z);
                    float row = side < 0.0 ? wheelRows.x : wheelRows.y;
                    float offset = wheelRows.w;
                #endif
                float angle = atan(p.x * axle.z - p.z * axle.x, p.y) * 0.15915494309;
                vec3 light = textureLod(wheelVisibility, vec2(angle + offset, row), 0.0).rgb;
                float nx = dot(normalize(vNormalW), axle) * side;
                float face = nx > 0.0 ? light.r : light.b;
                float ambient = mix(light.g, face, 0.74 * abs(nx));
                // Keep the open faces bright, and let a little bounced
                // light reach even the most enclosed parts of the rim.
                vWheelShade = mix(0.08, 1.0, smoothstep(0.13, 0.99, ambient));
                #ifdef BATCH
                    }
                #endif
            #endif
        `
        );
        chunks.set(
            'aoPS',
            `
            #define getAO getTyreAO
            ${standardAO}
            #undef getAO
            varying float vWheelShade;
            void getAO() {
                getTyreAO();
                dAo *= mix(1.0, vWheelShade, material_aoIntensity);
            }
        `
        );
        material.setParameter('wheelVisibility', visibility);
    };
}

// The long flat rods span several pockets of shade between their end
// vertices. Sample per fragment in the chassis frame, independent of the
// rotation of the individual links or Gordon's heading on the viaduct.
export function gearShade(device) {
    const { origin, extent, inner, pitch } = atlas.gear;
    const visibility = lookup(device, 'Valve gear visibility', atlas.gear, ADDRESS_CLAMP_TO_EDGE);
    const ao = `
        #define getAO getLinkAO
        ${ShaderChunks.get(device).get('aoPS')}
        #undef getAO
        uniform sampler2D gearVisibility;
        uniform vec4 gearFrame;
        uniform vec4 gearBars[6];
        // A bar only screens metal behind it. The penumbra widens and
        // fades with separation, leaving the bar's own edges unshaded.
        float barShadow(vec2 point, vec4 bar, float separation, float radius) {
            vec2 axis = bar.zw - bar.xy;
            vec2 p = point - bar.xy;
            p -= axis * clamp(dot(p, axis) / dot(axis, axis), 0.0, 1.0);
            float width = radius + 0.68 * max(0.0, separation);
            float depth = smoothstep(0.05, 0.10, separation) * (1.0 - smoothstep(0.10, 0.37, separation));
            return depth * (1.0 - smoothstep(0.0, width * width, dot(p, p)));
        }
        void getAO() {
            getLinkAO();
            vec2 delta = vPositionW.xz - gearFrame.xy;
            float side = dot(delta, gearFrame.zw);
            float lateral = abs(side);
            float aft = delta.x * gearFrame.w - delta.y * gearFrame.z;
            vec2 point = vec2(aft, vPositionW.y);
            vec2 uv = (point - vec2(${origin})) / vec2(${extent});
            // One filtered lookup, with RGBA running from the inside
            // coupling rods out to the radius bar.
            vec4 field = texture2D(gearVisibility, uv);
            float slice = clamp((lateral - ${inner}) / ${pitch}, 0.0, 3.0);
            vec4 weights = max(vec4(0.0), 1.0 - abs(slice - vec4(0.0, 1.0, 2.0, 3.0)));
            float light = dot(field, weights);
            // PlayCanvas attenuates both reflection colour and strength.
            // Keep the visibility linear and let the bevels catch a glint.
            float face = abs(dot(normalize(vNormalW).xz, gearFrame.zw));
            float shade = mix(0.20, 1.0, light);
            // Centre planes and half widths from tools/motion.py.
            int i = side > 0.0 ? 0 : 3;
            float mainRod = barShadow(point, gearBars[i], 1.419 - lateral, 0.066);
            float eccentric = barShadow(point, gearBars[i+1], 1.597 - lateral, 0.043);
            float radiusBar = barShadow(point, gearBars[i+2], 1.675 - lateral, 0.035);
            shade *= 1.0 - 0.34 * max(mainRod, max(eccentric, radiusBar));
            shade = mix(sqrt(shade), shade, smoothstep(0.36, 0.98, face));
            dAo *= mix(1.0, shade, material_aoIntensity);
        }
    `;
    return (material) => {
        material.getShaderChunks().set('aoPS', ao);
        material.setParameter('gearVisibility', visibility);
    };
}
