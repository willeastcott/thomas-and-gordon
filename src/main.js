import { app, canvas, frame, loadIntro, loadStory, range, setBakedAO, setSceneryReflections } from './engine.js';
import { buildRailway } from './railway.js';
import { cast, positions } from './actors.js';
import { direct, opening as intro } from './direction.js';
import { coachReflections } from './windows.js';
import { parallax } from './parallax.js';
import { newBreeze } from './weather.js';
import { animated, setAnimated } from './reply.js';
import { monitorPlayback } from './playback-stats.js';
import { warmUp } from './warmup.js';
import { benchmark, benchmarkHint, benchmarkShots, shotBenchmark } from './benchmark.js';

const $ = (q) => document.querySelector(q);
const audio = $('audio'),
    stage = $('main'),
    slider = $('#seek'),
    play = $('#play'),
    mute = $('#sound'),
    start = $('#start');
const view = parallax(canvas, stage);
const controls = $('#controls');
const preview = !benchmark && (document.body.hasAttribute('data-reply-preview') || new URLSearchParams(location.search).has('reply'));
let playlist, loop = null;
let stats, test;
const buffer = $('#buffer');
const cc = $('#cc');
const track = $('track').track;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const icon = (path) => '<svg viewBox="0 0 24 24"><path fill="currentColor" d="' + path + '"/></svg>';
const time = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
let ready = false,
    timer,
    noticeTimer,
    ending,
    opening = true;
let storyReady = false, waiting = false, resume = false, retryStory;
let loadingMessage = 'Loading the story…';

