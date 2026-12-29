import { WarmupError } from './warmup.js';

const stage = document.querySelector('#stage');
const meter = document.querySelector('#progress');
const label = document.querySelector('#loading label');
const retry = document.querySelector('#retry');
const audio = document.querySelector('audio');

function progress(value, message) {
    meter.value = Math.round(value);
    if (message) label.textContent = message;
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
        progress(4);
        const { init } = await import('./main.js');
        const loadStory = await init(progress, failed);
        if (audio.error) throw audio.error;
        stage.classList.remove('loading');
        document.querySelector('#start').disabled = false;
        audio.onerror = () => failed('The recording stopped loading. Check your connection and try again.');
        loadStory?.();
    } catch (error) {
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
