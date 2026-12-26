// The express crosses a separate miniature set, like the opening sequence.
// Keep running distances in metres along the original line. The train, track,
// cameras and exhaust all use the same circular centreline on this set.
export const radius = 158, valleyZ = -1250, centre = 775;

// x is the offset towards the inside of the bend. The other road is
// concentric so the distance between the tracks stays constant.
export function arc(s, x = 0) {
    const yaw = s / radius;
    return { x: radius - (radius - x) * Math.cos(yaw), z: (radius - x) * Math.sin(yaw), yaw };
}

// Roll a whole local batch round the bend once, including its normals.
export function bend(batch, lateral = 0) {
    const { p, n } = batch;
    for (let i = 0; i < p.length; i += 3) {
        const { x, z, yaw } = arc(p[i + 2], p[i] + lateral);
        p[i] = x;
        p[i + 2] = z;
        const nx = n[i], nz = n[i + 2];
        n[i] = nx * Math.cos(yaw) + nz * Math.sin(yaw);
        n[i + 2] = nz * Math.cos(yaw) - nx * Math.sin(yaw);
    }
    return batch;
}
