"""Check for coplanar faces on assembled models, directly in the distributed GLB."""
from planes import overlaps
import gzip
from pathlib import Path
import numpy as np
import struct
import json

doc=gzip.decompress((Path(__file__).resolve().parents[1]/'models/railway.glb.gz').read_bytes())
end=20+struct.unpack_from('<I',doc,12)[0]
glb=json.loads(doc[20:end])
parts={}
def read(key,components):
    attrib=glb['accessors'][key]
    view=glb['bufferViews'][attrib['bufferView']]
    dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[attrib['componentType']]
    return np.frombuffer(doc,dtype=dtype,offset=end+8+view['byteOffset'],
                         count=attrib['count']*components).reshape(-1,components)

for node in glb['nodes']:
    primitive=glb['meshes'][node['mesh']]['primitives'][0]
    local=read(primitive['attributes']['POSITION'],3)
    if node['name'] in ('TeyeL','TeyeR','GeyeL','GeyeR'):
        # A continuous sphere with just the pupil and white. Highlights
        # come from the lights and environment, never a third paint colour.
        radius=np.linalg.norm(local,axis=1)
        normals=read(primitive['attributes']['NORMAL'],3)
        colours=read(primitive['attributes']['COLOR_0'],4)
        assert np.ptp(radius)<1e-5 and len(np.unique(colours,axis=0))==2,node['name']
        assert np.allclose(local/radius[:,None],normals,atol=.001),node['name']
    points=local+node['translation']
    indices=read(primitive['indices'],1).reshape(-1,3).astype('i')
    parts[node['name']]=(points,indices)

tested=set()
def check(label,instances):
    vs=[]; fs=[]; owners=[]; count=0
    for part in instances:
        name,offset,scale=(part,[0,0,0],[1,1,1]) if isinstance(part,str) else part
        v,f=parts[name]
        vs.append(v*scale+offset)
        fs.append(f+count)
        count+=len(v)
        owners.extend([name]*len(f))
        tested.add(name)
    pairs=overlaps(np.vstack(vs),np.vstack(fs))
    if pairs is not None:
        a,b,areas,_=pairs
        worst=areas.argmax()
        raise AssertionError((label,owners[a[worst]],owners[b[worst]],areas[worst]))

for tag,title,expr in [('T','Thomas','grin'),('G','Gordon','smug')]:
    wheels=[key for key in parts if key.startswith(('Tr','Tw','TLid','TyreT') if tag=='T' else ('Gw','Gcarry','Gear','Gframe','TyreG'))]
    extras=[title+'Glass','TBuffer' if tag=='T' else 'TenderBuffer',tag+'Crew',tag+'Driver',tag+'Fireman']
    check(title,[title,tag+'Whistle',*extras,*wheels,tag+expr,tag+'eyeL',tag+'eyeR'])
check('exhausted Thomas',['Thomas','Texhausted','TeyeL','TeyeR'])
check('yawning Thomas',['Thomas','Tyawn','TeyeL','TeyeR'])
# Compare the tips in model space, allowing for different mesh resolutions.
for face in ('Ttired','Texhausted','Tyawn'):
    assert abs(parts[face][0][:,2].max()-parts['Tgrin'][0][:,2].max())<.002
shed=parts['Shed'][0]
doorway=shed[(shed[:,1]>.3)&(shed[:,1]<4.9)&(shed[:,2]>6.58)]
clearance=abs(doorway[:,0]).min()*.73-abs(parts['Thomas'][0][:,0]).max()
assert .33<clearance<.37,clearance
carriages=[]
for j in range(3):
    for name in ('Coach','CoachGlass','CoachFrontBuffer','CoachRearBuffer'):
        carriages.append((name,[0,0,j*13.41],[1,1,1]))
    for name,offsets in [('CoachDoor',(-5.528,0,5.528)),('CoachSaloonDoor',(0,5.528))]:
        for dz in offsets:
            for suffix in ('','Glass'):
                carriages.append((name+suffix,[0,0,j*13.41+dz],[1,1,1]))
check('carriages',carriages)
teak=[]
for i,coach in enumerate(('Annie','Clarabel')):
    for name,dz in [('TeakCoach',0),('TeakCoachGlass',0),(coach,0),('TeakAxle',0),('TeakAxle',-5.6)]:
        reverse=i and name=='TeakCoachGlass'
        teak.append((name,[0,0,dz-i*11.1],[-1,1,-1] if reverse else [1,1,1]))
check('branch train',teak)
cast = json.loads((Path(__file__).parent/'people/cast.json').read_text())
extras = {node['name']:node.get('extras',{}) for node in glb['nodes']}
for key,actor in cast.items():
    if 'pose' not in actor:
        role = key[1:].lower()
        assert extras[key[0]+'Crew'][role]==key  # Checked in the cab above.
        continue
    name = 'Person'+key.capitalize()
    rig = extras[name]['figure']
    assembled = [name]
    if actor['pose'] in ('walk','laugh','work'):
        assembled.extend((rig[limb],[0,0,0],[side,1,1]) for limb in ('arm','leg') for side in (-1,1))
    if actor['pose'] in ('laugh','work'): assembled.append(rig['head'])
    if actor['pose']=='laugh': assembled.append(rig['smile'])
    if actor['pose']=='signal': assembled.append(rig['flag'])
    if actor['pose']=='walk':
        assert rig['passenger'] and rig['skirt']==bool(actor.get('hem'))
        assembled.append((rig['bag'],[0,0,0],[-1,1,1]))
    check(name,assembled)
check('wagons',[(name,[0,0,j*7.086],[1,1,1]) for j in range(2) for name in ('Mineral','MineralLoad')])
check('platform ends',['Station',*[('Ramp',[s*4.6485,0,end*4],[s,1,end])
                                  for s in (-1,1) for end in (-1,1)]])
# The outer edge of the column capital is the limit for the end bracing.
station=parts['Station'][0]
columns=station[(np.abs(station[:,0])>8)&(station[:,1]>4.7)&(station[:,1]<6.4)]
assert np.abs(columns[:,2]).max()<=3.85+.321+.001, 'A brace projects beyond the last column'
check('bays',['Station','BayBraces',('Station',[0,0,8],[1,1,1])])
check('wayside',[('Wayside',[-7.66,0,23.89],[1,1,1]),
                 *[('Platform',[-1.8915,0,4+8*i],[-1,1,1]) for i in range(8)],
                 ('Ramp',[-1.8915,0,0],[-1,1,-1]),('Ramp',[-1.8915,0,64],[-1,1,1])])
check('sheds',[('Shed',[x,0,0],[.73,1,1]) for x in [-5.6,0,5.6]])
for pair in [('Mill','Sails'),('Clock','Hour','Minute'),('Signal','Arm')]:
    check(pair[0],pair)
for name in parts.keys()-tested:
    check(name,[name])
print('Checked',len(tested),'exported mesh groups including assembled engines, adjacent coaches and station bays.')