// Keep the audio clock as the requested position, including on an early
// seek. Remember play intent separately so a user pause always wins.
function waitForStory(t) {
    if (storyReady || t < intro.end) return false;
    if (!waiting) {
        waiting = true;
        resume = !audio.paused && !retryStory;
        audio.pause();
        stage.classList.add('waiting');
        buffer.textContent = loadingMessage;
        icons();
    }
    return true;
}
function releaseWait() {
    if (!waiting) return;
    waiting = false;
    stage.classList.remove('waiting');
    buffer.textContent = '';
    if (resume) {
        resume = false;
        toggle();
    }
}
function notify(message) {
    $('#notice').textContent = message;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => ($('#notice').textContent = ''), 4200);
}
function showCaption() {
    const cue = track.activeCues?.[0];
    $('#caption span').textContent = cue?.text ?? '';
    // Keep a line in one place even if a title fades in partway through it.
    const above = cue && cue.endTime > endTitle;
    $('#caption').classList.toggle('above', !!above);
}
// Audio tracks keep time across pauses, seeks and replays. The canvas needs
// its own caption surface so the transport and credits can make room for it.
track.mode = 'disabled';
track.oncuechange = showCaption;
cc.onclick = () => {
    const enabled = cc.ariaPressed !== 'true';
    cc.ariaPressed = String(enabled);
    track.mode = enabled ? 'hidden' : 'disabled';
    showCaption();
    reveal();
};
$('track').onerror = () => {
    cc.ariaPressed = 'false';
    notify('English captions could not load.');
};
function reveal() {
    stage.classList.remove('hide');
    clearTimeout(timer);
    if (!audio.paused) timer = setTimeout(() => stage.classList.add('hide'), 2400);
}
const preference = 'thomas-and-gordon.faces';
function chooseFace(on, initial = false) {
    setAnimated(on);
    $('#faces').ariaPressed = $('#speaking').ariaPressed = String(on);
    $('#still').ariaPressed = String(!on);
    const label = on ? 'Animated faces' : 'Fixed faces';
    $('#faces span').textContent = label;
    $('#faces').title = on ? 'Switch to fixed faces (V)' : 'Switch to animated faces (V)';
    app.renderNextFrame = true;
    if (!preview && !initial) {
        notify(label);
        try {
            localStorage.setItem(preference, on ? 'animated' : 'fixed');
        } catch { /* The control still works without browser storage. */ }
    }
}
if (!preview) {
    try {
        if (localStorage.getItem(preference) === 'fixed') chooseFace(false, true);
    } catch { /* Private or local-file playback can deny storage. */ }
}
$('#faces').onclick = () => chooseFace(!animated);
$('#still').onclick = () => chooseFace(false);
$('#speaking').onclick = () => chooseFace(true);
function icons() {
    const paused = audio.paused && !resume;
    play.innerHTML = icon(paused ? 'M5 3 21 12 5 21Z' : 'M5 3h5v18H5zm9 0h5v18h-5z');
    play.ariaLabel = paused ? 'Play' : 'Pause';
    mute.innerHTML = icon(
        'M2 9h5l6-5v16l-6-5H2Z ' +
            (audio.muted ? 'M16 8l6 7-1.6 1-6-7zM22 9l-6 7-1.6-1 6-7z' : 'M15 8q5 4 0 8V8m2-4q11 8 0 16l-1-2q8-6 0-12z')
    );
    mute.ariaLabel = audio.muted ? 'Unmute' : 'Mute';
    if (!audio.ended) reveal();
}
function stopEnding() {
    ending?.cancel();
    ending = null;
    stage.classList.remove('ending');
}
async function toggle() {
    if (!ready || stage.classList.contains('failed')) return;
    stopEnding();
    const fromCover = opening;
    opening = false;
    stage.classList.remove('opening');
    if (test) {
        if (fromCover) {
            view.reset();
            test.begin();
            waitForStory(intro.end);
        }
        retryStory?.();
        return;
    }
    if (waiting) {
        resume = !resume;
        if (resume) retryStory?.();
        icons();
        return;
    }
    if (audio.paused) {
        if (audio.ended) audio.currentTime = 0;
        try {
            await audio.play();
        } catch (e) {
            if (e.name === 'AbortError') return;
            if (fromCover) {
                opening = true;
                stage.classList.add('opening');
            }
            notify('Playback was blocked. Press play to try again.');
        }
    } else audio.pause();
}
async function fullscreen() {
    if (!document.fullscreenEnabled) return;
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
    } catch {
        notify('Fullscreen is unavailable in this browser.');
    }
}
$('#full').hidden = !document.fullscreenEnabled;
const seek = (t) => {
    if (!ready || stage.classList.contains('failed')) return;
    stopEnding();
    view.reset();
    opening = false;
    stage.classList.remove('opening');
    t = Math.max(0, Math.min(audio.duration, t));
    if (loop && (t < loop[0] || t >= loop[1])) {
        loop = playlist = null;
        $('#context').value = 'story';
    }
    const blocked = waitForStory(t);
    audio.currentTime = t;
    if (!blocked) releaseWait();
    reveal();
};
start.onclick = play.onclick = toggle;
if (preview) {
    $('#comparison').hidden = false;
    $('#faces').hidden = true;
    start.querySelector('span').textContent = 'Play expressions';
    const context = $('#context');
    const scenes = [
        [80.02,87.75,'Dozing off'], [92.11,104.54,'Wake up!'], [107.34,113.32,'A plan'],
        [123.16,131.97,'The yawn'], [151.62,155.85,'Dawdling'],
        [167.10,178.94,'Hurry up!'], [188.95,192.05,'Get in!'], [235.49,240.28,'Come on!'],
        [240.38,247.05,'Pull harder!'], [258.05,262.13,'Stop!'], [263.87,271.09,'Faster!'],
        [291.52,305.27,'My wheels'], [310.14,313.96,'Oh dear!'], [321.31,332.77,'Thomas…'],
        [345.36,348.63,'Relief']
    ];
    context.add(new Option('All scenes','all'));
    for (const [i,[,,label]] of scenes.entries()) context.add(new Option(label,String(i)));
    context.add(new Option('In context','story'));
    function audition() {
        playlist = context.value === 'all' ? scenes : null;
        loop = playlist ? scenes[0] : scenes[context.value] ?? null;
        seek(loop ? loop[0] : audio.currentTime);
        if (audio.paused && !resume) toggle();
    }
    start.onclick = $('#context').onchange = audition;
    $('#speed').onclick = () => {
        const slow = audio.playbackRate === 1;
        audio.playbackRate = slow ? .5 : 1;
        $('#speed').textContent = slow ? '0.5×' : '1×';
        $('#speed').ariaPressed = String(slow);
    };
}
canvas.onclick = () => {
    if (!view.dragged) toggle();
};
$('#full').onclick = fullscreen;
mute.onclick = () => (audio.muted = !audio.muted);
slider.oninput = () => seek(+slider.value);
audio.onplay = audio.onpause = audio.onvolumechange = icons;
audio.onended = () => {
    stage.classList.add('ending');
    const fade = reduced.matches ? 0 : 850;
    // Keep the last composition still, switch the scene only at black.
    ending = stage.animate({ opacity: [1, 0] }, { delay: 1100, duration: fade, fill: 'forwards', easing: 'ease-in-out' });
    ending.onfinish = () => {
        view.reset();
        newBreeze();
        opening = true;
        stage.classList.remove('hide');
        stage.classList.add('opening');
        start.querySelector('span').textContent = preview ? 'Play expressions' : 'Play again';
        if (preview) $('#context').value = 'all';
        $('#hint').textContent = '';
        stopEnding();
        ending = stage.animate({ opacity: [0, 1] }, { duration: fade, easing: 'ease-out' });
        stats?.show();
    };
};
// Exploring the picture should not keep bringing up the transport.
stage.onpointermove = (event) => {
    if (opening || event.pointerType !== 'mouse' || event.buttons) return;
    const box = canvas.getBoundingClientRect();
    if (event.clientY >= box.bottom - Math.min(72, box.height * 0.18) || $('#parallax').ariaPressed === 'false') reveal();
};
controls.addEventListener('focusin', reveal);
controls.addEventListener('pointerdown', reveal);
document.addEventListener('keydown', (e) => {
    if (benchmark) return;
    if (e.target.closest?.('#playback-stats')) return;
    if (e.ctrlKey || e.altKey || e.metaKey || !ready || stage.classList.contains('failed')) return;
    if (e.target instanceof HTMLSelectElement && e.code !== 'KeyV') return;
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return;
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
        case 'KeyC':
            if (!e.repeat) cc.click();
            break;
        case 'KeyV':
            if (!e.repeat) chooseFace(!animated);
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
const endTitle = 354.31;
// The first windmill frame of the 25 fps title reference is frame 195.
// Each row gives the start and end of the fade in, then the fade out.
const openingCards = [
    [195, 195, 333, 350], // Series
    [361, 378, 478, 493], // Awdry
    [548, 565, 649, 666], // Thomas and Gordon
    [687, 704, 786, 804], // Johnny Morris
    [811, 829, 911, 927]  // Will Eastcott
];
const overlay = $('#opening-credits');
const lettering = overlay.querySelectorAll('g');
for (const line of overlay.querySelectorAll('text')) line.setAttribute('lengthAdjust', 'spacingAndGlyphs');
let currentOpening = -1;
function credits(t) {
    const frame = 195 + t * 25;
    const i = openingCards.findIndex(([start, , , end]) => frame >= start && frame < end);
    if (currentOpening !== i) {
        overlay.classList.toggle('show', i >= 0);
        overlay.dataset.card = i;
        lettering.forEach((card, j) => { card.style.display = i === j ? '' : 'none'; });
        currentOpening = i;
    }
    if (i >= 0) {
        const [start, full, fade, end] = openingCards[i];
        lettering[i].style.opacity = (start === full ? 1 : range(frame, start, full)) * range(frame, end, fade);
    }
    $('#titles').style.opacity = range(t, endTitle, endTitle + 0.54);
}


export async function init(progress, failed) {
    const introWeight = benchmark ? 20 : 58;
    progress(8);
    await Promise.all([
        loadIntro((ratio) => progress(8 + ratio * introWeight, ratio === 1 ? 'Building the opening…' : null)),
        audio.error
            ? Promise.reject(audio.error)
            : audio.readyState
              ? null
              : new Promise((ok, fail) => {
                    audio.onloadedmetadata = ok;
                    audio.onerror = () => fail(audio.error);
                })
    ]);
    progress(benchmark ? 30 : 74, benchmark ? 'Preparing the test…' : 'Preparing the opening…');
    const actors = cast(),
        scenery = buildRailway();
    const reflect = coachReflections();
    let last = -2, displayed = -1;
    slider.max = audio.duration;
    app.autoRender = false;
    function render(t) {
        const p = positions(t);
        const z = direct(t, p, view);
        actors.animate(t, p);
        scenery.animate(t, z);
        reflect.animate(t, p);
        app.renderNextFrame = true;
    }
    async function addStory() {
        await scenery.addStory();
        actors.addStory();
        reflect.addStory();
    }
    // A benchmark never plays the opening. Warm its own shots behind the
    // poster, without compiling the rest of the film or timing startup.
    if (benchmark) {
        stage.dataset.story = 'loading';
        await loadStory(ratio => progress(30 + ratio * 35, 'Loading the test…'));
        progress(67, 'Building the railway…');
        await addStory();
        storyReady = true;
    }
    const samples = benchmark
        ? [...benchmarkShots, ['Cover', -1]]
        : [['Windmill', 1.3], ['Bridge', 16.4], ['Station', 27.8], ['Opening', 0]];
    await warmUp(app, samples, render, (index, name, phase) => {
        progress(75 + index * 25 / samples.length, `${canvas.dataset.renderer} · ${name}`, phase);
    });
    if (benchmark) stage.dataset.story = 'ready';
    progress(100);
    await new Promise(requestAnimationFrame);
    function checkBoundary() {
        if (opening || storyReady || waiting || audio.currentTime < intro.end) return;
        const playing = !audio.paused;
        waitForStory(audio.currentTime);
        if (playing) audio.currentTime = intro.end;
    }
    if (benchmark) {
        stage.classList.add('benchmark');
        start.querySelector('span').textContent = 'Run benchmark';
        test = shotBenchmark(app, stage, canvas, frame, render, () => {
            opening = true;
            stage.classList.add('opening');
            stage.classList.remove('hide');
            start.querySelector('span').textContent = 'Run again';
            last = -1;
            render(last);
        }, failed);
    } else if (new URLSearchParams(location.search).has('stats')) {
        stats = monitorPlayback(app, stage, canvas, audio, frame, () => last);
    }
    audio.ontimeupdate = checkBoundary;
    app.on('update', (dt) => {
        if (test && !opening) {
            if (storyReady) test.update();
            return;
        }
        checkBoundary();
        if (loop && !waiting && !audio.paused && audio.currentTime >= loop[1]) {
            if (playlist) loop = playlist[(playlist.indexOf(loop) + 1) % playlist.length];
            audio.currentTime = loop[0];
        }
        const t = opening ? 0 : audio.currentTime;
        const pose = opening ? (storyReady ? -1 : 0) : waiting ? intro.end - 0.01 : t;
        if (view.update(dt) || pose !== last || app.renderNextFrame) {
            last = pose;
            render(pose);
            credits(opening ? -1 : pose);
        }
        // The picture can be held while the viewer continues to scrub.
        if (t === displayed) return;
        displayed = t;
        if (!slider.matches(':active')) slider.value = t;
        slider.style.setProperty('--p', (100 * t) / audio.duration + '%');
        const label = time(t) + ' / ' + time(audio.duration);
        if ($('output').textContent !== label) {
            $('output').textContent = label;
            slider.setAttribute('aria-valuetext', label);
        }
    });
    if (benchmark) {
        $('#hint').textContent = benchmarkHint;
    } else if (!reduced.matches) {
        $('#hint').textContent = matchMedia('(pointer: coarse)').matches
            ? 'Drag the picture to look around'
            : 'Move the pointer to look around';
    }
    icons();
    ready = true;
    function startStory() {
        prepareStory().catch((error) => {
            console.error(error);
            failed('The railway could not be prepared. Please reload and try again.');
        });
    }
    async function prepareStory() {
        stage.dataset.story = 'loading';
        retryStory = null;
        function status(message) {
            loadingMessage = message;
            if (waiting) buffer.textContent = message;
        }
        status('Loading the story…');
        try {
            await loadStory((ratio) => {
                if (!retryStory) status(ratio === 1 ? 'Preparing the railway…' : 'Loading the story… ' + Math.floor(100 * ratio) + '%');
            });
        } catch (error) {
            console.warn('Story download failed', error);
            stage.dataset.story = 'failed';
            retryStory = startStory;
            resume = false;
            status('The story couldn’t load. Press Play to retry.');
            icons();
            return;
        }
        await addStory();
        // Request the story shaders one shot at a time without presenting
        // those frames. The ordinary precompile loop would stop the intro
        // until every shader had finished. Restore the live pose immediately.
        const device = app.graphicsDevice;
        if (app.precompileScene && (device.isWebGPU || device.extParallelShaderCompile)) {
            // The 317 s view includes the moving blades and non-instanced turnout steel.
            for (const sample of [32, 44.8, 55.2, 77, 130, 173.64, 202, 278, 317, 341.7]) {
                await new Promise(requestAnimationFrame);
                render(sample);
                try {
                    app.precompileScene({ frustumCulling: true });
                } catch (error) {
                    console.warn('Compiling the remaining shaders on first use', error);
                    break;
                } finally {
                    render(last);
                }
            }
        }
        storyReady = true;
        app.renderNextFrame = true;
        app.once('postrender', () => { stage.dataset.story = 'ready'; });
        releaseWait();
    }
    return benchmark ? null : startStory;
}
