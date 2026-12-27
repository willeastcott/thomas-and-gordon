import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;

// Keep the existing vertices, UVs, baked lighting, pivots and morph targets.
// Only the index range changes. Leave glazing and the shared door batches
// alone so their outlines still meet the window and door frames.
const vehicle = /^(Thomas|Gordon|Gframe|[TG]face|[TG]w\d|Gcarry\d|Tyre(?:[TG]w|Gcarry)\d|Tr[01]|TBuffer|[TG]Whistle|[TG]eye[LR]|Coach|TeakCoach|TeakAxle|Annie|Clarabel|Mineral|MineralLoad)$/;

const fittings = /^(?:[TG](?:Crew|Driver|Fireman)|Gear.+|Coach(?:Rear|Front)Buffer|TenderBuffer)$/;

export function panelEdges(indices, positions, limit) {
    const lock = new Uint8Array(positions.length / 3);
    for (let i = 0; i < indices.length; i++) {
        const a = indices[i], b = indices[i % 3 === 2 ? i - 2 : i + 1];
        const x = positions[3 * a] - positions[3 * b];
        const y = positions[3 * a + 1] - positions[3 * b + 1];
        const z = positions[3 * a + 2] - positions[3 * b + 2];
        if (x * x + y * y + z * z > limit * limit) lock[a] = lock[b] = 1;
    }
    return lock;
}

export function vehicleIndices(name, part, indices, tier) {
    if (!vehicle.test(name) && !fittings.test(name)) return;
    const far = tier === 'low';
    const positions = part.getAttribute('POSITION').getArray();
    const face = part.listTargets().length > 0;
    const attributes = ['NORMAL', 'TEXCOORD_0', 'COLOR_0', 'TEXCOORD_1']
        .map(key => part.getAttribute(key)).filter(Boolean);
    const weights = attributes.flatMap(attr => {
        let weight = far ? 0.6 : 1;
        if (attr === part.getAttribute('NORMAL')) weight = far ? 0.018 : 0.035;
        if (attr === part.getAttribute('TEXCOORD_0')) weight = far ? 0.09 : 0.5;
        return Array(attr.getElementSize()).fill(weight);
    });
    const stride = weights.length;
    const data = new Float32Array(positions.length / 3 * stride);
    const value = [];
    for (let i = 0, offset = 0; i < positions.length / 3; i++) {
        for (const attr of attributes) {
            attr.getElement(i, value);
            for (let j = 0; j < attr.getElementSize(); j++) data[offset++] = value[j];
        }
    }
    // Keep the normals and UVs at the ends of long panels. A collapsed
    // bevel here can drag a specular highlight across the entire tender.
    const lock = panelEdges(indices, positions, far ? 1.65 : 0.65);
    if (far && (name === 'Thomas' || name === 'Gordon')) {
        // Protect the yellow side numbers. They are only a few pixels
        // tall in a wide view, but a collapsed stroke is easy to spot.
        const color = part.getAttribute('COLOR_0');
        for (let i = 0; i < lock.length; i++) {
            color.getElement(i, value);
            if (value[0] > 0.99 && value[1] > 0.8 && value[2] < 0.25) lock[i] = 1;
        }
    }
    const flags = face ? ['LockBorder', 'RegularizeLight'] : ['Permissive', 'Prune'];
    // Absolute distances in metres. Tighter tolerances keep the outlines
    // of small moving parts and the expressions intact at distance.
    let error = face ? 0.006 : 0.015;
    if (fittings.test(name)) error = 0.01;
    if (far) {
        if (face) error = 0.03;
        else if (name === 'Annie' || name === 'Clarabel') error = 0.014;
        else if (name.startsWith('Gear')) error = 0.027;
        else error = 0.055;
    }
    const [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3,
        data, stride, weights, lock, 0, error, ['ErrorAbsolute', ...flags]);
    if (simplified.length && simplified.length < indices.length * 0.75) return simplified;
}
