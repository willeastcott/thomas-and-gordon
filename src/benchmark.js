import { results } from './results.js';
import { fullScenery } from './scene-detail.js';

// Use physical pixels for the test so Safari's toolbar, orientation and
// device pixel ratio cannot change the render cost between samples.
const query = new URLSearchParams(location.search);
export const benchmark = query.has('benchmark');
export const fixedSize = benchmark || (query.has('stats') && query.has('fixed'))
    ? query.get(benchmark ? 'benchmark' : 'fixed') === 'landscape' ? [1398, 786] : [786, 442]
    : null;

// Each excerpt fits inside one take. Replay the same camera paths twice
// without audio seeks, input motion or time spent waiting for downloads.
const clips = [
    ['Knapford', 44.8],
    ['Coupling', 179.1],
    ['Gordon', 187.4],
    ['Express', 247.45],
    ['Viaduct', 276.3]
];
const rounds = 2;
const warmup = 0.3;
const duration = 3.1;

export function shotBenchmark(app, stage, canvas, render, finish) {
    const { label, display } = results(stage);
    const samples = clips.map(() => []);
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
        display(fullScenery ? 'Original' : 'Optimised', `${canvas.width}×${canvas.height}`, 'Two runs', [
            ['Combined', samples.flat()],
            ...clips.map(([name], i) => [name, samples[i]])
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
                    samples[index % clips.length].push(...current);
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
