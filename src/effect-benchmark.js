import { metrics } from './results.js';

// Stay inside each camera cut, including the 2.67 s cylinder release.
const clips = [
    ['Knapford', 44.8],
    ['Coupling', 179.1],
    ['Cylinders', 200.89],
    ['Express', 247.45]
];
const modes = ['All on', 'No DOF', 'No MSAA', 'No steam'];

// Each mode occupies every position once and follows every other mode
// once within rounds. Keep the four shots together to avoid rebuilding
// CameraFrame at every cut. Prime the four configurations before scoring.
const order = [
    [0, 1, 3, 2],
    [1, 2, 0, 3],
    [2, 3, 1, 0],
    [3, 0, 2, 1]
];

export function effectPlan() {
    const plan = [];
    function add(round, mode, [name, time]) {
        plan.push({ round, mode, name, time, caption: `${modes[mode]} · ${name}` });
    }
    clips.forEach((clip, mode) => add(-1, mode, clip));
    order.forEach((sequence, round) => {
        for (const mode of sequence) {
            for (const clip of clips) add(round, mode, clip);
        }
    });
    return plan;
}

export function effectSettings(frame) {
    const steam = frame.getEffect('steam');
    const { samples } = frame.rendering;
    const dofEnabled = frame.dof.enabled;
    const steamEnabled = steam.enabled;
    return (mode) => {
        // direct() updates CameraFrame after these settings, before drawing.
        frame.dof.enabled = mode !== 1 && dofEnabled;
        frame.rendering.samples = mode === 2 ? 1 : samples;
        // Leave parcel simulation and uploads running. Isolate the steam
        // render target, transparent draws and final composite.
        steam.enabled = mode !== 3 && steamEnabled;
    };
}

export function effectReport(table, size, plan, samples) {
    function row(name, select, metric = 'fps') {
        return [name, ...modes.map((_, mode) => {
            const values = samples.filter((_, i) => {
                const step = plan[i];
                return step.mode === mode && step.round >= 0 && select(step);
            });
            return metrics(values.flat())[metric];
        })];
    }
    table('Effects', size, ['FPS', ...modes], [
        row('Overall', () => true),
        ...clips.map(([name]) => row(name, step => step.name === name)),
        row('First half', step => step.round < 2),
        row('Last half', step => step.round >= 2),
        row('P95 ms', () => true, 'p95')
    ]);
}
