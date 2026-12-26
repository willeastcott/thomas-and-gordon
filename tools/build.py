"""Build the working .blend and pack render meshes for PlayCanvas. Run in Blender."""
from pathlib import Path
import numpy as np
import gzip, hashlib, json, struct, subprocess, sys

here = Path(__file__).resolve().parent
project = here.parent
library = here / 'thomas' / 'base.py'
exec(compile(library.read_text(encoding='utf-8'), str(library), 'exec'))
sc.name = 'Thomas and Gordon'
models = {}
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
    if name=='Whistle mouth':
        # A low-sided dark insert intersected the brass neck at each facet.
        return oldcyl(name,p,.069,.026,m,axis,b,32)
    return oldcyl(name,p,r,length,m,axis,b,min(N, 64 if r>.5 else 28 if r>.13 else 12))
def ring(name,p,R,r,w,m,axis=Z,b=0,N=96):
    return oldring(name,p,R,r,w,m,axis,b,min(N,64 if R>.45 else 24))
def tor(name,p,R,r,m,axis=Z,N=64,n=12):
    return oldtor(name,p,R,r,m,axis,min(N,48 if R>.4 else 24),min(n,6))
def oval(name,p,rs,m,N=32,rot=None):
    return oldoval(name,p,rs,m,min(N,36 if max(rs)>.2 else 16 if max(rs)>.055 else 8),rot)
def detail(module):
    p = here / (module+'.py')
    exec(compile(p.read_text(encoding='utf-8'),str(p),'exec'),globals())

# Both underframes use the same axle positions and throws as the player.
motion_file = (project/'src/motion.js').as_uri()
module = f"import {{ rig }} from '{motion_file}'; console.log(JSON.stringify(rig))"
rig = json.loads(subprocess.check_output(['node','--input-type=module','-e',module], text=True))
Z0 = 2.91
for part in ('body','cab','underframe'):
    include(part)
detail('thomas')
display[root] = (3,0,0)
assembly = train
dynamic = set()
polished_brass=paint('Polished whistle brass','F3C57B',.21,.88)
whistles=[o for o in train.all_objects if o.name.startswith(
    ('Whistle nut','Brass whistle','Whistle lip'))]
assert len(whistles)==6, [o.name for o in whistles]
for obj in whistles:
    obj.data.materials[0]=polished_brass
register('TWhistle',whistles)
dynamic.update(whistles)
cab_glass=[o for o in cab.objects if o.name.startswith('Window  •  glazing')]
assert len(cab_glass)==6
register('ThomasGlass',cab_glass)
dynamic.update(cab_glass)
lid=[o for o in tanks.objects if o.location.x<0 and o.name.startswith('Tank lid') and 'handle' not in o.name]
# Curves are drawn in model coordinates, with their origins at the root.
lid.extend(o for o in tanks.objects if o.name.startswith('Tank lid handle') and o.data.splines[0].points[0].co.x<0)
assert len(lid)==2, [o.name for o in lid]
register('TLid',lid,(-1.107,-.916,3.323))
dynamic.update(lid)
front_buffers=[o for o in buffer.objects if o.location.y<0 and
               o.name.startswith('Buffer') and ('ram' in o.name or 'convex head' in o.name)]
assert len(front_buffers)==4, [o.name for o in front_buffers]
register('TBuffer',front_buffers)
dynamic.update(front_buffers)
detail('tyres')
C=wheels
for i, axle in enumerate([o for o in wheels.objects if o.type=='EMPTY']):
    # The display model has one pivot per side. Each tyre shares its
    # wheel's pivot in Blender and follows its parent in the player.
    for obj in list(axle.children):
        if obj.name.startswith('Tyre '):
            bpy.data.objects.remove(obj,do_unlink=True)
    name='Tw'+str(i)
    register(name, axle.children, axle.location)
    x,y,radius=axle.location
    tyre=turned_tyre(1 if x>0 else -1,y,radius,.063)
    tyre.parent=axle
    tyre.location-=axle.location
    register('Tyre'+name,[tyre],axle.location)
    dynamic.update(axle.children)
for side_id, direction in enumerate((1,-1)):
    parts = [o for o in rods.objects if direction*o.location.x>0 and not o.name.startswith('Brake')]
    register('Tr'+str(side_id),parts)
    dynamic.update(parts)
register('Thomas', [o for o in train.all_objects if o not in dynamic])
detail('faces')
thomas_face(.868, -2.675, 2.91)
detail('express')
detail('coaches')
detail('goods')
detail('scenery')
detail('teak')
detail('wayside')
detail('crew')
detail('occlusion')
detail('livery')
bpy.context.view_layer.update()
for obj in sc.objects:
    for mod in obj.modifiers:
        if mod.type=='BEVEL':
            mod.segments = 2 if mod.width>.014 else 1
    if obj.type=='CURVE':
        obj.data.bevel_resolution = 1
        obj.data.resolution_u = 5
