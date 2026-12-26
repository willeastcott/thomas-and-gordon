"""Read the independent full-precision exports for geometry and Blender checks."""
import gzip
import hashlib
import json
from pathlib import Path
import struct

models = Path(__file__).resolve().parents[1]/'models'
libraries = json.loads((models/'libraries.json').read_text())['libraries']


def read_parts():
    parts = {}
    for name, entry in libraries.items():
        packed = (models/(name+'.glb.gz')).read_bytes()
        assert hashlib.sha256(packed).hexdigest()==entry['export'], name
        doc = gzip.decompress(packed)
        end = 20 + struct.unpack_from('<I', doc, 12)[0]
        glb = json.loads(doc[20:end])
        assert [node['name'] for node in glb['nodes']]==entry['parts']
        for node in glb['nodes']:
            key = node['name']
            assert key not in parts, key
            parts[key] = (node, glb, doc, end)
    return parts
