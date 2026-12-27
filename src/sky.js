import { DynamicSkyEffect, FRAMERESOURCE_PREPASSDEPTH, ShaderChunks } from 'playcanvas';

// Drive cloud drift from the recording so replay, pause and seeking agree.
export class RailwaySky extends DynamicSkyEffect {
    seconds = 0;
    previous = 0;

    constructor(device, prepass) {
        super(device);
        this.prepass = prepass;
        if (!prepass) device.on('devicerestored', () => { this.cloudView = new CloudView(device.scope); });
        if (!prepass || !device.textureFloatRenderable) return;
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
        this.cloudPass = !this.prepass && passes.preScene.find(pass => pass.renderTarget?.name === 'DynamicSkyClouds');
        if (this.cloudPass) {
            this.cloudView = new CloudView(this.device.scope);
            this.cloudPass.onAfter = () => this.cloudView.save(this);
        }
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
        if (this.cloudPass) this.cloudPass.enabled = !this.cloudView.reuse(this);
    }
}

// The sky shader already projects each view ray into the cloud buffer.
// Keep that projection paired with the last completed march. The camera,
// wind clock and lighting still update every frame.
class CloudView {
    matrix = new Float32Array(9);
    proj = new Float32Array(2);

    constructor(scope) {
        this.view = scope.resolve('dynSkyBufferMatrix');
        this.scale = scope.resolve('dynSkyBufferProj');
        this.world = scope.resolve('dynSkyInvView');
    }

    save(sky) {
        const target = sky.cloudPass.renderTarget;
        this.width = target.width;
        this.height = target.height;
        this.shot = sky.shot;
        this.time = sky.seconds;
        this.matrix.set(this.view.value);
        this.proj.set(this.scale.value);
    }

    reuse(sky) {
        const age = sky.seconds - this.time;
        const target = sky.cloudPass.renderTarget;
        if (this.shot !== sky.shot || this.width !== target.width || this.height !== target.height ||
            age < 0 || age >= 1 / 15) return false;
        // Refresh before wind can move the closest clouds half a buffer pixel.
        if (age * Math.abs(sky.windSpeed) * this.proj[1] * this.height > sky.cloudHeight) return false;

        // The sky is at infinity. Project the four new corners back into
        // the cached view, allowing half a texel at the clamp-to-edge border.
        const m = this.matrix, w = this.world.value, p = this.scale.value;
        for (let i = 0; i < 4; i++) {
            const u = (i & 1 ? 1 : -1) / p[0], v = (i & 2 ? 1 : -1) / p[1];
            const x = w[0] * u + w[4] * v - w[8];
            const y = w[1] * u + w[5] * v - w[9];
            const z = w[2] * u + w[6] * v - w[10];
            const depth = -(m[2] * x + m[5] * y + m[8] * z);
            if (depth <= 0 ||
                Math.abs(m[0] * x + m[3] * y + m[6] * z) * this.proj[0] > depth * (1 + 1 / this.width) ||
                Math.abs(m[1] * x + m[4] * y + m[7] * z) * this.proj[1] > depth * (1 + 1 / this.height)) return false;
        }
        this.view.value.set(m);
        this.scale.value.set(this.proj);
        return true;
    }
}
