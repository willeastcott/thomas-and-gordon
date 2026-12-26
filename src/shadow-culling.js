import * as pc from 'playcanvas';

// A directional shadow map covers a square around each slice of the
// picture. Keep off-camera objects if their shadows can enter that slice.
// Use the actual split distances so the test follows the opening shots,
// the lens, parallax and any overlap between the two cascades.
export function shadowCulling(scene, { camera: lens }, { light }) {
    const planes = Array.from({ length: 6 }, () => new pc.Plane());
    const slopes = new Float64Array(6);
    let current, active, padding;
    scene.on('precull', () => { current = null; });

    function prepare(view) {
        if (light.numCascades !== 2) return false;
        const first = light.getRenderData(lens, 0);
        const split = first.shadowCascadeDistances;
        const near = view === first.shadowCamera;
        if (!split || (!near && view !== light.getRenderData(lens, 1).shadowCamera)) return false;

        const start = near ? lens.nearClip : split[0] * (1 - light.cascadeBlend);
        const end = near ? split[0] : split[1];
        const forward = lens.node.forward;
        const eye = forward.dot(lens.node.getPosition());
        // PlayCanvas stores the four side planes first. Replace the depth
        // planes with the receiver interval for this particular cascade.
        for (let i = 0; i < 4; i++) lens.frustum.getPlane(i, planes[i]);
        planes[4].normal.copy(forward);
        planes[4].distance = -eye - start;
        planes[5].normal.copy(forward).mulScalar(-1);
        planes[5].distance = eye + end;
        const ray = view.node.forward;
        for (let i = 0; i < 6; i++) slopes[i] = planes[i].normal.dot(ray);
        // Allow for swaying branches, normal bias and the PCF footprint.
        const texel = 4 * view.orthoHeight / light.shadowResolution;
        padding = 0.6 + 4 * texel;
        return true;
    }

    return (view, bounds) => {
        if (!view.frustum.containsAabb(bounds)) return false;
        if (view.projection !== pc.PROJECTION_ORTHOGRAPHIC) return true;
        if (view !== current) {
            current = view;
            active = prepare(view);
        }
        if (!active) return true;

        // Clip the swept box against each plane. A shadow is only impossible
        // if no distance along the sun ray can satisfy all six planes.
        const { center, halfExtents: h } = bounds;
        let enter = 0, exit = Infinity;
        for (let i = 0; i < 6; i++) {
            const { normal: n, distance } = planes[i];
            const extent = Math.abs(n.x) * h.x + Math.abs(n.y) * h.y + Math.abs(n.z) * h.z;
            const d = n.dot(center) + distance + extent + padding;
            const slope = slopes[i];
            if (slope < 0) exit = Math.min(exit, -d / slope);
            else if (slope > 0) enter = Math.max(enter, -d / slope);
            else if (d < 0) return false;
            if (enter > exit) return false;
        }
        return true;
    };
}
