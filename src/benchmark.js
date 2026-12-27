import { results } from './results.js';
import { fullScenery } from './scene-detail.js';

// Use physical pixels for the test so Safari's toolbar, orientation and
// device pixel ratio cannot change the render cost between samples.
const query = new URLSearchParams(location.search);
export const benchmark = query.has('benchmark');
export const prepass = query.has('prepass');
export const fixedSize = benchmark || (query.has('stats') && query.has('fixed'))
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
const sustained = query.has('soak');
const rounds = sustained ? 8 : 2;
const warmup = 0.3;
const duration = 3.1;
export const benchmarkHint = `Five shots · ${rounds} runs · ${clips.length * rounds * duration} seconds`;

export function shotBenchmark(app, stage, canvas, render, finish) {
    const { label, display } = results(stage);
    const samples = Array.from({ length: clips.length * rounds }, () => []);
    let index, start, previous, pending, current, caption, windowStart, windowFrames;
    function resetClock() {
        start = previous = undefined;
        pending = false;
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
            label.textContent = `${fps.toFixed(1)} fps · ${caption}`;
            windowStart = now;
            windowFrames = current.length;
        }
    });
    function show() {
        index = undefined;
        label.textContent = '';
        finish();
        const mode = prepass ? 'Prepass' : sustained ? 'Shared depth' : fullScenery ? 'Original' : 'Optimised';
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
        begin() {
            for (const list of samples) list.length = 0;
            index = 0;
            current = [];
            resetClock();
        },
        update() {
            if (document.hidden || index === undefined) return;
            const now = performance.now();
            if (start !== undefined && now - start >= duration * 1000) {
                if (current.length) {
                    samples[index].push(...current);
                    if (++index === clips.length * rounds) return show();
                }
                current = [];
                resetClock();
            }
            const [name, time] = clips[index % clips.length];
            if (start === undefined) {
                start = now;
                caption = `${name} · ${index + 1}/${clips.length * rounds}`;
                label.textContent = `— fps · ${caption}`;
            }
            const elapsed = (now - start) / 1000;
            pending = elapsed >= warmup;
            render(time + elapsed);
        }
    };
}
