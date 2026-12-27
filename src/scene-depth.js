import {
    ADDRESS_CLAMP_TO_EDGE, CameraFrame, FILTER_LINEAR, FILTER_NEAREST, FramePassCameraFrame,
    PIXELFORMAT_DEPTH, RenderTarget, ShaderUtils, Texture
} from 'playcanvas';

// The only consumers are post-scene effects. Keep the hardware depth from
// the colour pass and let screenDepthPS linearise it where it is sampled.
class SceneDepthPass extends FramePassCameraFrame {
    createRenderTarget(name, depth, stencil, samples, textures) {
        if (!depth || stencil || textures?.length || this.options.prepassDepthRequired) {
            return super.createRenderTarget(name, depth, stencil, samples, textures);
        }
        const base = {
            width: 4, height: 4, mipmaps: false,
            addressU: ADDRESS_CLAMP_TO_EDGE, addressV: ADDRESS_CLAMP_TO_EDGE
        };
        const colorBuffer = new Texture(this.device, {
            ...base, name, format: this.hdrFormat, minFilter: FILTER_LINEAR, magFilter: FILTER_LINEAR
        });
        const depthBuffer = new Texture(this.device, {
            ...base, name: 'SceneDepth', format: PIXELFORMAT_DEPTH,
            minFilter: FILTER_NEAREST, magFilter: FILTER_NEAREST
        });
        return new RenderTarget({ colorBuffer, depthBuffer, samples, autoResolve: false });
    }

    setupScenePrepass(options) {
        if (!this.rt.depthBuffer) super.setupScenePrepass(options);
    }

    createEffectDepth() {
        if (!this.rt.depthBuffer) return super.createEffectDepth();
        const defines = new Map();
        const key = ShaderUtils.addScreenDepthChunkDefines(this.cameraComponent.shaderParams, defines);
        return { texture: this.rt.depthBuffer, defines, key };
    }

    setupScenePass(options) {
        const result = super.setupScenePass(options);
        if (this.rt.depthBuffer) {
            // Resolve both attachments together before steam and DOF run.
            const pass = this.scenePassTransparent ?? this.scenePass;
            const gl = this.device.gl;
            const attachments = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT];
            pass.onAfter = () => {
                const rt = this.rt;
                if (rt.samples > 1) {
                    rt.resolve(true, true);
                    // WebGL leaves the multisample source bound after resolve.
                    // Only the single-sample textures are read from here on.
                    gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, attachments);
                }
                this.cameraComponent.camera.publishSceneDepthMap(
                    rt.depthBuffer, this.device.renderVersion, false, false, false, rt.flipY
                );
            };
        }
        return result;
    }
}

export class SceneDepthFrame extends CameraFrame {
    createRenderPass() {
        return new SceneDepthPass(this.app, this, this.cameraComponent, this.options);
    }
}
