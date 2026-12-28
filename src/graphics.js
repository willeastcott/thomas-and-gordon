import { createGraphicsDevice, DEVICETYPE_WEBGL2, DEVICETYPE_WEBGPU } from 'playcanvas';

export const canvas = document.querySelector('#film');
const query = new URLSearchParams(location.search);
// The WebGL shadow cache copies depth during a pass. WebGPU does not
// allow copies while the render pass is open, so pin that A/B test to GL.
const webgl = query.get('renderer') === 'webgl2' || query.has('shadowCache');
export const device = await createGraphicsDevice(canvas, {
    deviceTypes: webgl ? [DEVICETYPE_WEBGL2] : [DEVICETYPE_WEBGPU, DEVICETYPE_WEBGL2],
    antialias: false, alpha: false, powerPreference: 'high-performance'
});
canvas.dataset.renderer = device.isWebGPU ? 'WebGPU' : 'WebGL 2';
