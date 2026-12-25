import * as pc from 'playcanvas';
import atlas from './wheel-shade.json';

// Each row is a circle of visibility samples around a fixed axle. The tyre
// still has its ordinary UV bake for its own details and the rotating spokes.
export function wheelShade(device) {
    const visibility = new pc.Texture(device, {
        name: 'Chassis and rail visibility',
        width: atlas.width,
        height: atlas.height,
        format: pc.PIXELFORMAT_RGBA8,
        addressU: pc.ADDRESS_REPEAT,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
        mipmaps: false,
        minFilter: pc.FILTER_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        levels: [Uint8Array.from(atob(atlas.rgba), (c) => c.charCodeAt(0))]
    });
    const standardAO = pc.ShaderChunks.get(device).get('aoPS');
    return (material, name, centreX) => {
        const [left, right] = atlas.rows[name];
        const rows = new Float32Array([
            (left + 0.5) / atlas.height,
            (right + 0.5) / atlas.height,
            centreX,
            0.5 / atlas.width
        ]);
        const chunks = material.getShaderChunks();
        chunks.set(
            'litUserDeclarationVS',
            `
            #ifdef FORWARD_PASS
                uniform highp sampler2D wheelVisibility;
                uniform vec4 wheelRows;
                varying float vWheelShade;
            #endif
        `
        );
        chunks.set(
            'litUserMainEndVS',
            `
            #ifdef FORWARD_PASS
                // Project onto the axle and its horizontal perpendicular.
                // The visibility map stays under the footplate on curves.
                vec3 axle = normalize(dModelMatrix[0].xyz);
                vec3 p = mat3(dModelMatrix) * vertex_position.xyz;
                float side = sign(dot(p, axle) + wheelRows.z);
                float row = side < 0.0 ? wheelRows.x : wheelRows.y;
                float angle = atan(p.x * axle.z - p.z * axle.x, p.y) * 0.15915494309;
                vec3 light = textureLod(wheelVisibility, vec2(angle + wheelRows.w, row), 0.0).rgb;
                float nx = dot(normalize(vNormalW), axle) * side;
                float face = nx > 0.0 ? light.r : light.b;
                float ambient = mix(light.g, face, 0.74 * abs(nx));
                // Keep the open faces bright, and let a little bounced
                // light reach even the most enclosed parts of the rim.
                vWheelShade = mix(0.08, 1.0, smoothstep(0.13, 0.99, ambient));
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
        material.setParameter('wheelRows', rows);
        material.setParameter('wheelVisibility', visibility);
    };
}
