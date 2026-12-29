import { trace } from './benchmark-trace.js';

export class WarmupError extends Error {}

// postrender fires before the WebGPU command buffer is submitted. Wait for
// frameend too, and drain each submission before preparing the next set.
export async function warmUp(app, samples, render, report) {
    const device = app.graphicsDevice;
    const gpu = device.wgpu;
    for (const [index, [name, time]] of samples.entries()) {
        let timer, drawn, ended, lost, compiling, rejectFrame, phase;
        const failure = new Promise((_, reject) => { rejectFrame = reject; });
        const onError = event => rejectFrame(event.error ?? event.reason ?? event.message);
        // Background tabs can suspend animation frames for an arbitrary time.
        function arm() {
            clearTimeout(timer);
            if (!document.hidden) timer = setTimeout(() => rejectFrame('No frame after 30 seconds.'), 30000);
        }
        function step(next) {
            if (next === phase) return;
            phase = next;
            report(index, name, phase);
            arm();
        }
        try {
            step('Preparing scene');
            document.addEventListener('visibilitychange', arm);
            window.addEventListener('error', onError);
            window.addEventListener('unhandledrejection', onError);
            gpu?.addEventListener('uncapturederror', onError);
            lost = device.once('devicelost', () => rejectFrame('Graphics device lost.'));
            render(time);
            if (gpu) {
                app.renderNextFrame = false;
                // Request asynchronous pipelines before the first real draw.
                // Give the browser a chance to paint the status before app.start().
                step('Compiling shaders');
                await Promise.race([new Promise(requestAnimationFrame), failure]);
                // PlayCanvas 2.25 reports an aggregate fraction. Only the traced
                // serial queue can map the pending count to one render target.
                const queue = device.renderPipeline;
                const create = queue.createAsync;
                const jobs = [];
                if (trace) {
                    queue.createAsync = function (...args) {
                        const [, , , shader, target] = args;
                        jobs.push(`${target.name} #${shader.id}`);
                        return create.apply(this, args);
                    };
                }
                try {
                    compiling = app.on('precompile:progress', fraction => {
                        const done = jobs.length - queue.pendingCount;
                        const job = jobs[done] ? ` · ${done + 1}/${jobs.length} ${jobs[done]}` : '';
                        step(`Compiling shaders · ${Math.round(fraction * 100)}%${job}`);
                    });
                    const compiled = app.precompile({ frustumCulling: true });
                    if (index === 0) app.start();
                    await Promise.race([compiled, failure]);
                } finally {
                    if (trace) queue.createAsync = create;
                }
                step('Drawing frame');
                app.renderNextFrame = true;
            }
            const frame = new Promise(resolve => {
                drawn = app.once('postrender', () => {
                    if (gpu) step('Submitting frame');
                    ended = app.once('frameend', resolve);
                });
            });
            if (!gpu && index === 0) app.start();
            await Promise.race([frame, failure]);
            if (gpu) {
                step('Waiting for GPU');
                await Promise.race([gpu.queue.onSubmittedWorkDone(), failure]);
            }
        } catch (error) {
            app.renderNextFrame = false;
            const detail = String(error?.message ?? error).slice(0, 200);
            throw new WarmupError(`${name} · ${phase} · ${detail}`, { cause: error });
        } finally {
            clearTimeout(timer);
            compiling?.off();
            drawn?.off();
            ended?.off();
            lost?.off();
            document.removeEventListener('visibilitychange', arm);
            window.removeEventListener('error', onError);
            window.removeEventListener('unhandledrejection', onError);
            gpu?.removeEventListener('uncapturederror', onError);
        }
    }
}
