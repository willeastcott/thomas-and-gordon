import { results } from './results.js';
import { prepass } from './benchmark.js';
import { shots, threeLods } from './direction.js';
import { bounds } from './shot-bounds.js';
import { shadowLod, shotShadows } from './shadow-culling.js';

// Use the same set of eligible shots for both runs. The remaining shots
// always use cascades, so their cost can mask changes to the experiment.
export function monitorPlayback(app, stage, canvas, audio, frame, pose) {
    const eligible = [...bounds].filter(([, fit]) => fit[4] <= app.graphicsDevice.maxTextureSize).map(([t]) => t);
    const { label, display } = results(stage);

    const intervals = new Map(shots.map(([start]) => [start, []]));
    let previous, startTime, frames, size;
    function reset() {
        previous = undefined;
        frames = 0;
        label.textContent = '';
    }
    for (const event of ['pause', 'playing', 'seeking', 'waiting']) audio.addEventListener(event, reset);
    document.addEventListener('visibilitychange', reset);
    app.on('postrender', () => {
        if (audio.paused || audio.seeking || document.hidden || pose() < 0) return;
        const now = performance.now();
        if (previous === undefined) {
            startTime = previous = now;
            frames = 0;
            return;
        }
        const t = pose();
        const [start] = shots.findLast(([s]) => s <= t);
        intervals.get(start).push(now - previous);
        previous = now;
        frames++;
        const elapsed = now - startTime;
        const dimensions = `${canvas.width}×${canvas.height}`;
        size = !size || size === dimensions ? dimensions : 'Mixed sizes';
        if (elapsed < 1000) return;
        const { blurRings, blurRingPoints } = frame.dof;
        const taps = 1 + blurRingPoints * blurRings * (blurRings + 1) / 2;
        label.textContent = `${(frames * 1000 / elapsed).toFixed(1)} fps · ${dimensions} · ${taps} taps · ${frame.renderPassCamera.rt.samples}× MSAA`;
        startTime = now;
        frames = 0;
    });

    function show() {
        const all = [...intervals.values()].flat();
        if (!all.length) return;
        const sampled = eligible.filter(t => intervals.get(t)?.length);
        const test = sampled.flatMap(t => intervals.get(t));
        const mode = shotShadows && shadowLod ? (threeLods ? '3 LODs' : prepass ? 'Prepass' : 'Shared depth') :
            (shotShadows ? 'Bounds' : 'Cascades') + (shadowLod ? ' + LOD' : '');
        display(mode, size, 'Playback', [
            ['All playback', all],
            ['Test shots (' + sampled.length + '/' + eligible.length + ')', test],
            ['0:44 · Knapford', intervals.get(44.41)],
            ['2:59 · Coupling', intervals.get(179)],
            ['4:07 · Express', intervals.get(247.41)]
        ]);
        for (const values of intervals.values()) values.length = 0;
        size = undefined;
        reset();
    }
    return { show };
}
