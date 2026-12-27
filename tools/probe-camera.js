import {
    ASPECT_MANUAL, Color, LAYERID_WORLD, PIXELFORMAT_RGBA8, RenderTarget, Texture, Vec3, math
} from 'playcanvas';
import { app, node, sun } from '../src/engine.js';
import { layout } from '../src/probe-layout.js';

const size = 96;
const rotations = [
    [0, 0],
    [0, 180],
    [0, 90],
    [0, -90],
    [90, 0],
    [-90, 0]
];
const { width, height, border, columns, rows, elevation, spacing, runs } = layout;
const taps = 96;

// Build an angular Gaussian on the sphere, before packing into panoramas.
// In particular, beams crossing cube edges and the zenith stay continuous.
function samples(camera) {
    const faces = rotations.map(([pitch, yaw]) => {
        camera.setEulerAngles(pitch, yaw, 0);
        return [camera.forward.clone(), camera.right.clone(), camera.up.clone()];
    });
    const offsets = new Uint32Array(width * height * taps);
    const ray = new Vec3(),
        axis = new Vec3(),
        side = new Vec3(),
        up = new Vec3();
    let k = 0;
    for (let y = 0; y < height; y++) {
        const lat = (0.5 - (y + 0.5) / height) * Math.PI;
        for (let x = 0; x < width; x++) {
            const lon = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
            axis.set(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat));
            side.set(Math.cos(lon), 0, -Math.sin(lon));
            up.cross(axis, side);
            for (let i = 0; i < taps; i++) {
                const r = 0.037 * Math.sqrt(-2 * Math.log((i + 0.5) / taps));
                const a = i * 2.39996323;
                ray.copy(axis)
                    .addScaled(side, r * Math.cos(a))
                    .addScaled(up, r * Math.sin(a));
                let f = 0;
                for (let j = 1; j < 6; j++) if (ray.dot(faces[j][0]) > ray.dot(faces[f][0])) f = j;
                const [forward, right, vertical] = faces[f];
                const scale = 0.5 / ray.dot(forward);
                const texel = (v) => math.clamp(Math.floor(size * (0.5 + scale * ray.dot(v))), 0, size - 1);
                offsets[k++] = 4 * (f * size * size + texel(vertical) * size + texel(right));
            }
        }
    }
    return offsets;
}

function filter(pixels, offsets, tile) {
    const linear = Float32Array.from({ length: 256 }, (_, j) => (j / 255) ** 2.2);
    const encode = (c, n) => 255 * (c / n) ** (1 / 2.2);
    let k = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            let r = 0,
                g = 0,
                b = 0,
                n = 0;
            for (let j = 0; j < taps; j++) {
                const p = offsets[k++];
                if (!pixels[p + 3]) continue;
                r += linear[pixels[p]];
                g += linear[pixels[p + 1]];
                b += linear[pixels[p + 2]];
                n++;
            }
            const dst = 4 * ((y + border) * tile.width + x + border);
            if (n) tile.data.set([encode(r, n), encode(g, n), encode(b, n), (255 * n) / taps], dst);
            else tile.data.fill(0, dst, dst + 4);
        }
    }
    // Wrap longitude, clamp latitude. Extend both beyond the bilinear footprint.
    const stride = 4 * tile.width,
        pad = 4 * border;
    for (let i = stride * border; i < stride * (height + border); i += stride) {
        tile.data.copyWithin(i, i + 4 * width, i + 4 * width + pad);
        tile.data.copyWithin(i + stride - pad, i + pad, i + pad * 2);
    }
    for (let y = 0; y < border; y++) {
        tile.data.copyWithin(y * stride, border * stride, (border + 1) * stride);
        const end = (height + border) * stride;
        tile.data.copyWithin(end + y * stride, end - stride, end);
    }
}

export async function bake() {
    await new Promise((resolve) => {
        app.once('frameend', resolve);
        app.renderNextFrame = true;
    });
    if (!app.scene.envAtlas) throw Error('Missing sky lighting');
    app.off('update');
    const skip = new Set(['T', 'G', 'Coach', 'Billow', 'Onlooker', 'Boarding passengers',
        'Luggage barrow', 'Gulls', 'Near track']);
    for (const e of app.root.find((e) => skip.has(e.name) || e.name.startsWith('Person') || e.camera)) e.enabled = false;
    const tiles = app.root.children.filter((e) => e.name.startsWith('Lineside '));
    const device = app.graphicsDevice;
    const target = new RenderTarget({
        colorBuffer: new Texture(device, { width: size, height: size, format: PIXELFORMAT_RGBA8, mipmaps: false })
    });
    const camera = node('Scenery capture');
    camera.addComponent('camera', {
        fov: 90,
        nearClip: 0.15,
        farClip: 135,
        clearColor: new Color(0, 0, 0, 0),
        layers: [LAYERID_WORLD],
        aspectRatioMode: ASPECT_MANUAL,
        aspectRatio: 1,
        renderTarget: target
    });
    sun.light.shadowResolution = 512;
    const pixels = new Uint8Array(6 * size * size * 4);
    const offsets = samples(camera);
    const tile = new ImageData(width + 2 * border, height + 2 * border);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.canvas.width = columns * tile.width;
    ctx.canvas.height = rows * tile.height;
    let count = 0;
    const wagons = app.root.findByName('Goods siding wagons');
    for (const run of runs) {
        wagons.enabled = !run.clearSiding;
        for (let z = run.start; z <= run.end; z += spacing) {
            app.root.findByName('Knapford').enabled = z < 270;
            app.root.findByName('Roundhouse').enabled = z < 10;
            app.root.findByName('Wayside station').enabled = z > 1060;
            for (const tile of tiles) tile.enabled = Math.abs(tile.getPosition().z - z) < 160;
            camera.setPosition(run.x, elevation, z);
            for (const [i, [pitch, yaw]] of rotations.entries()) {
                camera.setEulerAngles(pitch, yaw, 0);
                app.render();
                device.setRenderTarget(target);
                device.updateBegin();
                device.readPixels(0, 0, size, size, pixels.subarray(i * size * size * 4));
                device.updateEnd();
                device.setRenderTarget(null);
            }
            if (!pixels[Math.floor(5.5 * size * size) * 4 + 3]) throw Error('Empty ground at ' + z);
            if (z === 400 && pixels[(4 * size * size + ((size + 1) * size) / 2) * 4 + 3]) {
                throw Error('Sky must be transparent');
            }
            filter(pixels, offsets, tile);
            ctx.putImageData(tile, (count % columns) * tile.width, Math.floor(count / columns) * tile.height);
            if (++count % 50 === 0) console.log('Captured', count, 'probes');
        }
    }
    return ctx.canvas.toDataURL('image/webp', 0.96);
}
