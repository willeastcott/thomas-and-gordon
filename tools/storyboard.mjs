import { chromium } from 'playwright-core';

const cues = [
    [34, 'Thomas at Knapford'],
    [77, 'Gordon on the siding'],
    [93.8, 'A rude awakening'],
    [115.6, 'Thomas sleeps in'],
    [141.1, 'The bump'],
    [192.39, 'Get in quickly!'],
    [195.9, 'The signal drops'],
    [199.71, 'All aboard'],
    [226, 'The express starts'],
    [248, 'Gathering speed'],
    [272.65, 'Under the bridge'],
    [278.25, 'Across the viaduct'],
    [282.58, 'Round the bend'],
    [285.34, 'Poor Thomas!'],
    [306.4, 'Everyone laughed'],
    [321.5, 'A lesson for Thomas'],
    [343.2, 'A long drink'],
    [353.3, 'Time to rest']
];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader'] });
try {
    const player = await browser.newPage({ viewport: { width: 960, height: 540 }, offline: true });
    await player.goto(new URL('../Thomas and Gordon.html', import.meta.url).href);
    await player.waitForSelector('#stage[data-story="ready"]');
    await player.locator('#start').click();
    await player.evaluate(() => {
        const a = document.querySelector('audio');
        a.pause();
        document.querySelector('#controls').style.display = 'none';
    });
    const data = [];
    for (const [seconds, title] of cues) {
        await player.evaluate(async (t) => {
            const a = document.querySelector('audio');
            a.currentTime = t;
            await new Promise((ok) => (a.onseeked = ok));
            await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        }, seconds);
        const stamp = Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
        const image = await player.screenshot({ type: 'jpeg', quality: 94 });
        data.push({ stamp, title, url: 'data:image/jpeg;base64,' + image.toString('base64') });
    }
    const sheet = await browser.newPage({ viewport: { width: 1620, height: 1810 } });
    await sheet.setContent(
        '<style>body{background:#102539;color:#fff4db;margin:44px 54px;font:26px Georgia}header,footer{display:flex;align-items:baseline;justify-content:space-between}header{margin-bottom:30px;font-weight:bold;font-size:53px;letter-spacing:-.04em}em,small,time{color:#ffd47e}small{font:600 19px Arial;letter-spacing:.18em}main{display:grid;grid-template-columns:repeat(3,488px);gap:22px 24px}figure{margin:0}img{display:block;width:488px;height:274.5px}footer{margin-top:11px;font-size:23px;line-height:1.28}time{font:18px Arial;font-variant-numeric:tabular-nums}</style><header><span>Thomas <em>&amp;</em> Gordon</span><small>THE RAILWAY SERIES</small></header><main></main>'
    );
    await sheet.evaluate(async (frames) => {
        for (const { stamp, title, url } of frames) {
            const figure = document.createElement('figure');
            figure.innerHTML = '<img><footer><span>' + title + '</span><time>' + stamp + '</time></footer>';
            document.querySelector('main').appendChild(figure);
            const img = figure.querySelector('img');
            img.src = url;
            await img.decode();
        }
    }, data);
    const height = await sheet.locator('main').evaluate((el) => Math.ceil(el.getBoundingClientRect().bottom + 46));
    await sheet.setViewportSize({ width: 1620, height });
    await sheet.screenshot({ path: 'docs/storyboard.jpg', quality: 94 });
} finally {
    await browser.close();
}
