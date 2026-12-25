import { app, canvas, loadModels, range, setBakedAO, setSceneryReflections } from './engine.js';
import { buildRailway } from './railway.js';
import { cast, positions } from './actors.js';
import { direct } from './direction.js';
import { coachReflections } from './windows.js';
import { parallax } from './parallax.js';
import { newBreeze } from './weather.js';

const $ = (q) => document.querySelector(q);
const audio = $('audio'),
    stage = $('main'),
    slider = $('#seek'),
    play = $('#play'),
    mute = $('#sound'),
    start = $('#start');
const view = parallax(canvas, stage);
const icon = (path) => '<svg viewBox="0 0 24 24"><path fill="currentColor" d="' + path + '"/></svg>';
const time = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
let ready = false,
    timer,
    opening = true;
function reveal() {
    stage.classList.remove('hide');
    clearTimeout(timer);
    if (!audio.paused) timer = setTimeout(() => stage.classList.add('hide'), 2400);
}
function icons() {
    play.innerHTML = icon(audio.paused ? 'M5 3 21 12 5 21Z' : 'M5 3h5v18H5zm9 0h5v18h-5z');
    play.ariaLabel = audio.paused ? 'Play' : 'Pause';
    mute.innerHTML = icon(
        'M2 9h5l6-5v16l-6-5H2Z ' +
            (audio.muted ? 'M16 8l6 7-1.6 1-6-7zM22 9l-6 7-1.6-1 6-7z' : 'M15 8q5 4 0 8V8m2-4q11 8 0 16l-1-2q8-6 0-12z')
    );
    mute.ariaLabel = audio.muted ? 'Unmute' : 'Mute';
    reveal();
}
async function toggle() {
    if (!ready) return;
    opening = false;
    stage.classList.remove('opening');
    if (audio.paused) {
        if (audio.ended) audio.currentTime = 0;
        try {
            await audio.play();
        } catch (e) {
            if (e.name !== 'AbortError') console.error(e);
        }
    } else audio.pause();
}
function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
}
const seek = (t) => {
    if (!ready) return;
    view.reset();
    opening = false;
    stage.classList.remove('opening');
    audio.currentTime = Math.max(0, Math.min(audio.duration, t));
    reveal();
};
start.onclick = play.onclick = toggle;
canvas.onclick = () => {
    if (!view.dragged) toggle();
};
$('#full').onclick = fullscreen;
mute.onclick = () => (audio.muted = !audio.muted);
slider.oninput = () => seek(+slider.value);
audio.onplay = audio.onpause = audio.onvolumechange = icons;
audio.onended = () => {
    view.reset();
    newBreeze();
    opening = true;
    stage.classList.add('opening');
    start.querySelector('span').textContent = 'Play again';
};
stage.onpointermove = reveal;
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    switch (e.code) {
        case 'Space':
        case 'KeyK':
            toggle();
            break;
        case 'ArrowLeft':
            seek(audio.currentTime - 5);
            break;
        case 'ArrowRight':
            seek(audio.currentTime + 5);
            break;
        case 'KeyM':
            mute.click();
            break;
        case 'KeyP':
            if (!e.repeat) $('#parallax').click();
            break;
        case 'KeyA':
            if (!e.repeat) setBakedAO(false);
            break;
        case 'KeyR':
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (!e.repeat) setSceneryReflections(false);
            break;
        case 'KeyF':
            fullscreen();
            break;
        default:
            return;
    }
    e.preventDefault();
});
document.addEventListener('keyup', (e) => {
    if (e.code === 'KeyA') setBakedAO(true);
    if (e.code === 'KeyR') setSceneryReflections(true);
});
window.addEventListener('blur', () => {
    setBakedAO(true);
    setSceneryReflections(true);
});
function credits(t) {
    const cards = [
        [1.01, 8.52, 'The Railway Series', 'Thomas the Tank Engine'],
        [9, 14.18, 'A story by', 'The Rev. W. Awdry'],
        [18.3, 25.64, '', 'Thomas & Gordon'],
        [25.7, 30.77, 'Told by', 'Johnny Morris'],
        [354.31, 357.26, '', 'The End']
    ];
    const card = cards.find(([a, b]) => t >= a && t < b);
    if (!card) {
        $('#titles').style.opacity = 0;
        return;
    }
    const [a, b, k, title] = card;
    $('#kicker').textContent = k;
    $('#credit').textContent = title;
    $('#titles').style.opacity = range(t, a, a + 0.54) * range(t, b, b - 0.62);
}
async function init() {
    await Promise.all([
        loadModels(),
        audio.error
            ? Promise.reject(audio.error)
            : audio.readyState
              ? null
              : new Promise((ok, fail) => {
                    audio.onloadedmetadata = ok;
                    audio.onerror = () => fail(audio.error);
                })
    ]);
    const actors = cast(),
        scenery = buildRailway();
    const reflect = coachReflections();
    let last = -1;
    slider.max = audio.duration;
    app.autoRender = false;
    app.on('update', (dt) => {
        const t = opening ? 0 : audio.currentTime;
        if (!view.update(dt) && t === last && !app.renderNextFrame) return;
        last = t;
        const p = positions(t);
        const z = direct(t, p, view);
        actors(t, p);
        scenery(t, z);
        reflect(t, p);
        credits(t);
        if (!slider.matches(':active')) slider.value = t;
        slider.style.setProperty('--p', (100 * t) / audio.duration + '%');
        $('output').textContent = time(t) + ' / ' + time(audio.duration);
        app.renderNextFrame = true;
    });
    icons();
    app.start();
    ready = true;
    start.disabled = false;
    start.querySelector('span').textContent = 'Play story';
}
init().catch((err) => {
    start.querySelector('span').textContent = 'Unable to load story';
    console.error(err);
});
