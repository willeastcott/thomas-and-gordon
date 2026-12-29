import { trace, watchCuts } from './benchmark-trace.js';
import { results } from './results.js';
import { fullScenery } from './scene-detail.js';
import { effectPlan, effectReport, effectSettings } from './effect-benchmark.js';

// The original comparisons use fixed physical pixels. Test effects with
// the same framing, resolution cap and filters as ordinary playback.
const query = new URLSearchParams(location.search);
export const benchmark = query.has('benchmark');
const effects = query.get('benchmark') === 'effects';
export const prepass = query.has('prepass');
export const fixedSize = !effects && (benchmark || (query.has('stats') && query.has('fixed')))
    ? query.get(benchmark ? 'benchmark' : 'fixed') === 'landscape' ? [1398, 786] : [786, 442]
    : null;

// Each excerpt fits inside one take. Replay the same camera paths
// without audio seeks, input motion or time spent waiting for downloads.
const clips = [
    ['Knapford', 44.8],
    ['Coupling', 179.1],
    ['Gordon', 187.4],
    ['Express', 247.45],
    ['Viaduct', 276.3]
];
// The effects test already primes each variant before measuring it.
export const benchmarkShots = effects ? [['Knapford', clips[0][1]]] : clips;
const sustained = query.has('soak');
const rounds = sustained ? 8 : 2;
const warmup = effects ? 0.6 : 0.3;
const duration = effects ? 2.6 : 3.1;
export const benchmarkHint = effects ? 'Effects test · 3 min · Keep this orientation'
    : `Five shots · ${rounds} runs · ${clips.length * rounds * duration} seconds`;

export function shotBenchmark(app, stage, canvas, frame, render, finish, failed) {
    const { label, display, table } = results(stage, canvas);
    const plan = effects ? effectPlan() : Array.from({ length: clips.length * rounds }, (_, i) => {
        const [caption, time] = clips[i % clips.length];
        return { caption, time };
    });
    const configure = effects ? effectSettings(frame) : null;
    if (effects) stage.classList.add('effects-test');
    const samples = plan.map(() => []);
    let width, height;
    let index, start, previous, pending, current, caption, windowStart, windowFrames;
    const monitor = trace && app.graphicsDevice.isWebGPU ? watchCuts(app, message => {
        index = undefined;
        pending = false;
        label.textContent = '';
        failed(message);
    }) : null;
    function resetClock() {
        monitor?.stop();
        start = previous = undefined;
        pending = false;
    }
    function begin() {
        width = canvas.width;
        height = canvas.height;
        for (const list of samples) list.length = 0;
        index = 0;
        current = [];
        resetClock();
    }
    document.addEventListener('visibilitychange', () => {
        if (index === undefined) return;
        // Restart the interrupted excerpt so background time never counts.
        resetClock();
        current = [];
    });
    app.on('postrender', () => {
        if (!pending) return;
        pending = false;
        const now = performance.now();
        if (previous !== undefined) current.push(now - previous);
        else {
            windowStart = now;
            windowFrames = 0;
        }
        previous = now;
        // Reset at each cut so a fast shot can't mask a slower one.
        const elapsed = now - windowStart;
        if (elapsed >= 500) {
            const fps = (current.length - windowFrames) * 1000 / elapsed;
            label.textContent = `${fps.toFixed(1)} fps · ${caption} · ${canvas.dataset.renderer}`;
            windowStart = now;
            windowFrames = current.length;
        }
    });
    function show() {
        monitor?.stop();
        index = undefined;
        label.textContent = '';
        configure?.(0);
        finish();
        if (effects) return effectReport(table, `${width}×${height}`, plan, samples);
        const mode = query.has('probes') ? 'Window probes' : prepass ? 'Prepass' : sustained ? 'Shared depth' : fullScenery ? 'Original' : 'Optimised';
        const pair = 2 * clips.length;
        display(mode, `${canvas.width}×${canvas.height}`, sustained ? '8 runs' : 'Two runs', [
            ['Combined', samples.flat()],
            ...(sustained ? [
                ['First 2', samples.slice(0, pair).flat()],
                ['Last 2', samples.slice(-pair).flat()]
            ] : []),
            ...clips.map(([name], i) => [name, samples.filter((_, n) => n % clips.length === i).flat()])
        ]);
    }
    return {
        begin,
        update() {
            if (document.hidden || index === undefined) return;
            // Never pool two resolutions or two camera tracks in one report.
            if (effects && (width !== canvas.width || height !== canvas.height)) begin();
            const now = performance.now();
            if (start !== undefined && now - start >= duration * 1000) {
                if (current.length) {
                    samples[index].push(...current);
                    if (++index === plan.length) return show();
                }
                current = [];
                resetClock();
            }
            const step = plan[index];
            if (start === undefined) {
                configure?.(step.mode);
                start = now;
                caption = `${step.caption} · ${index + 1}/${plan.length}`;
                monitor?.start(caption);
                label.textContent = `— fps · ${caption} · ${canvas.dataset.renderer}`;
            }
            const elapsed = (now - start) / 1000;
            pending = elapsed >= warmup;
            render(step.time + elapsed);
        }
    };
}
