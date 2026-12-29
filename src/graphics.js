import { createGraphicsDevice, DEVICETYPE_WEBGL2, DEVICETYPE_WEBGPU, platform } from 'playcanvas';
import { trace } from './benchmark-trace.js';

export const canvas = document.querySelector('#film');
const query = new URLSearchParams(location.search);
// The WebGL shadow cache copies depth during a pass. WebGPU does not
// allow copies while the render pass is open, so pin that A/B test to GL.
const webgl = query.get('renderer') === 'webgl2' || query.has('shadowCache');
export const device = await createGraphicsDevice(canvas, {
    deviceTypes: webgl ? [DEVICETYPE_WEBGL2] : [DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2],
    antialias: false, alpha: false, powerPreference: 'high-performance'
});
// Bound simultaneous compiler work on iOS. Use the same serial queue
// for diagnostics so a stalled pipeline can be identified by its position.
if (device.isWebGPU && (platform.ios || trace)) device.renderPipeline.maxAsyncCreations = 1;
canvas.dataset.renderer = device.isWebGPU ? 'WebGPU' : 'WebGL 2';
