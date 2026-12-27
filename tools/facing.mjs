// Each rigid body has an envelope of common camera positions in model
// space. The player checks the actual eye and sun against the same bounds
// (stored in glTF extras) and uses the full mesh outside them.
const tracking = {
    Thomas: { center: [4.85, 2.95, 41.775], half: [3.15, 1.15, 38.225] },
    Coach: { center: [4.2, 2.6, 33], half: [2, 1.4, 18] }
};

// Additional surfaces use the original camera bounds and sun direction.
export function surfaceRanges(name, indices, positions, start) {
    const ranges = facingRanges(name, indices, positions);
    if (!ranges) return { start };
    const { cameraCount, sunStart, sunCount } = ranges;
    return { start, cameraCount, sunStart, sunCount };
}

export function facingRanges(name, indices, p) {
    const box = tracking[name];
    if (!box) return;
    const { center, half } = box;
    // Unit vector toward the morning sun, with room for suspension roll.
    const light = [-0.416, 0.669, 0.616];
    const tolerance = 0.035;
    const group = new Uint8Array(indices.length / 3);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < indices.length; i += 3) {
        const a = 3 * indices[i], b = 3 * indices[i + 1], d = 3 * indices[i + 2];
        const x = p[a], y = p[a + 1], z = p[a + 2];
        const ux = p[b] - x, uy = p[b + 1] - y, uz = p[b + 2] - z;
        const vx = p[d] - x, vy = p[d + 1] - y, vz = p[d + 2] - z;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        // Support of the eye box along the geometric normal. Only exclude
        // a triangle if all eight corners lie behind its plane.
        const facing = nx * (center[0] - x) + ny * (center[1] - y) + nz * (center[2] - z);
        const cameraSide = facing + half[0] * Math.abs(nx) + half[1] * Math.abs(ny) + half[2] * Math.abs(nz) >= 0;
        const sunlight = nx * light[0] + ny * light[1] + nz * light[2];
        const sunSide = sunlight + tolerance * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) >= 0;
        // Camera only, both, sun only, neither. Each pass gets one contiguous
        // range. Other angles retain the complete original triangle set.
        const bin = cameraSide ? (sunSide ? 1 : 0) : (sunSide ? 2 : 3);
        group[i / 3] = bin;
        counts[bin] += 3;
    }
    const [eye, both, shadow] = counts;
    const cursors = [0, eye, eye + both, eye + both + shadow];
    const sorted = new indices.constructor(indices.length);
    for (let i = 0; i < indices.length; i += 3) {
        const bin = group[i / 3], offset = cursors[bin];
        sorted[offset] = indices[i];
        sorted[offset + 1] = indices[i + 1];
        sorted[offset + 2] = indices[i + 2];
        cursors[bin] += 3;
    }
    indices.set(sorted);
    return { center, half, light, tolerance, cameraCount: eye + both, sunStart: eye, sunCount: both + shadow };
}
