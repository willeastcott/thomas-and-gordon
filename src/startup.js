import { WarmupError } from './warmup.js';

const stage = document.querySelector('#stage');
const meter = document.querySelector('#progress');
const label = document.querySelector('#loading label');
const retry = document.querySelector('#retry');
const audio = document.querySelector('audio');

// A blocked browser thread cannot run a timeout. In a traced benchmark,
// keep only the latest checkpoint so reopening the same link can show it.
const query = new URLSearchParams(location.search);
const traceKey = query.has('trace') && query.has('benchmark') && query.get('renderer') === 'webgpu'
    ? 'thomas-and-gordon.webgpu-warmup.' + (query.get('v') ?? 'dev') : null;

function takeCheckpoint() {
    if (!traceKey) return;
    try {
        const previous = localStorage.getItem(traceKey);
        localStorage.removeItem(traceKey);
        return previous;
    } catch { /* Storage is optional. */ }
}

function progress(value, message, phase = '') {
    meter.value = Math.round(value);
    if (message) label.textContent = message;
    if (phase && message.startsWith('WebGPU')) {
        meter.parentElement.dataset.phase = phase;
        if (traceKey) {
            try {
                localStorage.setItem(traceKey, `${message} · ${phase}`);
            } catch { /* Storage is optional. */ }
        }
    }
}

function failed(message) {
    audio.pause();
    stage.classList.remove('waiting');
    document.querySelector('#buffer').textContent = '';
    stage.classList.add('opening', 'failed');
    stage.classList.remove('loading', 'ending');
    document.querySelector('#problem').textContent = message;
    retry.hidden = false;
    retry.onclick = () => location.reload();
}

// Engine creation happens at module evaluation time, before model loading.
async function start() {
    try {
        const previous = takeCheckpoint();
        if (previous) {
            failed(`Previous test interrupted at ${previous}`);
            return;
        }
        progress(4);
        const { init } = await import('./main.js');
        const loadStory = await init(progress, failed);
        takeCheckpoint();
        if (audio.error) throw audio.error;
        stage.classList.remove('loading');
        document.querySelector('#start').disabled = false;
        audio.onerror = () => failed('The recording stopped loading. Check your connection and try again.');
        loadStory?.();
    } catch (error) {
        takeCheckpoint();
        console.error(error);
        if (error instanceof WarmupError) {
            const renderer = document.querySelector('#film').dataset.renderer;
            const url = new URL(location.href);
            const test = url.searchParams.has('benchmark');
            if (renderer === 'WebGPU') url.searchParams.set('renderer', 'webgl2');
            if (renderer === 'WebGPU' && !test) {
                location.replace(url);
                return;
            }
            // Never silently switch the renderer in the middle of a test.
            failed(`${renderer} · ${error.message}`);
            if (renderer === 'WebGPU') {
                retry.textContent = 'Try WebGL 2';
                retry.onclick = () => location.replace(url);
            }
        } else if (/WebGL|WebGPU|graphics device/i.test(error?.message)) {
            failed('This story needs WebGPU or WebGL 2. Enable graphics acceleration or try another browser.');
        } else if (audio.error) {
            failed('The recording could not load. Check your connection and AAC playback support.');
        } else {
            failed('The railway could not load. Check your connection and try again.');
        }
    }
}

start();
