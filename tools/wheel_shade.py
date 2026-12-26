"""Light reaching steel tyres and Gordon's outside motion, in chassis space."""
from pathlib import Path
from base64 import b64decode, b64encode
import argparse
import json

import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d
import warp as wp

project = Path(__file__).resolve().parents[1]
source = project / '.work' / 'surfaces'
width = 128

@wp.kernel
def visibility(scene: wp.uint64, points: wp.array(dtype=wp.vec3),
               normals: wp.array(dtype=wp.vec3), result: wp.array(dtype=float)):
    i = wp.tid()
    n = normals[i]
    tangent = wp.vec3(1.0, 0.0, 0.0)
    if wp.abs(n[0]) > 0.9:
        tangent = wp.vec3(0.0, 1.0, 0.0)
    bitangent = wp.cross(n, tangent)
    total = float(0.0)
    # A cosine-weighted hemisphere facing the exposed side of the steel.
    for j in range(512):
        u = (float(j) + 0.5) / 512.0
        a = float(j) * 2.39996323
        ray = (wp.sqrt(1.0-u)*n + wp.sqrt(u) *
               (wp.cos(a)*tangent + wp.sin(a)*bitangent))
        hit = wp.mesh_query_ray(scene, points[i], ray, 1.4)
        if hit.result:
            total += 1.0 - hit.t / 1.4
    result[i] = 1.0 - total / 512.0


def fixed_geometry(names, phase=0):
    vertices, faces = [], []

    def add(v, f):
        faces.append(f + sum(map(len, vertices)))
        vertices.append(v)

    for name in names:
        with np.load(source / (name + '.npz')) as part:
            v = part['v']
            if phase and name.startswith('Gw'):
                with np.load(source / ('Tyre' + name + '.npz')) as tyre:
                    rim = tyre['v'][:, 1:]
                axis = (rim.min(0) + rim.max(0)) / 2
                c, s = np.cos(phase), np.sin(phase)
                v[:, 1:] = (v[:, 1:] - axis) @ [[c, s], [-s, c]] + axis
            add(v, part['f'])

    # The rail is continuous. Average the sleepers and ballast to a plane
    # so their individual shadows cannot travel along with the locomotive.
    def strip(x0, x1, z0, z1):
        add(np.array([[x0,-20,z0],[x1,-20,z1],[x1,20,z1],[x0,20,z0]]),
            np.array([[0,1,2],[0,2,3]]))

    strip(-5, 5, -.198, -.198)
    for sign in (-1, 1):
        a,b = sign*1.002, sign*1.128
        strip(a,b,0,0)
        strip(a,a,-.063,0)
        strip(b,b,-.063,0)
    return wp.Mesh(points=wp.array(np.vstack(vertices), dtype=wp.vec3),
                   indices=wp.array(np.vstack(faces).ravel(), dtype=wp.int32))


def wheel_rows(prefix, fixed, rows, lookup):
    mesh = fixed_geometry(fixed)
    angles = np.arange(width)*2*np.pi / width
    radial = np.column_stack((np.zeros(width), np.sin(angles), np.cos(angles)))
    for path in sorted(source.glob('Tyre'+prefix+'*.npz')):
        with np.load(path) as tyre:
            vertices = tyre['v']
        # The tyre is a surface of revolution. The face, tread and inner
        # flange each see different blockers. Pack the three into RGB.
        _, aft, radius = (vertices.min(0) + vertices.max(0)) / 2
        centre = np.array([0, aft, radius])
        indices = []
        for side in (-1, 1):
            if (vertices[:,0]*side).max() < 0:
                continue
            outward = np.tile([side, 0, 0], (width, 1))
            points = np.vstack([centre + radial*(radius-.04) + outward*1.174,
                                centre + radial*(radius-.003) + outward*1.065,
                                centre + radial*radius + outward*.923])
            normals = np.vstack([outward, radial, -outward])
            output = wp.empty(len(points), dtype=float)
            wp.launch(visibility, dim=len(points), inputs=[mesh.id,
                      wp.array(points, dtype=wp.vec3), wp.array(normals, dtype=wp.vec3), output])
            row = gaussian_filter1d(output.numpy().reshape(3,width).T, 1.55, axis=0, mode='wrap')
            indices.append(len(rows))
            rows.append(np.column_stack((row, np.ones(width))))
        lookup[path.stem] = [indices[0], indices[-1]]


