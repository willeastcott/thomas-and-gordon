import { DynamicSkyEffect, FRAMERESOURCE_PREPASSDEPTH, ShaderChunks } from 'playcanvas';

// Drive cloud drift from the recording so replay, pause and seeking agree.
export class RailwaySky extends DynamicSkyEffect {
    seconds = 0;
    previous = 0;

    constructor(device) {
        super(device);
        if (!device.textureFloatRenderable) return;
        const chunks = ShaderChunks.get(device);
        // Only skip the expensive view-dependent march, never sky lighting.
        // Look beyond the upsampling filter on all four sides. Keep the
        // original shading at depth discontinuities and on distant scenery.
        const cloud = chunks.get('dynamicSkyCloudBufferPS');
        const main = 'void main(void) {';
        if (!cloud?.includes(main)) return;
        this.requires.push(FRAMERESOURCE_PREPASSDEPTH);
        chunks.set('dynamicSkyCloudBufferPS', `
            uniform highp sampler2D opaqueDepth;
            bool coveredByScenery(vec2 uv) {
                vec2 pixel = 1.0 / vec2(textureSize(opaqueDepth, 0));
                float closest = 1e4, farthest = 0.0;
                for (int j = 0; j < 4; j++) {
                    for (int i = 0; i < 4; i++) {
                        vec2 offset = (vec2(i, j) - 1.5) * 3.5;
                        float z = textureLod(opaqueDepth, uv + offset * pixel, 0.0).r;
                        closest = min(closest, z);
                        farthest = max(farthest, z);
                    }
                }
                return farthest < min(closest * 1.05, 48.0);
            }
            ${cloud.replace(main, `
            void main(void) {
                if (coveredByScenery(uv0)) {
                    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
                    return;
                }
            `)}
        `);
    }

    createPasses(resources, passes) {
        super.createPasses(resources, passes);
        if (resources.prepassDepth) this.device.scope.resolve('opaqueDepth').setValue(resources.prepassDepth.texture);
    }

    frameUpdate(frameInfo) {
        const elapsed = this.seconds - this.previous;
        this.previous = this.seconds;
        this.windSpeed = elapsed < 0 ? -10 : 10;
        super.frameUpdate({
            dt: Math.abs(elapsed),
            renderWidth: frameInfo.renderWidth,
            renderHeight: frameInfo.renderHeight
        });
    }
}
