function row(name, values) {
    const ms = values.reduce((a, b) => a + b, 0);
    const fps = ms ? (1000 * values.length / ms).toFixed(1) : '—';
    const p95 = values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1];
    return `<tr><th scope="row">${name}</th><td>${(ms / 1000).toFixed(1)}</td>
        <td>${fps}</td><td>${p95?.toFixed(1) ?? '—'}</td></tr>`;
}

export function results(stage) {
    const label = document.createElement('span');
    label.id = 'frame-rate';
    label.setAttribute('aria-hidden', 'true');
    const report = document.createElement('dialog');
    report.id = 'playback-stats';
    report.setAttribute('aria-label', 'Playback results');
    stage.append(label, report);

    function display(mode, size, heading, rows) {
        report.innerHTML = `
            <form method="dialog"><strong>${mode}</strong>
                <span>${size}</span><button>Done</button></form>
            <table>
                <thead><tr><th>${heading}</th><th>Sec</th><th>FPS</th><th>P95 ms</th></tr></thead>
                <tbody>${rows.map(([name, values]) => row(name, values)).join('')}</tbody>
            </table>`;
        report.showModal();
    }
    return { label, display };
}
