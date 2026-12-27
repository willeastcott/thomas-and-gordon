import { MeshoptSimplifier } from 'meshoptimizer';
import { panelEdges } from './vehicle-lod.mjs';
import { surfaceRanges } from './facing.mjs';

await MeshoptSimplifier.ready;

// Absolute simplification tolerances in metres. Keep thin parts and round
// edges tighter than the body panels.
function tolerance(name) {
    if (name === 'Thomas') return 0.008;
    if (/^Tw\d$/.test(name)) return 0.009;
    if (/^TyreTw\d$/.test(name)) return 0.004;
    if (/^Tr[01]$/.test(name)) return 0.006;
    if (name === 'TWhistle' || name === 'TBuffer') return 0.004;
}

// Don't weld the face. Two vertices coincident in the neutral pose may
// separate in speech. Keep all open boundaries and protect any vertex
// displaced by more than 1 cm by any one of the expression targets.
function faceIndices(indices, positions, targets) {
    const lock = new Uint8Array(positions.length / 3);
    for (const target of targets) {
        const delta = target.getAttribute('POSITION')?.getArray();
        if (!delta) continue;
        for (let i = 0; i < delta.length; i += 3) {
            if (Math.hypot(delta[i], delta[i + 1], delta[i + 2]) > 0.01) lock[i / 3] = 1;
        }
    }
    const [proxy] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3,
        new Float32Array(0), 0, [], lock, 0, 0.002, ['LockBorder', 'ErrorAbsolute']);
    return { proxy, extras: { start: indices.length } };
}

export function depthIndices(name, indices, positions, targets) {
    if (name === 'Tface') return faceIndices(indices, positions, targets);
    const error = tolerance(name);
    if (!error) return;
    // Depth only needs position. Weld across UV islands and hard normals
    // while keeping the original vertex buffer, local space and pivots.
    const remap = MeshoptSimplifier.generatePositionRemap(positions, 3);
    const welded = Uint32Array.from(indices, i => remap[i]);
    // A small bevel collapse at the end of a long edge can send a thin
    // stripe of background blur down a tank side. Anchor those endpoints.
    const lock = panelEdges(welded, positions, 0.5);
    const [proxy] = MeshoptSimplifier.simplifyWithAttributes(welded, positions, 3,
        new Float32Array(0), 0, [], lock, 0, error, ['Sparse', 'ErrorAbsolute']);
    return { proxy, extras: surfaceRanges(name, proxy, positions, indices.length) };
}
