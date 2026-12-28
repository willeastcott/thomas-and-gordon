export function metrics(values) {
    const ms = values.reduce((a, b) => a + b, 0);
    const fps = ms ? (1000 * values.length / ms).toFixed(1) : '—';
    const p95 = values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
    return { seconds: (ms / 1000).toFixed(1), fps, p95: p95?.toFixed(1) ?? '—' };
}

export function results(stage, canvas) {
    const { renderer } = canvas.dataset;
    const label = document.createElement('span');
    label.id = 'frame-rate';
    label.setAttribute('aria-hidden', 'true');
    const report = document.createElement('dialog');
    report.id = 'playback-stats';
    report.setAttribute('aria-label', 'Playback results');
    stage.append(label, report);

    function table(mode, size, headings, rows, settings) {
        report.innerHTML = `
            <form method="dialog"><strong>${mode}</strong>
                <span>${size}</span><button>Done</button></form>
            <div class="settings">${renderer}${settings ? ` · ${settings}` : ''}</div>
            <table>
                <thead><tr>${headings.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
                <tbody>${rows.map(([name, ...values]) => `<tr><th scope="row">${name}</th>${
                    values.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>`;
        report.showModal();
    }
    function display(mode, size, heading, rows, settings) {
        table(mode, size, [heading, 'Sec', 'FPS', 'P95 ms'], rows.map(([name, values]) => {
            const { seconds, fps, p95 } = metrics(values);
            return [name, seconds, fps, p95];
        }), settings);
    }
    return { label, display, table };
}
