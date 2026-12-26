import { sleepZ } from './buffers.js';
import { pointsZ, sidingEnd, sidingX } from './siding.js';

// The final two runs see the cleared goods road from both engines.
// Keep a guard band around each panorama for filtering.
export const layout = {
    width: 128,
    height: 64,
    border: 2,
    columns: 20,
    elevation: 3,
    spacing: 4,
    track: 5.6,
    runs: [
        { x: 0, start: Math.floor((sleepZ - 7) / 4) * 4, end: 1472 },
        { x: 5.6, start: -16, end: 144 },
        { x: sidingX, start: pointsZ, end: sidingEnd },
        { x: -5.6, start: 64, end: 88, clearSiding: true },
        { x: 0, start: 56, end: 120, clearSiding: true }
    ]
};
let count = 0;
for (const run of layout.runs) {
    run.first = count;
    count += 1 + (run.end - run.start) / layout.spacing;
}
layout.rows = Math.ceil(count / layout.columns);
