import { enamelReflectionsWGSL } from './reflections-wgsl.js';
import { enamelReflections } from './reflections.js';

// The engine assemblies share a draw between painted surfaces and attached
// hardware. UV0 still carries baked AO. UV1 holds Blender roughness and
// metalness, constant over each original part and independent of its colour.
export function engineFinish(device, material) {
    material.shaderChunksVersion = '2.25';
    const chunks = material.getShaderChunks();
    enamelReflections(device, chunks);
    enamelReflectionsWGSL(device, material.shaderChunks.wgsl);
    chunks.set('litUserDeclarationVS', `
        #ifdef FORWARD_PASS
            attribute vec2 vertex_texCoord1;
            varying vec2 vFinish;
        #endif
    `);
    chunks.set('litUserMainEndVS', `
        #ifdef FORWARD_PASS
            vFinish = vertex_texCoord1;
        #endif
    `);
    material.shaderChunks.wgsl.set('litUserDeclarationVS', `
        #ifdef FORWARD_PASS
            attribute vertex_texCoord1: vec2f;
            varying vFinish: vec2f;
        #endif
    `);
    material.shaderChunks.wgsl.set('litUserMainEndVS', `
        #ifdef FORWARD_PASS
            output.vFinish = vertex_texCoord1;
        #endif
    `);
    chunks.set('metalnessPS', `
        varying vec2 vFinish;
        void getMetalness() {
            dMetalness = vFinish.y;
        }
    `);
    chunks.set('glossPS', 'void getGlossiness() { dGlossiness = 1.0 - vFinish.x; }');
    chunks.set('clearCoatPS', `
        uniform float material_clearCoat;
        void getClearCoat() {
            // Less lacquer on the smokebox. Leave the metals and coal bare.
            float lacquer = clamp(1.0 - 5.5 * (vFinish.x - 0.245), 0.0, 1.0);
            ccSpecularity = material_clearCoat * lacquer * (1.0 - step(0.01, vFinish.y));
        }
    `);
    material.shaderChunks.wgsl.set('metalnessPS', `
        varying vFinish: vec2f;
        fn getMetalness() {
            dMetalness = vFinish.y;
        }
    `);
    material.shaderChunks.wgsl.set('glossPS', 'fn getGlossiness() { dGlossiness = 1.0 - vFinish.x; }');
    material.shaderChunks.wgsl.set('clearCoatPS', `
        uniform material_clearCoat: f32;
        fn getClearCoat() {
            // Less lacquer on the smokebox. Leave the metals and coal bare.
            let lacquer = clamp(1.0 - 5.5 * (vFinish.x - 0.245), 0.0, 1.0);
            ccSpecularity = uniform.material_clearCoat * lacquer * (1.0 - step(0.01, vFinish.y));
        }
    `);
    material.update();
    return material;
}
