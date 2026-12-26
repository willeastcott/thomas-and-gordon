"""UV unwrap Blender assemblies and ray trace ambient occlusion per texel."""
from hashlib import sha256
from pathlib import Path
import sys
import time

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
import warp as wp
import xatlas

from planes import trim, overlaps

wp.init()
project=Path(__file__).resolve().parents[1]
source=project/'.work'/'surfaces'
target=project/'.work'/'baked'
target.mkdir(exist_ok=True,parents=True)
textures=project/'.work'/'textures'
textures.mkdir(exist_ok=True,parents=True)
expressions={'smug','grin','tired','gasp','sour','doze','exhausted','yawn'}
samples=128

@wp.kernel
def trace(atlas: wp.uint64, model: wp.uint64, side: int, reach: float,
          samples: int, output: wp.array(dtype=float)):
    index=wp.tid()
    pixel=wp.vec3(float(index%side)+0.5,float(index//side)+0.5,0.0)
    # The nearest point in the flattened mesh gives barycentrics. Outside
    # a chart, extend its boundary into the gutter for bilinear filtering.
    nearest=wp.mesh_query_point_no_sign(atlas,pixel,6.0)
    if not nearest.result:
        output[index]=1.0
        return
    face=nearest.face
    u=nearest.u
    v=nearest.v
    point=wp.mesh_eval_position(model,face,u,v)
    normal=wp.normalize(wp.mesh_eval_velocity(model,face,u,v))
    geometric=wp.mesh_eval_face_normal(model,face)
    if wp.dot(geometric,normal)<0.0:
        geometric=-geometric
    origin=point+0.0012*geometric+0.0007*normal
    up=wp.vec3(0.0,0.0,1.0)
    if wp.abs(normal[2])>0.95:
        up=wp.vec3(1.0,0.0,0.0)
    x=wp.normalize(wp.cross(up,normal))
    y=wp.cross(normal,x)
    seed=wp.rand_init(1984,index)
    start=6.2831853*wp.randf(seed)
    amount=float(0.0)
    for k in range(samples):
        # Cosine-weighted disk sequence with a separate rotation per texel.
        radius2=(float(k)+0.5)/float(samples)
        angle=start+float(k)*2.39996323
        ray=wp.sqrt(radius2)*(x*wp.cos(angle)+y*wp.sin(angle))+normal*wp.sqrt(1.0-radius2)
        hit=wp.mesh_query_ray(model,origin,ray,reach)
        if hit.result and hit.face!=face:
            falloff=1.0-hit.t/reach
            amount+=falloff*wp.sqrt(falloff)
    output[index]=wp.max(0.08,1.0-amount/float(samples))

def pack(v,n,f,size):
    # Remap only referenced vertices. Retain all split normals at UV seams.
    used,local=np.unique(f.ravel(),return_inverse=True)
    layout=xatlas.Atlas()
    layout.add_mesh(v[used],local.reshape(-1,3).astype('uint32'),n[used])
    options=xatlas.PackOptions()
    options.resolution=size
    options.padding=5
    layout.generate(pack_options=options)
    remap,indices,uv=layout[0]
    return used[remap],indices.astype('i'),uv

def unwrap(name,v,n,f,size):
    if name[1:] not in expressions:
        return pack(v,n,f,size)
    # Keep the entire front casting in a single chart for close-ups.
    grid=144 if name.startswith('G') or name in ('Texhausted','Tyawn') else 88
    count=2*grid*grid
    front,fi=np.unique(f[:count],return_inverse=True)
    xy=v[front][:,(0,2)]*np.array([1.,-1.])
    uv=(xy-xy.min(axis=0))/np.ptp(xy,axis=0)
    uv=uv*[.804,.964]+[.016,.018]
    remap,indices,rim=pack(v,n,f[count:],256)
    if np.ptp(rim[:,0])>0 and np.ptp(rim[:,1])>0:
        # Put the rear lip, eyebrows and mouth in the reserved strip.
        rim=rim[:,::-1]*[.149,.964]+[.836,.018]
    return (np.r_[front,remap],np.vstack((fi.reshape(-1,3),indices+len(front))),
            np.vstack((uv,rim)))

def resolution(name):
    if name.startswith('Person'):
        if name.endswith(('Smile','Case','Bag')): return 128
        if name.endswith(('Arm','Leg','Head')): return 256
    if name in ('Gordon','Thomas'): return 2048
    if name in ('Coach','TeakCoach','Gframe','Station','Wayside','Bridge','Shed','SignalBox','House','Mineral'): return 1024
    if name.startswith(('Gear','Tr')) or name.endswith('Whistle'): return 256
    if name.startswith(('Gcarry','Gw','Tw')) or name[1:] in expressions: return 512
    if name in ('Hour','Minute','Flag','Arm','BayBraces') or 'eye' in name: return 128
    return 512

def bake(name):
    t=time.perf_counter()
    path=source/(name+'.npz')
    others=[source/(name[0]+'eye'+s+'.npz') for s in 'LR'] if name[1:] in expressions-{'doze'} else []
    # Window frames shade the edge of each pane. Transparent glass should
    # not block light reaching the wooden seats or the saloon.
    if name.endswith('Glass'): others=[source/(name.removesuffix('Glass')+'.npz')]
    if name=='BayBraces': others=[source/'Station.npz']
    if name.startswith(('Gw','Gcarry','Tw')): others=[source/('Tyre'+name+'.npz')]
    if name.startswith('Tyre'): others=[source/(name[4:]+'.npz')]
    if name in ('Gordon','Thomas'): others=[source/(name[0]+'Whistle.npz')]
    if name.endswith('Whistle'): others=[source/('Gordon.npz' if name[0]=='G' else 'Thomas.npz')]
    size=resolution(name)
    reach=.45 if name[1:] in expressions else 1.24 if name in ('Gordon','Thomas','Coach','TeakCoach') else .81
    key=sha256()
    for item in [Path(__file__),Path(__file__).with_name('planes.py'),path,*others]:
        key.update(item.read_bytes())
    signature=key.hexdigest()
    cached=target/(name+'.npz')
    image=textures/(name+'.png')
    if image.exists() and cached.exists():
        with np.load(cached) as prev:
            if str(prev['signature'])==signature and str(prev['digest'])==sha256(image.read_bytes()).hexdigest():
                print(name,'cached',flush=True)
                return
    with np.load(path) as arrays:
        v,n,c,f=trim(*[arrays[k] for k in ('v','n','c','f')])
    if overlaps(v,f) is not None:
        raise ValueError('Overlapping faces after trim on '+name)
    remap,indices,uv=unwrap(name,v,n,f,size)
    v,n,c=v[remap],n[remap],c[remap]
    f=indices.astype('i')
    uv=np.ascontiguousarray(uv,'f')
    if not np.all(np.isfinite(uv)): raise ValueError(name+' invalid UV')
    # Identical triangle order on the two meshes provides the mapping from
    # UV into object space. Eyes occlude only castings, never one another.
    flat=np.column_stack([uv*size,np.zeros(len(v),dtype='f')])
    plane=wp.Mesh(points=wp.array(flat,dtype=wp.vec3),indices=wp.array(f.ravel(),dtype=wp.int32))
    pos,norm,faces=v,n,f
    for extra in others:
        with np.load(extra) as blocker:
            faces=np.vstack((faces,blocker['f']+len(pos)))
            pos=np.vstack((pos,blocker['v']))
            norm=np.vstack((norm,blocker['n']))
    surface=wp.Mesh(points=wp.array(pos,dtype=wp.vec3),indices=wp.array(faces.ravel(),dtype=wp.int32),
                    velocities=wp.array(norm,dtype=wp.vec3))
    result=wp.empty(size*size,dtype=wp.float32)
    wp.launch(trace,dim=size*size,inputs=[plane.id,surface.id,size,reach,samples,result])
    visibility=result.numpy().reshape(size,size)
    assert np.isfinite(visibility).all(), name
    if name in ('TeyeL','TeyeR','GeyeL','GeyeR'):
        # A smooth convex sphere has no self-occlusion. Socket shadows
        # must stay with the faceplate when the eye turns.
        assert visibility.min()>.99, name
    else:
        assert np.ptp(visibility)>.01, name
    # Filter sampling noise within the padded footprint and store linear L8.
    pixels=np.rint(255*gaussian_filter(visibility,.59)).astype('uint8')
    Image.fromarray(pixels).save(image,compress_level=6)
    digest=sha256(image.read_bytes()).hexdigest()
    np.savez(cached,v=v,n=n,c=c,f=f,uv=uv,signature=signature,digest=digest)
    print(name,len(f),'triangles',size,'px',round(float(visibility.mean()),3),'average visibility',
          round(time.perf_counter()-t,2),'s',flush=True)

if __name__=='__main__':
    for name in sys.argv[1:] or sorted(p.stem for p in source.glob('*.npz')):
        bake(name)