def motion_field():
    # Four lateral slices through the swept volume, packed into RGBA.
    # Both sides have the same frame and wheels. Omit the motion itself,
    # including the guides, so it never samples a shadow of its rest pose.
    w, h = 96, 20
    aft, up, spacing = -4.6, 0.2, 1/12
    inner, pitch = 1.24, 0.15
    z, y, x = np.indices((h, w, 4))
    grid = np.stack((inner + x*pitch, aft + (y+.5)*spacing, up + (z+.5)*spacing), axis=-1)
    points = grid.reshape(-1, 3)
    # Under a running plate the opening overhead and the light escaping
    # past the wheels both affect how much sky the polished steel picks up.
    normals = np.repeat([[0,0,1], [1,0,0], [-1,0,0]], len(points), axis=0)
    origins = wp.array(np.tile(points, (3,1)), dtype=wp.vec3)
    directions = wp.array(normals, dtype=wp.vec3)
    result = wp.empty(len(normals), dtype=float)
    field = np.zeros(len(points))
    drivers = ['Gw0', 'Gw1', 'Gw2']
    parts = ['Gordon', 'Gframe', *drivers, *('Tyre'+d for d in drivers)]
    # Average the spokes and balance weights so no stationary spoke pattern
    # can appear on the rods as they pass the driving wheels.
    phases = np.arange(7) * (2*np.pi / 7)
    for phase in phases:
        mesh = fixed_geometry(parts, phase)
        wp.launch(visibility, dim=len(normals), inputs=[mesh.id, origins, directions, result])
        field += np.array([.55, .22, .23]) @ result.numpy().reshape(3, -1)
    field = gaussian_filter(field.reshape(h, w, 4)/len(phases), (.68, .68, 0))
    assert field[-4, 50, 0] < field[8, 50, 0], 'The footplate should shade the upper rods'
    data = np.uint8(np.rint(np.clip(field, 0, 1)*255))
    return dict(width=w, height=h, origin=[aft, up], extent=[w*spacing, h*spacing],
                inner=inner, pitch=pitch, rgba=b64encode(data.tobytes()).decode())


def bake(target, engines):
    # A checkout may have no intermediate geometry at all. Retain the
    # untouched engine's rows from the checked-in linear lookup.
    previous = None
    if len(engines) < 2:
        previous = json.loads((project/'src/wheel-shade.json').read_text())
        assert previous['width'] == width
        pixels = np.frombuffer(b64decode(previous['rgba']), dtype=np.uint8).reshape(-1,width,4)
    rows, lookup = [], {}
    for name, fixed in [('Thomas',['Thomas']),('Gordon',['Gordon','Gframe','GearGuides'])]:
        if name in engines:
            wheel_rows(name[0], fixed, rows, lookup)
        else:
            for tyre,(first,last) in previous['rows'].items():
                if tyre.startswith('Tyre'+name[0]):
                    lookup[tyre] = [len(rows), len(rows)+last-first]
                    rows.extend(pixels[first:last+1]/255)
    gear = motion_field() if 'Gordon' in engines else previous['gear']
    data = np.uint8(np.rint(np.clip(rows, 0, 1)*255))
    assert data.shape == (24, width, 4)
    assert np.all(data[:,width//2,1] < 32), 'Rail contact should block the tread'
    # Inline the small linear lookup as bytes, avoiding browser colour
    # conversion and additional network requests in the standalone player.
    target.write_text(json.dumps(dict(width=width, height=len(rows), rows=lookup, gear=gear,
                       rgba=b64encode(data.tobytes()).decode()), indent=2)+'\n', encoding='utf8', newline='\n')
    print('Baked chassis and rail visibility for', len(rows), "tyres and Gordon's valve gear.")


if __name__ == '__main__':
    wp.init()
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=project/'src/wheel-shade.json')
    parser.add_argument('--engines', nargs='+', default=['Thomas','Gordon'], choices=['Thomas','Gordon'])
    args = parser.parse_args()
    bake(args.output, args.engines)
