import {
    BoundingBox, CULLFACE_BACK, EVENT_PRERENDER_LAYER, LAYERID_WORLD, Mat4, PROJECTION_ORTHOGRAPHIC,
    Vec3
} from 'playcanvas';
import { shadowLod } from './shadow-culling.js';

// One index range per pass, including on browsers without WEBGL_multi_draw.
// CameraFrame's depth prepass uses the main camera's culled list first.
// Switch its command to the original surface just before the colour draw.
// The sun has its own command, shared across any cascades.
export function bindDepthProxies(scene, camera, mergeVehicle) {
    const surfaces = [];
    const owners = new WeakMap();
    scene.on(EVENT_PRERENDER_LAYER, (view, layer, transparent) => {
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
        register(mi, { facing, depth, medium, low }) {
            const length = mi.mesh.primitive[0].count;
            const midEnd = low?.start ?? length;
            const nearEnd = medium?.start ?? midEnd;
            // Parts without a medium or far range use the next finer one.
            const levels = [null, medium, low ?? medium];
            const main = mi.setMultiDraw(camera, 1);
            const shadow = mi.setMultiDraw(null, 1);
            const visible = mi.isVisibleFunc;
            const test = facing && mi.material.cull === CULLFACE_BACK ? facingTest(mi, facing) : null;
            let tracked = false;

            function colour() {
                main.add(0, tracked ? facing.cameraCount : depth.start, 1, 0);
                main.update(1);
            }
            if (depth) surfaces.push(() => {
                if (!levels[owners.get(mi)?.level]) colour();
            });
            mi.isVisibleFunc = (view) => {
                if (!visible(view)) return false;
                const vehicle = owners.get(mi);
                const sun = geometry.shadowLod && view.projection === PROJECTION_ORTHOGRAPHIC;
                const surface = levels[sun ? vehicle?.shadowLevel : vehicle?.level];
                const ranges = surface ?? depth ?? facing;
                const start = ranges?.start ?? 0;
                const end = surface ? (surface === low ? length : midEnd) : nearEnd;
                const count = end - start;
                if (view === camera.camera) {
                    tracked = test && test.eye(view);
                    if (!surface && depth && geometry.fullDepth) {
                        colour();
                    } else {
                        main.add(0, tracked ? ranges.cameraCount : count, 1, start);
                        main.update(1);
                    }
                } else {
                    const aligned = test && test.sun(view);
                    shadow.add(0, aligned ? ranges.sunCount : count, 1, start + (aligned ? ranges.sunStart : 0));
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
