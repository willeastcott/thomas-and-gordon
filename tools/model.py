"""Generate one library in its own Blender scene and Python namespace."""
import numpy as np
import gzip, hashlib, json, struct, subprocess, sys

def detail(module):
    path = here / (module+'.py')
    exec(compile(read_source(path),str(path),'exec'),globals())

detail('thomas/base')
models = {}
model_extras = {}
origins = {}
display = {}
def register(name, objects, pivot=(0,0,0)):
    models[name] = list(objects)
    origins[name] = Vector(pivot)

def group(name, pivot=(0,0,0)):
    global C
    C = collection(name, assembly)
    models[name] = C.objects
    origins[name] = Vector(pivot)

def start(title, loc):
    global C, assembly, root
    assembly = C = collection(title)
    root = put(title, None)
    root.parent = None
    display[root] = loc

# Limit tessellation on small turned parts.
oldcyl, oldring, oldtor, oldoval = cyl, ring, tor, oval
def cyl(name,p,r,length,m,axis=Z,b=.0,N=64):
    if p[1]<0 and name.startswith('Buffer'):
        # Leave space for the front ram to run back into the fixed socket.
        if name.endswith('stock'):
            p=(p[0],-3.588,p[2])
            length=.141
        elif name.endswith('ram'):
            p=(p[0],-3.676,p[2])
            length=.239
    if p[0]<0 and name=='Water filler hinge':
        # Keep the hinge barrel proud of the rotating lid's top face.
        r=.034
    if p[0]<0 and name.startswith(('Water filler neck','Filler seal')):
        # An open filler on the crane side, with a bore below the hinged cap.
        if name.startswith('Water filler neck'):
            oldcyl('Filler well',(p[0],p[1],3.245),.196,.012,dark,Z,0,48)
        return oldring(name,p,r,.182,length,m,axis,min(b,.006),64)
    return oldcyl(name,p,r,length,m,axis,b,min(N, 64 if r>.5 else 28 if r>.13 else 12))
def ring(name,p,R,r,w,m,axis=Z,b=0,N=96):
    return oldring(name,p,R,r,w,m,axis,b,min(N,64 if R>.45 else 24))
def tor(name,p,R,r,m,axis=Z,N=64,n=12):
    return oldtor(name,p,R,r,m,axis,min(N,48 if R>.4 else 24),min(n,6))
def oval(name,p,rs,m,N=32,rot=None):
    return oldoval(name,p,rs,m,min(N,36 if max(rs)>.2 else 16 if max(rs)>.055 else 8),rot)

# Common colours and cab datums are independent of generator order.
cream=paint('Coach ivory','F9DFAD')
slate=paint('Roof grey','495260')
wood=paint('Bench','97441D')
lake=paint('Raised panels','B43633')
crew_aft=2.19
engine_positions={'Thomas':(3,0,0),'Gordon':(-3,0,0)}
liveried=set()
if library_name in engine_positions:
    motion=project/'src/motion.js'
    read_source(motion)
    module=f"import {{ rig }} from '{motion.as_uri()}'; console.log(JSON.stringify(rig))"
    rig=json.loads(subprocess.check_output(['node','--input-type=module','-e',module],text=True))
    polished_brass=paint('Polished whistle brass','F3C57B',.21,.88)
    detail('locomotives')
    detail('tyres')
    detail('faces')
    if library_name=='Thomas':
        detail('thomas/assembly')
    else:
        detail('buffers')
        detail('express')
    detail('livery')
elif library_name=='RollingStock':
    detail('buffers')
    detail('coaches')
    detail('goods')
    detail('teak')
elif library_name=='Scenery':
    detail('scenery')
    detail('wayside')
elif library_name=='People':
    detail('people/library')
else:
    raise ValueError(library_name)
detail('occlusion')
detail('export')
