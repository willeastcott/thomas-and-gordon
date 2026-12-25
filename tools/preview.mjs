import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';

// Capture the real time player at fixed sample times, independent of GPU speed.
const focus = process.argv.includes('--focus');
const reflections = process.argv.includes('--reflections');
const portrait = process.argv.includes('--face');
const living = process.argv.includes('--living');
const fps = focus || reflections || portrait ? 60 : 30;
const station = process.argv.includes('--station');
const boarding = process.argv.includes('--boarding');
const trackside = process.argv.includes('--trackside');
const scenes = process.argv.includes('--scenes');
const express = process.argv.includes('--express');
const inspection = trackside || scenes || express || portrait;
// A shot can supply an extra camera move for inspection without editing the story.
const shots = living
    ? [
          [83, 144],
          [119.51, 108],
          [245.79, 132],
          [271.4, 76]
      ]
    : reflections
      ? [
            [40.3, 216],
            [146, 228],
            [200.87, 156],
            [266.35, 300]
        ]
      : express
        ? [
              [117.48, 60],
              [196.69, 56],
              [224.12, 161],
              [246.52, 86, [4.42, 0.74, -3.85, 1.01, 0.68, -0.1, 25], [5.66, 1.21, 2.53, 0, 1.04, 1.14, 23], 'G'],
              [271.4, 76, [2.95, 0.15, 689, 2.65, -0.05, 684, 20], [3.15, 0.77, 689, 1.08, 1.66, 681, 29]],
              [352.1, 92]
          ]
        : scenes
          ? [
                [31.25, 55, [-6.3, 1.79, 11.86, 0, 2.38, 0.47, 28.6], [-5.65, 1.91, 12.41, 0, 2.38, 0.52, 27.7], 'T'],
                [33.21, 74, [-1.28, 1.69, 8.48, 0, 1.17, 3.43, 24], [2.36, 2.46, 6.49, 0, 1.26, 3.18, 26], 'T'],
                [35.95, 57, [-8.23, 1.12, -4.23, 0, 1.54, -1.47, 26], [-5.86, 1.13, -2.44, 0, 1.38, -2.49, 26], 'T'],
                [37.98, 192],
                [45, 59, [2.15, 4.65, 0.69, 0, 4.12, -0.859, 19], [1.37, 4.33, 1.11, 0, 4.12, -0.859, 18], 'T'],
                [68.84, 76, [1.18, 1.58, 11.46, 0, 1.34, 6.55, 27], [4.52, 1.93, 8.64, 0, 1.78, 6.05, 29], 'G'],
                [75.25, 73, [9.5, 2.36, 5.4, 0, 2.45, 4.52, 33], [11.87, 2.34, 3.18, 0, 2.39, 3.18, 26.8], 'G'],
                [
                    80.02,
                    82,
                    [10.28, 3.246, -1.23, 0, 3.246, -1.23, 23.2],
                    [6.85, 3.51, 1.9, 0.45, 3.12, -2.61, 34],
                    'G'
                ],
                [85.52, 74, [4.41, 5.62, 2.4, 0.51, 4.24, -4.18, 17], [0.79, 5.54, 1.66, 0, 4.44, -4.18, 19], 'G'],
                [107.12, 88, [8.62, 2.84, -7.11, 0, 2.45, -8.71, 34], [8.47, 4.71, -11.74, 0, 2.49, -8.97, 32], 'G'],
                [139.25, 81],
                [151.71, 84, [3.31, 0.45, 1.9, 1.05, 0.48, 0.12, 22], [5.02, 0.92, 1.33, 0, 0.81, 0.1, 27], 'T'],
                [183.52, 98],
                [190.23, 140],
                [224.12, 113, [2.77, 0.43, -1.7, 0.98, 0.25, -0.2, 23], [5.57, 0.86, 1.22, 0, 0.91, -0.1, 25], 'G'],
                [230, 72, [3.32, 5.05, 7.36, 0, 5.04, 4.85, 24], [2.77, 5.48, 7.6, 0, 5.07, 4.85, 25], 'G'],
                [304.95, 116]
            ]
          : trackside
            ? [
                  [70, 84, [2.73, 0.74, 80.8, 1.18, -0.21, 78.43, 35], [2.12, 0.54, 81.97, 0.45, -0.17, 78.26, 32]],
                  [46, 84, [2.41, 2.18, 65, 7.63, 1.1, 54.46, 30], [1.86, 1.29, 62.78, 7.67, 0.79, 54.84, 34]],
                  [31.29, 74, [1.22, 2.52, 66.84, 6.6, 1.84, 55.23, 31], [2.05, 2.11, 66.12, 6.31, 2.02, 55.96, 34]],
                  [76.06, 110, [0.85, 2.84, 59.15, -5.6, 1.48, 64.68, 30], [2.93, 1.31, 66.97, -5.6, 1.48, 65.29, 32]],
                  [156.03, 90],
                  [274.02, 87]
              ]
            : boarding
              ? [[190.23, 140]]
              : station
                ? [
                      [77.12, 78],
                      [198.56, 69],
                      [200.86, 80],
                      [208.5, 62],
                      [210.64, 130],
                      [339.65, 54],
                      [341.47, 149]
                  ]
                : portrait
                  ? [
                        [14.41, 114],
                        [72.1, 180, [-1.6, 2.69, 11.63, 0, 3.2, 5.7, 32], [-0.31, 3.01, 11.43, 0, 3.21, 5.71, 31], 'G'],
                        [82.34, 90],
                        [98.02, 90],
                        [
                            113.71,
                            144,
                            [1.71, 3.59, 9.91, 0, 2.84, 2.72, 24.7],
                            [1.26, 3.25, 8.86, 0, 2.91, 2.72, 23.6],
                            'T'
                        ],
                        [123.19, 102],
                        [
                            266.35,
                            240,
                            [-2.32, 1.35, 13.58, 0, 2.94, 5.74, 31.7],
                            [-2.81, 1.56, 12.22, 0, 3.03, 5.74, 31.1],
                            'G'
                        ]
                    ]
                  : focus
                    ? [
                          [40.3, 228],
                          [80.15, 270],
                          [198.6, 132]
                      ]
                    : [
                          [16.1, 63],
                          [224.12, 161],
                          [321.64, 76]
                      ];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
