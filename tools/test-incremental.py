"""Exercise the actual Blender and web builds in a disposable copy of the project."""
from hashlib import sha256
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
blender = sys.argv[1] if len(sys.argv)>1 else 'blender'


def snapshot(folder):
    paths = [*(folder/'models').iterdir(), folder/'src/wheel-shade.json',
             *(folder/'public/media').glob('*.glb')]
    return {p.name: (p.stat().st_mtime_ns, sha256(p.read_bytes()).digest()) for p in paths if p.is_file()}


def build(folder, *options):
    subprocess.run([blender, '--background', '--factory-startup', '--python-exit-code', '1',
                    '--python', 'tools/build.py', '--', *options], cwd=folder, check=True,
                   env={**os.environ, 'AO_PYTHON':sys.executable})
    subprocess.run(['node', 'tools/optimize.mjs'], cwd=folder, check=True)
    return snapshot(folder)


def test(folder):
    # Keep node_modules in the parent project. The scratch copy has independent
    # AO and compression caches, links, generated assets and source files.
    for directory in ('tools','src','models'):
        shutil.copytree(root/directory, folder/directory, ignore=shutil.ignore_patterns('__pycache__','*.blend1'))
    for filename in ('package.json','package-lock.json'):
        shutil.copyfile(root/filename, folder/filename)
    (folder/'public/media').mkdir(parents=True)
    # Establish a local baseline even if the checked-in assets were baked on
    # a different GPU or Blender patch release.
    before = build(folder, '--force', 'People')
    assert build(folder) == before, 'A repeat build touched one or more files'
    palette = folder/'tools/people/cast.json'
    cast = json.loads(palette.read_text())
    # This passenger appears in the story only. The driver, fireman and other
    # opening characters share the same source library.
    cast['teal']['coat'] = 'ad3344' if cast['teal']['coat'] != 'ad3344' else '25736e'
    palette.write_text(json.dumps(cast), encoding='utf-8')
    after = build(folder)
    changed = {key for key in after if before[key] != after[key]}
    assert changed == {'People.blend','People.glb.gz','libraries.json','railway.glb'}, changed
    assert all(before[key][1] != after[key][1] for key in changed)
    assert build(folder) == after, 'A repeat build after the edit rewrote outputs'
    subprocess.run([blender, '--background', 'models/Railway.blend', '--python-exit-code', '1',
                    '--python', 'tools/test-bake.py'], cwd=folder, check=True)
    print('Verified repeat builds, an isolated wardrobe change, web bundle reuse and relocated Blender links.')


if __name__ == '__main__':
    (root/'.work').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root/'.work', prefix='test-libraries-') as tmp:
        test(Path(tmp))
