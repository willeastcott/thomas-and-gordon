import { shots, threeLods } from './direction.js';
import { bounds } from './shot-bounds.js';
import { shadowLod, shotShadows } from './shadow-culling.js';

// Use the same set of eligible shots for both runs. The remaining shots
// always use cascades, so their cost can mask changes to the experiment.
export function monitorPlayback(app, stage, canvas, audio, pose) {
    const eligible = [...bounds].filter(([, fit]) => fit[4] <= app.graphicsDevice.maxTextureSize).map(([t]) => t);
    const label = document.createElement('span');
    label.id = 'frame-rate';
    label.setAttribute('aria-hidden', 'true');
    const report = document.createElement('dialog');
    report.id = 'playback-stats';
    report.setAttribute('aria-label', 'Playback results');
    stage.append(label, report);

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
        label.textContent = `${(frames * 1000 / elapsed).toFixed(1)} fps · ${dimensions}`;
        startTime = now;
        frames = 0;
    });

    function row(name, values) {
        const ms = values.reduce((a, b) => a + b, 0);
        const fps = ms ? (1000 * values.length / ms).toFixed(1) : '—';
        const p95 = values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
        return `<tr><th scope="row">${name}</th><td>${(ms / 1000).toFixed(1)}</td>
            <td>${fps}</td><td>${p95?.toFixed(1) ?? '—'}</td></tr>`;
    }

    function show() {
        const all = [...intervals.values()].flat();
        if (!all.length) return;
        const sampled = eligible.filter(t => intervals.get(t)?.length);
        const test = sampled.flatMap(t => intervals.get(t));
        const mode = shotShadows && shadowLod ? (threeLods ? '3 LODs' : '4 LODs') :
            (shotShadows ? 'Bounds' : 'Cascades') + (shadowLod ? ' + LOD' : '');
        report.innerHTML = `
            <form method="dialog"><strong>${mode}</strong>
                <span>${size}</span><button>Done</button></form>
            <table>
                <thead><tr><th>Playback</th><th>Sec</th><th>FPS</th><th>P95 ms</th></tr></thead>
                <tbody>
                    ${row('All playback', all)}
                    ${row('Test shots (' + sampled.length + '/' + eligible.length + ')', test)}
                    ${row('0:44 · Knapford', intervals.get(44.41))}
                    ${row('2:59 · Coupling', intervals.get(179))}
                    ${row('4:07 · Express', intervals.get(247.41))}
                </tbody>
            </table>`;
        report.showModal();
        for (const values of intervals.values()) values.length = 0;
        size = undefined;
        reset();
    }
    return { show };
}
