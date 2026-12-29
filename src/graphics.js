import { createGraphicsDevice, DEVICETYPE_WEBGL2, DEVICETYPE_WEBGPU, platform } from 'playcanvas';
import { trace } from './benchmark-trace.js';
import { useUniformWrites } from './webgpu-uniforms.js';

export const canvas = document.querySelector('#film');
const query = new URLSearchParams(location.search);
// The WebGL shadow cache copies depth during a pass. WebGPU does not
// allow copies while the render pass is open, so pin that A/B test to GL.
const webgl = query.get('renderer') === 'webgl2' || query.has('shadowCache');
export const device = await createGraphicsDevice(canvas, {
    deviceTypes: webgl ? [DEVICETYPE_WEBGL2] : [DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2],
    antialias: false, alpha: false, powerPreference: 'high-performance'
});
if (device.isWebGPU) {
    // iPad Safari can identify itself as desktop Safari.
    const ios = platform.ios || (platform.browserName === 'safari' && platform.touch);
    function configureUploads() {
        // Device restoration creates fresh pipeline and uniform pools.
        if (ios || trace) device.renderPipeline.maxAsyncCreations = 1;
        if (ios) useUniformWrites(device);
    }
    configureUploads();
    device.on('devicerestored', configureUploads);
}
canvas.dataset.renderer = device.isWebGPU ? 'WebGPU' : 'WebGL 2';
