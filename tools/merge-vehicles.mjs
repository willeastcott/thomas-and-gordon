import sharp from 'sharp';

// One opaque draw per distant vehicle. Two copies of TeakAxle use the
// same atlas tile but follow different pivots. Faces keep their morphs,
// windows keep their transparency and doors stay in the boarding batches.
function groups(parts) {
    const names = [...parts.keys()];
    if (parts.has('Thomas')) return {
        Thomas: names.filter(n => /^(Thomas|TWhistle|TLid|TBuffer|Teye.|Tw.|TyreTw.|Tr.|TCrew|TDriver|TFireman)$/.test(n)),
        Annie: ['TeakCoach', 'Annie', 'TeakAxle', 'TeakAxle'],
        Clarabel: ['TeakCoach', 'Clarabel', 'TeakAxle', 'TeakAxle']
    };
    return {
        Gordon: names.filter(n => /^(Gordon|Gframe|GWhistle|TenderBuffer|Geye.|G(?:carry|w).|TyreG.+|Gear.+|GCrew|GDriver|GFireman)$/.test(n)),
        Coach: ['Coach', 'CoachFrontBuffer', 'CoachRearBuffer'],
        Mineral: ['Mineral', 'MineralLoad']
    };
}

// Preserve the baked visibility in texture space. A block-aligned gutter
// extends each edge before the linear mip chain is built by Basis.
async function atlas(model, name, names, parts) {
    const tiles = new Map();
    const images = [];
    const size = 512;
    let x = 0, y = 0, row = 0;
    const primary = /^(Thomas|Gordon|Coach|Mineral|TeakCoach)$/;
    const widthFor = key => primary.test(key) ? 256 : /^(MineralLoad|Gframe|Annie|Clarabel)$/.test(key) ? 128 : 32;
    for (const key of [...new Set(names)].sort((a, b) => widthFor(b) - widthFor(a))) {
        const part = parts.get(key);
        const input = part.getMaterial().getOcclusionTexture().getImage();
        const width = widthFor(key);
        if (x + width > size) {
            x = 0;
            y += row;
            row = 0;
        }
        const pad = 4;
        const inner = width - 2 * pad;
        const tile = await sharp(input).resize(inner, inner, { fit: 'fill' })
            .extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).png().toBuffer();
        images.push({ input: tile, top: y, left: x });
        tiles.set(key, [(x + pad) / size, (y + pad) / size, inner / size]);
        row = Math.max(row, width);
        x += width;
    }
    const pixels = await sharp({ create: { width: size, height: y + row, channels: 3, background: 'white' } })
        .composite(images).png().toBuffer();
    const texture = model.createTexture(name + ' AO').setImage(pixels).setMimeType('image/png');
    const aspect = size / (y + row);
    return { texture, tiles: Object.fromEntries([...tiles].map(([key, [x, y, scale]]) =>
        [key, [x, y * aspect, scale, scale * aspect]])) };
}

// The player assembles these draws from the already packed index ranges
// once per library. Store the recipe on a material so its AO texture goes
// through the same Basis and streaming paths as the original parts.
export async function vehicleAtlas(model) {
    const parts = new Map(model.getRoot().listNodes().map(node =>
        [node.getName(), node.getMesh().listPrimitives()[0]]));
    const vehicles = groups(parts);
    const names = Object.values(vehicles).flat();
    const name = parts.has('Thomas') ? 'Distant intro' : 'Distant railway';
    const { tiles, texture } = await atlas(model, name, names, parts);
    model.createMaterial(name).setOcclusionTexture(texture).setExtras({ vehicles, tiles });
}
