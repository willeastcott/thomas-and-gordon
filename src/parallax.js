// Input lives on the picture only. Scrubbing, using the controls and starting
// the film must leave the director's composition alone.
export function parallax(canvas, stage) {
    const button = document.querySelector('#parallax');
    const tilt = document.querySelector('#tilt');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const enabled = () => button.ariaPressed === 'true';
    const limit = (v) => Math.min(1, Math.max(-1, v));
    let targetX = 0,
        targetY = 0,
        vx = 0,
        vy = 0,
        hold = 0;
    let drag,
        origin,
        moved = false;
    const view = {
        x: 0,
        y: 0,
        // Critically damped, including after a dropped frame. Stop drawing
        // altogether once a paused shot has settled.
        update(dt) {
            hold = Math.max(0, hold - dt);
            const x = hold ? targetX : 0,
                y = hold ? targetY : 0;
            if (view.x === x && view.y === y && !vx && !vy) return false;
            const w = hold ? 15 : 6.5;
            const k = Math.exp(-w * dt);
            const dx = view.x - x,
                dy = view.y - y;
            const ax = (vx + w * dx) * dt,
                ay = (vy + w * dy) * dt;
            view.x = x + (dx + ax) * k;
            view.y = y + (dy + ay) * k;
            vx = (vx - w * ax) * k;
            vy = (vy - w * ay) * k;
            if (Math.max(Math.abs(view.x - x), Math.abs(view.y - y), Math.abs(vx), Math.abs(vy)) < 0.0005) {
                view.x = x;
                view.y = y;
                vx = vy = 0;
            }
            return true;
        },
        reset() {
            release();
            view.x = view.y = vx = vy = 0;
        },
        get dragged() {
            return moved;
        }
    };
    function release() {
        hold = 0;
        drag = origin = null;
    }
    const watching = () => enabled() && !stage.classList.contains('opening');
    canvas.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary) return;
        moved = false;
        if (!watching()) return;
        drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
        if (e.pointerType !== 'mouse') canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!e.isPrimary || !watching()) return;
        const box = canvas.getBoundingClientRect();
        if (drag) moved ||= Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
        if (e.pointerType === 'mouse') {
            targetX = limit((e.clientX - box.left - box.width / 2) / (box.width * 0.47));
            targetY = limit((box.top + box.height * 0.5 - e.clientY) / (box.height * 0.34));
            hold = drag ? Infinity : 1.15;
        } else if (drag && moved) {
            targetX = limit((e.clientX - drag.x) / (box.width * 0.29));
            targetY = limit((drag.y - e.clientY) / (box.height * 0.29));
            hold = Infinity;
        }
    });
    canvas.addEventListener('pointerup', (e) => {
        if (drag?.id === e.pointerId) release();
    });
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', release);
    window.addEventListener('blur', release);

    // Tilt is opt-in. Measure relative to how the phone was held on entry
    // and recalibrate when rotating the display or finishing a drag.
    function orient({ beta, gamma }) {
        if (!watching() || drag || beta == null || gamma == null || document.hidden) return;
        const rad = Math.PI / 180;
        const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
        const b = beta * rad,
            g = gamma * rad;
        if (!origin || angle !== origin.angle) origin = { b, g, angle };
        const dead = (v) => Math.sign(v) * limit(Math.max(0, Math.abs(v) - 0.035) / 0.32);
        const dx = Math.sin(g - origin.g) * Math.cos(b);
        const dy = Math.sin(b - origin.b);
        targetX = dead(dx * Math.cos(angle) + dy * Math.sin(angle));
        targetY = dead(dy * Math.cos(angle) - dx * Math.sin(angle));
        hold = 1.15;
    }
    function setTilt(on) {
        tilt.ariaPressed = String(on);
        release();
        if (on) window.addEventListener('deviceorientation', orient);
        else window.removeEventListener('deviceorientation', orient);
    }
    function enable(on) {
        button.ariaPressed = String(on);
        tilt.hidden = !on || !navigator.maxTouchPoints || !window.DeviceOrientationEvent;
        if (!on) setTilt(false);
    }
    tilt.onclick = async () => {
        if (tilt.ariaPressed === 'true') return setTilt(false);
        try {
            const permission = await DeviceOrientationEvent.requestPermission?.();
            if (permission && permission !== 'granted') return;
            if (enabled()) setTilt(true);
        } catch {
            setTilt(false);
        }
    };
    enable(!reduced.matches);
    reduced.addEventListener('change', () => enable(!reduced.matches));
    button.onclick = () => enable(!enabled());
    return view;
}
