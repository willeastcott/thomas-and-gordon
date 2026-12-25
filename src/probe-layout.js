import { shedZ } from './buffers.js';

// One row of probes follows the express. The second track is only used
// near the two stations. Keep a guard band around each panorama for filtering.
export const layout = {
    width: 128,
    height: 64,
    border: 2,
    columns: 20,
    elevation: 3,
    spacing: 4,
    track: 5.6,
    runs: [
        { x: 0, start: shedZ - 5, end: 1424 },
        { x: 5.6, start: -16, end: 144 },
        { x: 5.6, start: 1200, end: 1424 }
    ]
};
let count = 0;
for (const run of layout.runs) {
    run.first = count;
    count += 1 + (run.end - run.start) / layout.spacing;
}
layout.rows = Math.ceil(count / layout.columns);
