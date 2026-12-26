import * as pc from 'playcanvas';

// These bodies only appear in the main view and the two sun cascades.
// Depth shares the main view's command. Each pass still makes one draw,
// including on devices where PlayCanvas falls back to drawElements.
export function selectFacing(mi, camera, ranges) {
    if (mi.material.cull !== pc.CULLFACE_BACK) return;
    const { center, half, tolerance, cameraCount, sunStart, sunCount } = ranges;
    const box = new pc.BoundingBox(new pc.Vec3(center), new pc.Vec3(half));
    const light = new pc.Vec3(ranges.light);
    const full = mi.mesh.primitive[0].count;
    const main = mi.setMultiDraw(camera, 1);
    const shadow = mi.setMultiDraw(null, 1);
    const visible = mi.isVisibleFunc;
    const inverse = new pc.Mat4();
    const local = new pc.Vec3();
    mi.isVisibleFunc = (view) => {
        if (!visible(view)) return false;
        inverse.invert(mi.node.getWorldTransform());
        const eye = view === camera.camera;
        const cmd = eye ? main : shadow;
        if (eye) {
            inverse.transformPoint(view.node.getPosition(), local);
            cmd.add(0, box.containsPoint(local) ? cameraCount : full, 1, 0);
        } else {
            inverse.transformVector(view.node.forward, local);
            const aligned = view.projection === pc.PROJECTION_ORTHOGRAPHIC && local.add(light).lengthSq() < tolerance * tolerance;
            cmd.add(0, aligned ? sunCount : full, 1, aligned ? sunStart : 0);
        }
        cmd.update(1);
        return true;
    };
}
