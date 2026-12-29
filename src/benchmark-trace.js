// Only the explicit WebGPU diagnostic records a checkpoint. Use a different
// key per build and reflection mode so a retry cannot mask the control.
const query = new URLSearchParams(location.search);
export const trace = query.has('trace') && query.has('benchmark') && query.get('renderer') === 'webgpu';
const key = 'thomas-and-gordon.webgpu-warmup.' + (query.get('v') ?? 'dev') + (query.has('probes') ? '.probes' : '');

export function checkpoint(message) {
    if (!trace) return;
    try {
        if (message) localStorage.setItem(key, message);
        else localStorage.removeItem(key);
    } catch { /* Storage is optional. */ }
}

export function takeCheckpoint() {
    if (!trace) return;
    try {
        const previous = localStorage.getItem(key);
        checkpoint(null);
        return previous;
    } catch { /* Storage is optional. */ }
}

// Mark the first frame of each cut, before the sampling window. Never
// wait for the GPU in the render loop or write to storage on every frame.
export function watchCuts(app, fail) {
    const device = app.graphicsDevice;
    let active;
    function stop() {
        if (!active) return;
        window.removeEventListener('error', active.onError);
        window.removeEventListener('unhandledrejection', active.onError);
        device.wgpu.removeEventListener('uncapturederror', active.onError);
        active.end.off();
        active.lost.off();
        clearTimeout(active.timer);
        active = null;
        checkpoint(null);
    }
    function start(caption) {
        stop();
        const cut = {};
        active = cut;
        function mark(phase) {
            cut.message = `WebGPU · ${caption} · ${phase}`;
            checkpoint(cut.message);
        }
        function error(reason) {
            if (active !== cut || document.hidden) return;
            stop();
            fail(`${cut.message} · ${reason}`);
        }
        mark('Drawing first frame');
        cut.onError = event => error(String(event.error?.message ?? event.reason ?? event.message).slice(0, 160));
        window.addEventListener('error', cut.onError);
        window.addEventListener('unhandledrejection', cut.onError);
        device.wgpu.addEventListener('uncapturederror', cut.onError);
        cut.lost = device.once('devicelost', () => error('Graphics device lost.'));
        cut.end = app.once('frameend', () => {
            mark('First frame submitted');
            device.wgpu.queue.onSubmittedWorkDone().then(() => {
                if (active === cut) mark('First frame completed');
            }, () => error('GPU submission failed.'));
        });
        // Even the longest diagnostic excerpt lasts less than four seconds.
        cut.timer = setTimeout(() => error('No next shot after 10 seconds.'), 10000);
    }
    return { start, stop };
}
