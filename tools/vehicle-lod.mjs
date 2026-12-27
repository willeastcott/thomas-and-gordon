import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;

// Keep the existing vertices, UVs, baked lighting, pivots and morph targets.
// Only the index range changes. Leave glazing and the shared door batches
// alone so their outlines still meet the window and door frames.
const vehicle = /^(Thomas|Gordon|Gframe|[TG]face|[TG]w\d|Gcarry\d|Tyre(?:[TG]w|Gcarry)\d|Tr[01]|TBuffer|[TG]Whistle|[TG]eye[LR]|Coach|TeakCoach|TeakAxle|Annie|Clarabel|Mineral|MineralLoad)$/;

const fittings = /^(?:[TG](?:Crew|Driver|Fireman)|Gear.+|Coach(?:Rear|Front)Buffer|TenderBuffer)$/;

const passengers = /^Person(?:Rose|Teal|Ochre|Violet|Navy|Moss|Tweed|Grey|\w+Arm|StockingLeg|TrouserLeg|Bag|Case)$/;
const scenery = /^(?:Station|SignalBox|House|Bench|PersonStation|PersonReader|PersonGuard)$/;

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

// Neutral-pose distances alone miss the swept eyelids and lips. Protect
// vertices displaced by more than 1 cm in any expression or speech shape.
export function protectExpressions(lock, targets) {
    for (const target of targets) {
        const delta = target.getAttribute('POSITION')?.getArray();
        if (!delta) continue;
        for (let i = 0; i < delta.length; i += 3) {
            if (Math.hypot(delta[i], delta[i + 1], delta[i + 2]) > 0.01) lock[i / 3] = 1;
        }
    }
}

export function vehicleIndices(name, part, indices, tier) {
    const distant = tier === 'distant';
    const passenger = passengers.test(name);
    if (distant ? !passenger && !scenery.test(name) : !vehicle.test(name) && !fittings.test(name)) return;
    const near = tier === 'near';
    // Keep pupils round, including in the three-quarter views at Knapford.
    if (near && /^[TG]eye/.test(name)) return;
    const far = tier === 'low' || distant;
    const positions = part.getAttribute('POSITION').getArray();
    const face = part.listTargets().length > 0;
    // Limb batches substitute costume colours on a single shared shape.
    // The simplifier must produce identical topology for every palette.
    const attributes = ['NORMAL', 'TEXCOORD_0', 'COLOR_0', 'TEXCOORD_1']
        .filter(key => !(key === 'COLOR_0' && passenger && /(?:Arm|Leg)$/.test(name)))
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
    const lock = panelEdges(indices, positions, far ? 1.65 : near ? 0.35 : 0.65);
    if (near && face) protectExpressions(lock, part.listTargets());
    if ((near || far) && (name === 'Thomas' || name === 'Gordon')) {
        // Keep the side numbers legible at distance. Up close, preserve
        // the concentric red lining and the yellow cab window surrounds.
        const color = part.getAttribute('COLOR_0');
        for (let i = 0; i < lock.length; i++) {
            color.getElement(i, value);
            if (near ? value[0] > 0.94 && value[2] < 0.3 :
                value[0] > 0.99 && value[1] > 0.8 && value[2] < 0.25) lock[i] = 1;
        }
    }
    const flags = face ? ['LockBorder', 'RegularizeLight'] : ['Permissive', 'Prune'];
    // Absolute distances in metres. Tighter tolerances keep the outlines
    // of small moving parts and the expressions intact at distance.
    let error = face ? 0.006 : 0.015;
    if (fittings.test(name)) error = 0.01;
    if (distant) {
        error = name.startsWith('Person') ? 0.023 : name === 'Bench' ? 0.048 : 0.09;
    } else if (near) {
        if (face) error = 0.0025;
        else if (name === 'TBuffer' || /^[TG]Whistle/.test(name)) error = 0.0015;
        else if (name.startsWith('Tyre')) error = 0.0025;
        else if (/^(TeakCoach|Coach|Mineral)$/.test(name)) error = 0.0075;
        else if (/^(Thomas|Gordon)$/.test(name)) error = 0.004;
        else error = 0.005;
    } else if (far) {
        if (face) error = 0.03;
        else if (name === 'Annie' || name === 'Clarabel') error = 0.014;
        else if (name.startsWith('Gear')) error = 0.027;
        else error = 0.055;
    }
    const [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3,
        data, stride, weights, lock, 0, error, ['ErrorAbsolute', ...flags]);
    if (simplified.length && simplified.length < indices.length * 0.75) return simplified;
}
