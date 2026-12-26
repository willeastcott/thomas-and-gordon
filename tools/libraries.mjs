import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// The web build and tests read the same independently generated GLBs.
// Every buffer index, material and accessor is local to its source file.
export function readLibraries() {
    const models = new URL('../models/', import.meta.url);
    const { libraries } = JSON.parse(readFileSync(new URL('libraries.json', models), 'utf8'));
    const seen = new Set();
    return Object.entries(libraries).map(([name, entry]) => {
        const packed = readFileSync(new URL(name + '.glb.gz', models));
        if (createHash('sha256').update(packed).digest('hex') !== entry.export) {
            throw Error('Unexpected export for ' + name + '. Rebuild the model library.');
        }
        const glb = gunzipSync(packed);
        const end = 20 + glb.readUInt32LE(12);
        const doc = JSON.parse(glb.toString('utf8', 20, end));
        if (doc.nodes.length !== entry.parts.length) throw Error('Wrong part count in ' + name);
        for (const [i, node] of doc.nodes.entries()) {
            if (node.name !== entry.parts[i] || seen.has(node.name)) {
                throw Error('Unexpected or duplicate mesh ' + node.name + ' in ' + name);
            }
            seen.add(node.name);
        }
        return { name, glb, doc, end };
    });
}
