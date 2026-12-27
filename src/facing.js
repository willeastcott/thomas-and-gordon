import {
    BoundingBox, CULLFACE_BACK, EVENT_PRERENDER_LAYER, LAYERID_WORLD, Mat4, PROJECTION_ORTHOGRAPHIC,
    Vec3
} from 'playcanvas';
import { shadowLod } from './shadow-culling.js';

// One index range per pass, including on browsers without WEBGL_multi_draw.
// CameraFrame's depth prepass uses the main camera's culled list first.
// Switch its command to the original surface just before the colour draw.
// The sun has its own command, shared across any cascades.
export function bindDepthProxies(scene, camera, mergeVehicle, prepass) {
    const surfaces = [];
    const owners = new WeakMap();
    if (prepass) scene.on(EVENT_PRERENDER_LAYER, (view, layer, transparent) => {
        if (view === camera && layer.id === LAYERID_WORLD && !transparent) {
            for (const surface of surfaces) surface();
        }
    });

    const geometry = {
        fullDepth: false,
        shadowLod,
        vehicles: [],
        vehicle(root, radius, locate) {
            const vehicle = { name: root.name, radius, locate, level: 0, shadowLevel: 0 };
            geometry.vehicles.push(vehicle);
            for (const render of root.findComponents('render')) {
                for (const mi of render.meshInstances) owners.set(mi, vehicle);
            }
            mergeVehicle(root, vehicle);
        },
        register(mi, { facing, depth, near, medium, low }) {
            const length = mi.mesh.primitive[0].count;
            const midEnd = low?.start ?? length;
            const nearEnd = medium?.start ?? midEnd;
            const depthEnd = near?.start ?? nearEnd;
            // Resolve missing ranges once. Small parts keep their next finer
            // surface, with the original vertex and animation buffers.
            const close = { ...facing, start: 0, count: depth?.start ?? depthEnd };
            const proxy = depth && { ...depth, count: depthEnd - depth.start };
            const levels = [close];
            for (const [range, end] of [[near, nearEnd], [medium, midEnd], [low, length]]) {
                levels.push(range ? { ...range, count: end - range.start } : levels.at(-1));
            }
            const main = mi.setMultiDraw(camera, 1);
            const shadow = mi.setMultiDraw(null, 1);
            const visible = mi.isVisibleFunc;
            const test = facing && mi.material.cull === CULLFACE_BACK ? facingTest(mi, facing) : null;
            let restore, tracked;
            function cameraRange(range) {
                main.add(0, tracked ? range.cameraCount : range.count, 1, range.start);
                main.update(1);
            }
            if (prepass && proxy) surfaces.push(() => {
                if (restore) {
                    cameraRange(restore);
                    restore = null;
                }
            });
            mi.isVisibleFunc = (view) => {
                if (!visible(view)) return false;
                const vehicle = owners.get(mi);
                const sun = geometry.shadowLod && view.projection === PROJECTION_ORTHOGRAPHIC;
                const surface = levels[sun ? vehicle?.shadowLevel : vehicle?.level] ?? close;
                if (view === camera.camera) {
                    tracked = test && test.eye(view);
                    // Thomas's existing depth proxy can still be cheaper than
                    // the near colour range. Never increase prepass work.
                    const useProxy = prepass && proxy && vehicle?.level < 2 && !geometry.fullDepth &&
                        (tracked ? proxy.cameraCount < surface.cameraCount : proxy.count < surface.count);
                    restore = useProxy ? surface : null;
                    cameraRange(useProxy ? proxy : surface);
                } else {
                    const range = surface === close && proxy ? proxy : surface;
                    const aligned = test && test.sun(view);
                    shadow.add(0, aligned ? range.sunCount : range.count, 1, range.start + (aligned ? range.sunStart : 0));
                    shadow.update(1);
                }
                return true;
            };
        }
    };
    return geometry;
}

function facingTest(mi, { center, half, light, tolerance }) {
    const box = new BoundingBox(new Vec3(center), new Vec3(half));
    const direction = new Vec3(light);
    const inverse = new Mat4();
    const local = new Vec3();
    return {
        eye(view) {
            inverse.invert(mi.node.getWorldTransform()).transformPoint(view.node.getPosition(), local);
            return box.containsPoint(local);
        },
        sun(view) {
            if (view.projection !== PROJECTION_ORTHOGRAPHIC) return false;
            inverse.invert(mi.node.getWorldTransform()).transformVector(view.node.forward, local);
            return local.add(direction).lengthSq() < tolerance * tolerance;
        }
    };
}
