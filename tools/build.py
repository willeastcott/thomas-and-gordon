"""Incremental Blender build. Pass -- --force [People ...] to regenerate libraries."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
project = here.parent
directory = project/'models'
manifest = directory/'libraries.json'
wheel_map = project/'src/wheel-shade.json'
default_python = 'Scripts/python.exe' if os.name == 'nt' else 'bin/python'
ao_python = Path(os.environ.get('AO_PYTHON', project/'.work/tex'/default_python))
names = ('Thomas','Gordon','RollingStock','Scenery','People')
sys.path.insert(0,str(here))
from master import build_master


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fingerprint(inputs):
    # Normalize checkout line endings. Only source changes should invalidate a library.
    h = hashlib.sha256()
    for key in inputs:
        h.update(key.encode()+b'\0')
        h.update((project/key).read_text(encoding='utf-8-sig').encode()+b'\0')
    return h.hexdigest()


def current(name, entry):
    if not entry or not (directory/(name+'.blend')).is_file():
        return False
    try:
        return (fingerprint(entry['inputs']) == entry['source'] and
                digest(directory/(name+'.glb.gz')) == entry['export'])
    except FileNotFoundError:
        return False


def generate(name, output, surfaces_only):
    # Record the files actually executed by this generator, including shared
    # helpers. Every library starts with fresh Blender data and its own globals.
    inputs = {'tools/build.py','tools/bake.py','tools/planes.py','tools/requirements-ao.txt'}
    def read_source(path):
        inputs.add(path.relative_to(project).as_posix())
        return path.read_text(encoding='utf-8-sig')
    script = here/'model.py'
    scope = dict(project=project, here=here, library_name=name, output=output,
                 surfaces_only=surfaces_only, read_source=read_source, ao_python=ao_python)
    print('Building',name,flush=True)
    exec(compile(read_source(script),str(script),'exec'),scope)
    if surfaces_only:
        return
    inputs = sorted(inputs)
    return dict(inputs=inputs,source=fingerprint(inputs),
                export=digest(output/(name+'.glb.gz')),parts=list(scope['models'])),scope['hashes']


def save_json(path, data):
    path.write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8',newline='\n')


def build(args, output):
    state = json.loads(manifest.read_text()) if manifest.exists() else {}
    libraries = state.get('libraries',{})
    wheel_source = fingerprint(['tools/wheel_shade.py'])
    master_source = fingerprint(['tools/master.py'])
    relink = (list(libraries)!=list(names) or not (directory/'Railway.blend').exists()
              or state.get('master')!=master_source)
    force = names if args.force == [] else (args.force or [])
    hashes_path = directory/'ao-hashes.json'
    hashes = json.loads(hashes_path.read_text()) if hashes_path.exists() else {}
    dirty = [name for name in names if name in force or args.surfaces
             or not current(name,libraries.get(name))
             or any(part not in hashes for part in libraries[name]['parts'])]
    wheels = [name for name in dirty if name in ('Thomas','Gordon')]
    if not wheel_map.exists() or state.get('wheels') != wheel_source:
        # Regenerate both sets of intermediates if the wheel baker itself changed.
        wheels = ['Thomas','Gordon']
    for name in names:
        if name not in dirty and name not in wheels:
            print('Unchanged',name,flush=True)
            continue
        result = generate(name,output,args.surfaces or name not in dirty)
        if result:
            libraries[name], updated = result
            hashes.update(updated)
    if args.surfaces:
        return
    if wheels:
        subprocess.run([str(ao_python),str(here/'wheel_shade.py'),'--output',str(output/wheel_map.name),
                        '--engines',*wheels],check=True,cwd=project)
    if relink:
        print('Linking Railway.blend',flush=True)
        build_master(output,directory,names)
    parts = [key for name in names for key in libraries[name]['parts']]
    if len(parts)!=len(set(parts)):
        raise ValueError('Duplicate mesh names across libraries')
    save_json(output/hashes_path.name,{name:hashes[name] for name in sorted(parts)})
    save_json(output/manifest.name,dict(master=master_source,wheels=wheel_source,
              libraries={name:libraries[name] for name in names}))
    # Keep the previous working set until all bakes and exports have succeeded.
    # Publish the manifest last. An interrupted install is safe to repeat.
    changed = []
    for path in sorted(output.iterdir(),key=lambda p:p.name==manifest.name):
        target = wheel_map if path.name==wheel_map.name else directory/path.name
        if not target.exists() or digest(path)!=digest(target):
            path.replace(target)
            changed.append(target.name)
    print('Updated '+', '.join(changed) if changed else 'All model libraries are up to date.',flush=True)


parser = argparse.ArgumentParser()
parser.add_argument('--force',nargs='*',choices=names)
parser.add_argument('--surfaces',action='store_true')
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
directory.mkdir(exist_ok=True)
(project/'.work').mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(dir=project/'.work',prefix='libraries-') as tmp:
    build(args,Path(tmp))
