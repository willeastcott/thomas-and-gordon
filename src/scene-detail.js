// One choice per shared shape. All its instances and views (including
// mirrors and the sun) keep one draw and use the same silhouette.
export const fullScenery = new URLSearchParams(location.search).has('fullScenery');
const shapes = new Map();
const sections = [];
const limits = { Station: 20, House: 13, SignalBox: 45, Bench: 9, PersonStation: 8, PersonReader: 8, PersonGuard: 8 };
let ready = false;
export const expressRun = 247.41;

// Hold one reflection source for the whole take, including parallax.
// The coach sides here are either obscured or soft enough to use the
// existing lineside panoramas. Close and unreviewed views keep the mirror.
const distantGlass = new Set([
    44.41, 58.04, 175.23, 186.83, 194.9, 198.56, 200.86, 218.38,
    229.5, 233.02, 262.25, 268.87, 318.4, 322.64
]);
// At 203.53 the windows are hidden at centre but visible at full parallax.
const hiddenWide = new Set([159.22, 172.67, 183.48, 208.1]);
// Wider portrait tablets can reveal windows beyond the phone framing.
const hiddenPhone = new Set([139.21, 142, 159.22, 172.67, 183.48, 208.1, 215.51, 257.3, 298.59]);
export let windowDetail = 'planar';

// Number of coach interiors visible, counting from Thomas towards Gordon.
// Check the glass, reflections and shadows throughout each take. New shots
// default to all three, as do boarding and the broadside viaduct view.
const hidden = new Set([
    194.9, 196.69, 198.56, 200.86, 203.53, 208.1, 215.51, 218.38, 224.11,
    229.5, 233.02, expressRun, 254.42, 257.3, 262.25, 267.12, 268.87, 271.38,
    283.5, 286.98, 298.59, 305.72, 318.4, 322.64, 328.21, 332.24, 338.52
]);
const rearOnly = new Set([
    210.62, 220.78, 239.53, 250.83, 280.3, 289.91, 291.52, 303.12, 307.48, 314.16, 315.22
]);
export let visibleInteriors = 3;

export function registerDetail(mesh, name, start) {
    const primitive = mesh.primitive[0];
    shapes.set(mesh, { primitive, start, count: primitive.count - start, limit: limits[name], boxes: [] });
    primitive.count = start;
}

// Capture the original bounds before static instancing removes the nodes.
export function collectProps(root) {
    for (const component of root.findComponents('render')) {
        if (!Object.hasOwn(limits, component.entity.name)) continue;
        const [part] = component.meshInstances;
        const shape = shapes.get(part.mesh);
        if (shape && !part.instancingData) shape.boxes.push(part.aabb.clone());
    }
    ready = true;
}

export function trackDetail(z, close, middle) {
    sections.push({ z, close, middle });
}

// Test the whole shot envelope, including parallax. A single foreground
// instance keeps the batch detailed for the entire take.
export function selectDetail(start, path, aspect) {
    // Both rail variants must be enabled while the story builds its
    // instance lists in the background during the opening.
    if (!ready) return;
    visibleInteriors = 3;
    windowDetail = 'planar';
    if (!fullScenery) {
        if (distantGlass.has(start) || (aspect <= 0.6 && start === 210.62)) windowDetail = 'scenery';
        else if ((aspect >= 1 && hiddenWide.has(start)) || (aspect <= 0.6 && hiddenPhone.has(start))) windowDetail = 'sky';
        if (hidden.has(start)) visibleInteriors = 0;
        else if (rearOnly.has(start)) visibleInteriors = 1;
        else if (start === 273.95) visibleInteriors = 2;
    }
    for (const { z, close, middle } of sections) {
        // Include the whole 32 m section, parallax and the staggered siding.
        const detailed = fullScenery || !path || (z >= path.back - 33 && z <= path.front + 33);
        close.enabled = detailed;
        middle.enabled = !detailed;
    }
    // Keep platform conversations, boarding and the reaction shot at full
    // detail. The travelling passengers retain all their articulated parts.
    const background = start === 44.41 || (start >= 179 && start < 191.87);
    const travelling = start >= 200.86 && start < 298.59;
    for (const { primitive, count, start: offset, limit, boxes } of shapes.values()) {
        let reduced = !fullScenery && !!path;
        if (!limit) reduced &&= travelling || background;
        else if (reduced) {
            reduced = boxes.length > 0 && boxes.every(({ center: c, halfExtents: h }) => {
                const dx = Math.max(0, path.left - c.x - h.x, c.x - h.x - path.right);
                const dz = Math.max(0, path.back - c.z - h.z, c.z - h.z - path.front);
                return (Math.hypot(dx, dz) - 2) * path.span >= limit;
            });
        }
        primitive.base = reduced ? offset : 0;
        primitive.count = reduced ? count : offset;
    }
}
