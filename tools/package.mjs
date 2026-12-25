import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

// Build a web deployment and a single offline page from the same source.
await build({ base: './', build: { chunkSizeWarningLimit: 2600 } });
let html = readFileSync('dist/index.html', 'utf8');
const readAsset = (url) => readFileSync('dist/' + url, 'utf8');
const model = readFileSync('dist/media/railway.glb.gz').toString('base64');
const aac = readFileSync('dist/media/story.m4a').toString('base64');
const scenery = readFileSync('dist/media/scenery-probes.webp').toString('base64');
const license = readFileSync('node_modules/playcanvas/LICENSE', 'utf8');
writeFileSync('dist/PLAYCANVAS-LICENSE.txt', license);
html = html.replace(/<link rel="stylesheet"[^>]+href="([^"]+)">/, (_, css) => '<style>' + readAsset(css) + '</style>');
html = html.replace(
    /<script type="module"[^>]+src="([^"]+)"><\/script>/,
    (_, src) =>
        '<script type="module">\n/* ' +
        license +
        ' */\n' +
        readAsset(src).replace(/<\/script/gi, '<\\/script') +
        '\n</script>'
);
html = html.replace(
    /<audio[^>]+><\/audio>/,
    () => '<audio preload="auto" src="data:audio/mp4;base64,' + aac + '"></audio>'
);
html = html.replace(
    '</body>',
    () =>
        '<script>\n' +
        'window.sceneryURL="data:image/webp;base64,' + scenery + '";\n' +
        'window.railwayURL="data:application/gzip;base64,' + model + '";\n</script></body>'
);
if (/(?:src|href)="(?:\.\/|\/)assets\//.test(html)) throw new Error('Unexpected external assets');
const title = 'Thomas and Gordon.html';
writeFileSync(title, html);
console.log(title, (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB');