let server;
try {
    const viewport = fps === 60 ? { width: 1920, height: 1080 } : { width: 1440, height: 810 };
    const page = await browser.newPage({ viewport, offline: !inspection });
    page.on('pageerror', console.error);
    if (inspection) {
        const { createServer } = await import('vite');
        server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
        await server.listen();
        await page.goto(server.resolvedUrls.local[0]);
        await page.evaluate(
            async ({ views, fps }) => {
                const { shots } = await import('/src/direction.js');
                for (const [t, n, a, b, anchor = 'world'] of views) {
                    if (!a) continue;
                    const i = shots.findLastIndex(([time]) => time <= t);
                    shots.splice(i, 1, [t, anchor, a, b], [t + n / fps, anchor, b]);
                }
            },
            { views: shots, fps }
        );
    } else await page.goto(new URL('../Thomas and Gordon.html', import.meta.url).href);
    await page.evaluate(() => {
        const audio = document.querySelector('audio');
        audio.muted = true;
    });
    await page.locator('#start').click();
    await page.evaluate(() => {
        document.querySelector('audio').pause();
        document.querySelector('#controls').style.display = 'none';
    });
    mkdirSync('previews', { recursive: true });
    const output = spawn(
        'ffmpeg',
        [
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-f',
            'image2pipe',
            '-c:v',
            'mjpeg',
            '-framerate',
            String(fps),
            '-i',
            'pipe:0',
            '-an',
            '-c:v',
            'libx264',
            '-preset',
            'medium',
            '-crf',
            '15',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            living
                ? 'Parallax.mp4'
                : reflections
                  ? 'Reflections.mp4'
                  : express
                    ? 'Express.mp4'
                    : scenes
                      ? 'Scenes.mp4'
                      : trackside
                        ? 'Trackside.mp4'
                        : boarding
                          ? 'Boarding.mp4'
                          : station
                            ? 'Station.mp4'
                            : portrait
                              ? 'Faces.mp4'
                              : focus
                                ? 'Focus.mp4'
                                : 'Gordon.mp4'
        ],
        { cwd: 'previews', stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true }
    );
    const result = once(output, 'close');
    try {
        for (const [t, frames] of shots) {
            for (let i = 0; i < frames; i++) {
                await page.evaluate(
                    async ({ seconds, orbit }) => {
                        const audio = document.querySelector('audio');
                        if (audio.currentTime !== seconds) {
                            const seeked = new Promise((resolve) =>
                                audio.addEventListener('seeked', resolve, { once: true })
                            );
                            audio.currentTime = seconds;
                            await seeked;
                        }
                        // Keep the first view paused and move a pointer around
                        // the film, using exactly the same controls as the player.
                        if (orbit != null) {
                            const angle = 2 * Math.PI * orbit;
                            const x = Math.sin(angle) * Math.sin(Math.PI * orbit) * 1.24;
                            const y = Math.sin(angle * 2) * Math.sin(Math.PI * orbit);
                            document.querySelector('#film').dispatchEvent(
                                new PointerEvent('pointermove', {
                                    isPrimary: true,
                                    pointerType: 'mouse',
                                    clientX: innerWidth * (0.5 + 0.47 * x),
                                    clientY: innerHeight * (0.5 - 0.31 * y)
                                })
                            );
                        }
                        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    },
                    living && t === 83 ? { seconds: t, orbit: Math.min(1, i / 130) } : { seconds: t + i / fps }
                );
                const frame = await page.screenshot({ type: 'jpeg', quality: 98 });
                if (!output.stdin.write(frame)) await once(output.stdin, 'drain');
            }
            console.log('Captured', frames, 'frames at', t);
        }
    } finally {
        output.stdin.end();
    }
    const [exit] = await result;
    if (exit !== 0) throw new Error('FFmpeg exited with code ' + exit);
} finally {
    await browser.close();
    await server?.close();
}
