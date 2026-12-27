import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

// Build a web deployment and a single offline page from the same source.
await build({
    base: './',
    build: { chunkSizeWarningLimit: 2600, modulePreload: false, rolldownOptions: { output: { codeSplitting: false } } }
});
let html = readFileSync('dist/index.html', 'utf8');
html = html.replace(/<link id="intro-model"[^>]+>/, '');
const readAsset = (url) => readFileSync('dist/' + url, 'utf8');
// The web server negotiates compression. Only the standalone page needs its own gzip layer.
const embeddedModel = (name) => gzipSync(readFileSync('dist/media/' + name + '.glb'), { level: 9 }).toString('base64');
const intro = embeddedModel('intro');
const model = embeddedModel('railway');
const scenery = readFileSync('dist/media/scenery-probes.webp').toString('base64');
const playcanvas = readFileSync('node_modules/playcanvas/LICENSE', 'utf8');
const meshopt = readFileSync('node_modules/meshoptimizer/LICENSE.md', 'utf8');
writeFileSync('dist/PLAYCANVAS-LICENSE.txt', playcanvas);
writeFileSync('dist/MESHOPTIMIZER-LICENSE.txt', meshopt);
const license = playcanvas + '\n' + meshopt + '\nBasis Universal transcoder\n' + readAsset('basis/LICENSE.txt');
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
const embedded = [
    ['media/cover.webp', 'image/webp'],
    ['media/cover-portrait.webp', 'image/webp'],
    ['media/story.m4a', 'audio/mp4'],
    ['media/story.vtt', 'text/vtt'],
    ['basis/basis.wasm.js', 'text/javascript'],
    ['basis/basis.wasm.wasm', 'application/wasm']
];
for (const [file, type] of embedded) {
    const url = './' + file;
    if (!html.includes(url)) throw new Error('Missing asset reference ' + url);
    html = html.replace(url, () => 'data:' + type + ';base64,' + readFileSync('dist/' + file).toString('base64'));
}
html = html.replace(
    '</body>',
    () =>
        '<script>\n' +
        'window.sceneryURL="data:image/webp;base64,' + scenery + '";\n' +
        'window.introURL="data:application/gzip;base64,' + intro + '";\n' +
        'window.railwayURL="data:application/gzip;base64,' + model + '";\n</script></body>'
);
if (/(?:src|href)="(?:\.\/|\/)assets\//.test(html)) throw new Error('Unexpected external assets');
if (process.argv.includes('--reply')) {
    mkdirSync('previews', { recursive: true });
    writeFileSync('previews/Expressions.html', html.replace('<body>', '<body data-reply-preview>'));
}
const title = 'Thomas and Gordon.html';
writeFileSync(title, html);
console.log(title, (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB');