bpy.context.view_layer.update()

# Flatten evaluated geometry by animated part. A single indexed primitive per
# part retains split normals, pivots, paint and occlusion with very few draws.
def pack():
    buf = bytearray()
    doc = dict(asset=dict(version='2.0', generator='Blender / Sodor'),scene=0,
               scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[])
    graph = bpy.context.evaluated_depsgraph_get()
    def stream(data,kind,component,**flags):
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=data.nbytes))
        buf.extend(data.tobytes())
        buf.extend(b'\0'*((-len(buf))%4))
        doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1,count=len(data),
                                     type=kind,componentType=component,**flags))
        return len(doc['accessors'])-1
    def xyz(seq,field,dtype,dim=3):
        data = np.empty(len(seq)*dim,dtype=dtype)
        seq.foreach_get(field,data)
        return data.reshape(-1,dim)
    def axes(p):
        return np.stack((p[:,0],p[:,2],-p[:,1]),axis=1).astype('f')
    staging=project/'.work'/'surfaces'
    staging.mkdir(exist_ok=True,parents=True)
    for name,objs in models.items():
        vert, norm, col, idx = [], [], [], []
        labels,owners=[],[]
        count=0
        for o in objs:
            if o.type not in ('MESH','CURVE','FONT'): continue
            ev=o.evaluated_get(graph)
            me=ev.to_mesh()
            me.calc_loop_triangles()
            if len(me.loop_triangles)==0: ev.to_mesh_clear(); continue
            M=np.array(ev.matrix_world,dtype='f')
            points=xyz(me.vertices,'co','f') @ M[:3,:3].T + M[:3,3]
            vindex=xyz(me.loops,'vertex_index','i',1).ravel()
            ns=xyz(me.corner_normals,'vector','f') @ np.linalg.inv(M[:3,:3])
            ns/=np.maximum(1e-8,np.linalg.norm(ns,axis=1)[:,None])
            # Weld only loops with matching normals.
            keys=np.column_stack([vindex,np.round(ns*4096).astype('i')]).astype('i')
            _,take,inv=np.unique(keys.view('V16').ravel(),return_index=True,return_inverse=True)
            tri=xyz(me.loop_triangles,'loops','i')
            owners.append(np.full(len(tri),len(labels),dtype='i'))
            labels.append(o.name)
            idx.append(inv.ravel()[tri]+count)
            vert.append(points[vindex[take]])
            norm.append(ns[take])
            material=ev.material_slots[0].material
            tint=me.color_attributes.get('Tint')
            if tint:
                colors=xyz(tint.data,'color','f',4)[vindex[take],:3]
            else:
                colors=np.tile(np.array(material.diffuse_color[:3],dtype='f'),(len(take),1))
            if name in liveried:
                # Carry the surface parameters through clipping and UV splits
                # with the colour. This keeps one draw per moving assembly.
                finish=np.array([material.roughness,material.metallic],dtype='f')
                colors=np.column_stack((colors,np.tile(finish,(len(take),1))))
            col.append(colors)
            count+=len(take)
            ev.to_mesh_clear()
        if not count: continue
        v,n,c,f=map(np.concatenate,(vert,norm,col,idx))
        np.savez(staging/(name+'.npz'),v=v,n=n,c=c,f=f.astype('i'),owner=np.concatenate(owners),labels=labels)
    if '--surfaces' in sys.argv:
        print('Collected',len(models),'mesh groups for UV layout.')
        return
    python=project/'.work'/'tex'/'Scripts'/'python.exe'
    if not python.exists(): python=project/'.work'/'tex'/'bin'/'python'
    if not python.exists(): raise RuntimeError('Install the AO tools first as described in README.md')
    subprocess.run([str(python),str(here/'bake.py'),*models],check=True,cwd=project)
    subprocess.run([str(python),str(here/'wheel_shade.py')],check=True,cwd=project)
    diagnostic=bpy.data.scenes.new('AO - baked visibility')
    hashes={}
    doc.update(images=[],textures=[],materials=[],
               samplers=[dict(wrapS=33071,wrapT=33071,magFilter=9729,minFilter=9987)])
    for name in models:
        with np.load(project/'.work'/'baked'/(name+'.npz')) as data:
            v,n,c,f,uv=[data[k] for k in ('v','n','c','f','uv')]
        # Drop collapsed caps and bevel slivers which have no UV footprint.
        edges=uv[f[:,1:]]-uv[f[:,:1]]
        area=edges[:,0,0]*edges[:,1,1]-edges[:,0,1]*edges[:,1,0]
        used,indices=np.unique(f[np.abs(area)>1e-14],return_inverse=True)
        f=indices.reshape(-1,3)
        v,n,c,uv=(x[used] for x in (v,n,c,uv))
        n/=np.maximum(1e-8,np.linalg.norm(n,axis=1)[:,None])
        count=len(v)
        image_path=project/'.work'/'textures'/(name+'.png')
        obj=next(iter(models[name]))
        parent=obj
        while parent.parent: parent=parent.parent
        add_preview(diagnostic,name,v,f,uv,image_path,display[parent],bool(obj.users_collection[0].get('spare')))
        # gamma-encoded vertex paint, decoded by the PlayCanvas material
        finish=c[:,3:]
        c=np.clip((np.maximum(c[:,:3],0)**(1/2.2))*255+.5,0,255).astype('uint8')
        c=np.column_stack([c,np.full(count,255,dtype='uint8')])
        v=axes(v-np.array(origins[name]))
        p=stream(v,'VEC3',5126,min=v.min(axis=0).tolist(),max=v.max(axis=0).tolist())
        normal=stream(axes(n),'VEC3',5126)
        color=stream(c,'VEC4',5121,normalized=True)
        index=stream(f.ravel().astype('I' if count>=65536 else 'H'),'SCALAR',5125 if count>=65536 else 5123)
        texcoords=stream(uv,'VEC2',5126)
        image=image_path.read_bytes()
        hashes[name]=hashlib.sha256(image).hexdigest()
        texture=len(doc['textures'])
        doc['images'].append(dict(name=name+' AO',bufferView=len(doc['bufferViews']),mimeType='image/png'))
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(image)))
        buf.extend(image)
        buf.extend(b'\0'*((-len(buf))%4))
        doc['textures'].append(dict(source=texture,sampler=0))
        doc['materials'].append(dict(name=name,occlusionTexture=dict(index=texture,texCoord=0),
                                     pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.5)))
        if name in ('TeyeL','TeyeR','GeyeL','GeyeR'):
            doc['materials'][-1]['pbrMetallicRoughness'].update(roughnessFactor=.21)
        if name.startswith('Tyre'):
            doc['materials'][-1]['pbrMetallicRoughness'].update(metallicFactor=.96,roughnessFactor=.108)
        if name.startswith('Gear'):
            doc['materials'][-1]['pbrMetallicRoughness'].update(metallicFactor=.96,roughnessFactor=.145)
        if name.endswith('Whistle'):
            doc['materials'][-1]['pbrMetallicRoughness'].update(metallicFactor=.88,roughnessFactor=.21)
        if name.endswith('Glass'):
            doc['materials'][-1].update(alphaMode='BLEND',doubleSided=True,
                pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.06,baseColorFactor=[1,1,1,.32]))
        doc['scenes'][0]['nodes'].append(len(doc['nodes']))
        doc['nodes'].append(dict(name=name,mesh=len(doc['meshes']),translation=axes(np.array([origins[name]]))[0].tolist()))
        doc['meshes'].append(dict(name=name,primitives=[dict(attributes=dict(POSITION=p,NORMAL=normal,COLOR_0=color,TEXCOORD_0=texcoords),indices=index,material=texture)]))
        if name in liveried:
            assert finish.shape==(count,2)
            attrs=doc['meshes'][-1]['primitives'][0]['attributes']
            attrs['TEXCOORD_1']=stream(finish.astype('f'),'VEC2',5126)
        print(name,len(f),'triangles, AO',len(image),'bytes',flush=True)
    doc['buffers']=[dict(byteLength=len(buf))]
    jdata=json.dumps(doc,separators=(',',':')).encode('utf-8')
    jdata+=b' '*((-len(jdata))%4)
    (project/'models/ao-hashes.json').write_text(json.dumps(hashes,sort_keys=True,indent=2)+'\n', encoding='utf-8')
    with (project/'.work/railway.glb').open('wb') as out_file:
        out_file.write(struct.pack('<4sIIII',b'glTF',2,len(jdata)+len(buf)+28,len(jdata),0x4E4F534A))
        out_file.write(jdata)
        out_file.write(struct.pack('<II',len(buf),0x004E4942))
        out_file.write(buf)
    packed=gzip.compress((project/'.work/railway.glb').read_bytes(),compresslevel=9,mtime=0)
    (project/'models/railway.glb.gz').write_bytes(packed)
pack()
if '--surfaces' in sys.argv: sys.exit(0)
for coll in bpy.data.collections:
    if coll.get('spare'):
        coll.hide_viewport=True
        coll.hide_render=True
for obj,loc in display.items():
    obj.location=loc
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.overlay.show_overlays=False
            space.region_3d.view_distance=21
            space.region_3d.view_location=(0,0,2.4)
            space.region_3d.view_rotation=Euler((radians(74),0,radians(28))).to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(project/'models/Railway.blend'),compress=True,relative_remap=False)
