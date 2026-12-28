"""Validate the saved Blender visibility scene against the full-precision export."""
from pathlib import Path
import bpy
from mathutils.bvhtree import BVHTree
import sys
import numpy as np

source = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(source/'tools'))
from libraries import libraries, read_parts
parts = read_parts()
assert {lib.filepath for lib in bpy.data.libraries} == {'//'+name+'.blend' for name in libraries}
for name in libraries:
    for suffix in (' models',' visibility'):
        collection = bpy.data.collections[name+suffix]
        assert not collection.is_missing and collection.library.filepath=='//'+name+'.blend'
        assert len(collection.all_objects)>0
scene = bpy.data.scenes['AO - baked visibility']
assert bpy.context.scene.name == 'Thomas and Gordon'
assert len(scene.objects) == len(parts)
def fittings(collection,prefix):
    return [obj for obj in bpy.data.collections[collection].objects if obj.name.startswith(prefix)]

beams='07   Buffers, lamps & couplings'
frame='06   Running board & frame'
irons=sorted(fittings(beams,'Lamp iron blade'),key=lambda obj:obj.location.x)
lamp=next(obj for obj in fittings(beams,'Oil lamp') if obj.location.y<0)
assert len(irons)==3 and abs(irons[0].location.x-lamp.location.x)<1e-5
assert abs(irons[1].location.x)<1e-5 and abs(irons[2].location.x+irons[0].location.x)<1e-5
plates=fittings(frame,'Front frame plate')
assert len(plates)==2 and not fittings(frame,'Deck rib')
assert all(p.dimensions.y>.8 and p.dimensions.x<.065 and p.dimensions.z>.39 for p in plates)
deck,=fittings(frame,'Running board')
rear=[p.co.z+deck.location.z for p in deck.data.vertices if p.co.y+deck.location.y>0]
assert rear and min(rear)>1.469 and abs(max(rear)-1.534)<1e-5
print('Verified Thomas lamp irons, frame plates and level rear deck.')
barrel='02   Boiler & smokebox'
def y_range(obj):
    ys=[(obj.matrix_local @ v.co).y for v in obj.data.vertices]
    return min(ys),max(ys)

smoke,=[o for o in fittings(barrel,'Smokebox') if o.name=='Smokebox']
boiler,=fittings(barrel,'Rolled boiler')
face_radius,face_front,face_height=bpy.data.meshes['Faceplate exhausted']['face_fit']
assert np.isclose(smoke.dimensions.x-boiler.dimensions.x,.05)
assert np.isclose(smoke.dimensions.x/2-face_radius,.039)
assert np.isclose(face_height,smoke.location.z) and np.isclose(face_front,y_range(smoke)[0]-.015)
flange,=fittings(barrel,'Smokebox  •  flange')
saddle,=fittings(barrel,'Smokebox saddle')
assert all(y_range(plate)[1]>y_range(saddle)[0] for plate in plates)
cab_parts='04   Cab & brasswork'
coal_parts='05   Coal bunker'
wall,=fittings(cab_parts,'Front spectacle plate')
cab_face=y_range(wall)[0]
bands=sorted(y_range(o) for o in fittings(barrel,'Vermilion band'))
assert len(bands)==6
assert np.isclose(bands[0][0],y_range(flange)[1]) and np.isclose(bands[-1][1],cab_face)
gaps=[b[0]-a[1] for a,b in zip(bands,bands[1:])]
assert gaps[0]>0 and np.allclose(gaps,gaps[0],atol=1e-5)
print('Verified six evenly spaced boiler bands from the smokebox flange to the cab.')
assert not fittings(barrel,'Whistle plinth') and not fittings(barrel,'Whistle base')
for side in (-1,1):
    stem,=[o for o in fittings(barrel,'Whistle stem') if o.location.x*side>0]
    valve,=[o for o in fittings(barrel,'Brass whistle valve') if o.location.x*side>0]
    bell,=[o for o in fittings(barrel,'Brass whistle bell') if o.location.x*side>0]
    gland,=[o for o in fittings(barrel,'Brass whistle gland') if o.location.x*side>0]
    assert np.allclose(stem.location.xy,valve.location.xy) and np.allclose(valve.location.xy,bell.location.xy)
    assert 0.03 < cab_face-max((gland.matrix_local @ v.co).y for v in gland.data.vertices) < 0.09
    fixed,opening=sorted((o for o in fittings(cab_parts,'Window  •  brass surround')
                          if side*o.data.vertices[0].co.x>0),key=y_range)
    assert fixed.dimensions.y>.32 and opening.dimensions.y>1.12
    centre=sum(y_range(opening))/2
    for trim in (fixed,opening):
        # The outer corners turn in from the uprights at the top and bottom.
        points=np.array([tuple(v.co) for v in trim.data.vertices])
        for z in (points[:,2].min(),points[:,2].max()):
            edge=points[np.isclose(points[:,2],z),1]
            assert .15 < trim.dimensions.y-np.ptp(edge) < .17
    assert not opening.ray_cast((0,centre,3.236),(side,0,0))[0]
    assert fixed.ray_cast((0,sum(y_range(fixed))/2,3.236),(side,0,0))[0]
    tank,=[o for o in fittings('03   Water tanks & livery','Side tank') if o.location.x*side>0]
    guard,=[o for o in fittings('03   Water tanks & livery','Leading splasher') if o.location.x*side>0]
    assert .06<y_range(guard)[0]-y_range(saddle)[0]<.12
    assert np.allclose([y_range(smoke)[1],y_range(flange)[1]],y_range(tank)[0])
    # The horizontal shelf clears the crown. The vertical return meets
    # the splasher at deck level and hides the rear edge of the saddle.
    crown=max((guard.matrix_local @ v.co).z for v in guard.data.vertices)
    corners=[tank.matrix_local @ v.co for v in tank.data.vertices]
    assert max(rear)-.01<min(p.z for p in corners)<=max(rear)
    shelf=min(p.z for p in corners if np.isclose(p.y,y_range(tank)[0]))
    tank_foot=min(p.y for p in corners if p.z<crown)
    assert shelf>crown+.06
    assert 0<=y_range(guard)[1]-tank_foot<.03
    assert y_range(saddle)[1]>tank_foot and max((saddle.matrix_local @ v.co).z for v in saddle.data.vertices)>shelf
    cheek,=[o for o in fittings(coal_parts,'Bunker cheek') if o.location.x*side>0]
    gap=[max((tank.matrix_local @ v.co).y for v in tank.data.vertices),
         min((cheek.matrix_local @ v.co).y for v in cheek.data.vertices)]
    assert np.allclose(gap,[centre-.25,centre+.25])
    # The blue ledges and gold rail must both stop flush with the door jambs.
    ledges=sorted(y_range(o) for o in fittings(cab_parts,('Cab window  •  sill','Cab window  •  rear sill'))
                  if side*o.location.x>0)
    assert np.allclose([ledges[0][1],ledges[1][0]],gap)
    sill=[v.co.y for v in opening.data.vertices if v.co.z<3.26]
    assert np.allclose([max(y for y in sill if y<centre),min(y for y in sill if y>centre)],gap)
    rails=[o.location.y for o in fittings(cab_parts,'Cab grab rail') if side*o.location.x>0]
    assert len(rails)==2 and abs(sum(rails)/2-centre)<1e-5
    for collection,label in [(cab_parts,'Cab threshold'),(cab_parts,'Door kick strip'),(frame,'Cab step')]:
        items=[o for o in fittings(collection,label) if side*o.location.x>0]
        assert items and all(abs(o.location.y-centre)<1e-5 for o in items)
    pins=sorted((o.parent.location.y+o.location.y,o.parent.location.z+o.location.z)
                for o in fittings('08   Driving wheels','Crank pin') if side*o.parent.location.x>0)
    axles=sorted(o.parent.location.y for o in fittings('08   Driving wheels','Crank pin')
                 if side*o.parent.location.x>0)
    assert np.allclose(np.diff(axles),2.13) and abs(axles[-1]-centre)<.05
    step_edge=min(side*(o.matrix_local @ v.co).x for o in fittings(frame,'Cab step') if side*o.location.x>0
                  for v in o.data.vertices)
    pin_edge=max(side*(o.matrix_local @ v.co).x for o in fittings('09   Coupling rods & brakes','Cotter pin')
                 for v in o.data.vertices)
    assert step_edge-pin_edge>.02
    joints=sorted((o.location.y,o.location.z) for o in fittings('09   Coupling rods & brakes','Big end')
                  if o.location.x*side>0)
    assert len(pins)==len(joints)==3 and np.allclose(pins,joints,atol=1e-5)
print('Checked both centred cab entrances and all six crank pin bearings.')
sheet,=fittings(coal_parts,'Bunker rear sheet')
rim=np.array([tuple(sheet.matrix_local @ v.co) for v in sheet.data.vertices])
bottom,top=rim[:,2].min(),rim[:,2].max()
back=rim[rim[:,2]<bottom+.001,1].max()
assert np.isclose(bottom,max(rear)) and np.isclose(top,3.884)
assert .12<rim[:,1].max()-back<.15
assert not fittings(coal_parts,('Bunker  •  rear lining','Rear coal rail','Rear grab handle','Grab handle foot'))
for side in (-1,1):
    cap,=[o for o in fittings(coal_parts,'Bunker top rail') if o.location.x*side>0]
    assert abs(max((cap.matrix_local @ v.co).z for v in cap.data.vertices)-top)<1e-5
    side_bars=sorted(o.location.z for o in fittings(coal_parts,'Bunker rail') if o.location.x*side>0)
    assert len(side_bars)==3 and np.allclose(side_bars,[3.255,3.435,3.615])
    lining,=[o for o in fittings(coal_parts,'Bunker lining') if (o.matrix_local @ o.data.vertices[0].co).x*side>0]
    assert all((lining.matrix_local @ v.co).x*side>1.418 for v in lining.data.vertices)
    # Compare both edges of each stripe at the two sides of the doorway.
    tank_line,=[o for o in fittings('03   Water tanks & livery','Tank lining')
                if (o.matrix_local @ o.data.vertices[0].co).x*side>0]
    def door_corners(obj,edge):
        points=[obj.matrix_local @ v.co for v in obj.data.vertices]
        return sorted((abs(p.y-edge),p.z) for p in points)[:4]
    tank,=[o for o in fittings('03   Water tanks & livery','Side tank') if o.location.x*side>0]
    cheek,=[o for o in fittings(coal_parts,'Bunker cheek') if o.location.x*side>0]
    assert np.allclose(door_corners(tank_line,y_range(tank)[1]),
                       door_corners(lining,y_range(cheek)[0]),atol=1e-5), lining.name
print('Verified matching tank and bunker lining across both cab entrances.')
tail,=[o for o in fittings(beams,'Lamp  •  lens') if o.location.y>0]
assert abs(tail.location.x)<1e-5 and abs(tail.location.z-(bottom+top)/2)<.001
assert back<tail.location.y<back+.36
for sign,reach in [(-1,4.02),(1,5.40)]:
    heads=[obj for obj in fittings(beams,'Buffer  •  convex head') if obj.location.y*sign>0]
    assert len(heads)==2
    for head in heads:
        assert abs(max(sign*y for y in y_range(head))-reach)<1e-5
        assert .49<head.dimensions.x<.50
        def matching_buffer(part):
            obj,=[o for o in fittings(beams,'Buffer  •  '+part)
                  if sign*o.location.y>0 and abs(o.location.x-head.location.x)<1e-5]
            return sorted(sign*y for y in y_range(obj))
        ram_start,ram_end=matching_buffer('ram')
        _,socket_end=matching_buffer('stock')
        head_back=min(sign*y for y in y_range(head))
        # The front ram takes half the 0.151 m stroke at peak compression.
        assert ram_start<socket_end<head_back-.151/2 and head_back<ram_end<reach, head.name
print('Checked tank clearances, smokebox, cab openings, bunker flare and both buffer pairs.')
# A transparent material alone cannot reveal the cab if the painted sheet
# behind it still spans the opening. Cast through both halves of each sash.
for sheet in fittings('Gordon','Cab side sheet'):
    for aft in (4.60,5.21):
        assert not sheet.ray_cast((-.3,aft-sheet.location.y,3.8-sheet.location.z),(1,0,0))[0]
        assert sheet.ray_cast((-.3,aft-sheet.location.y,2.7-sheet.location.z),(1,0,0))[0]
for name in ('Front spectacle plate','Rear spectacle plate'):
    sheet,=fittings('04   Cab & brasswork',name)
    for x in (-.936,.936):
        assert not sheet.ray_cast((x-sheet.location.x,-.3,3.803-sheet.location.z),(0,1,0))[0]
assert len(fittings('04   Cab & brasswork','Window  •  glazing'))==6
guards=fittings('04   Cab & brasswork','Rear window guard')
assert len(guards)==4 and all(g.location.y>2.56 and g.dimensions.z>.44 for g in guards)
for centre in (-.936,.936):
    bars=sorted(g.location.x-centre for g in guards if abs(g.location.x-centre)<.225)
    assert len(bars)==2 and np.allclose(bars,[-.075,.075])
assert len(fittings('GordonGlass','Cab side glazing'))==len(fittings('GordonGlass','Cab front glazing'))==2
print('Checked the clear openings and ten cab panes on both engines.')
def mesh_tree(objects):
    points,faces=[],[]
    graph=bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        # Check the final bevel where the palm rolls over the sill.
        obj=obj.evaluated_get(graph)
        base=len(points)
        faces.extend(tuple(base+i for i in f.vertices) for f in obj.data.polygons)
        points.extend(obj.matrix_local @ v.co for v in obj.data.vertices)
    return BVHTree.FromPolygons(points,faces)

for crew,collection,trim in [('TCrew',cab_parts,'Window  •  brass surround'),('GCrew','Gordon','Gold frame')]:
    sill=mesh_tree(fittings(collection,trim))
    sleeve=fittings(crew,'Window sleeve')
    palm,=fittings(crew,'Palm on sill')
    fingers=fittings(crew,'Resting finger')
    assert len(sleeve)==2 and len(fingers)==4
    assert not sill.overlap(mesh_tree(sleeve+[palm]+fingers+fittings(crew,'Left thumb')))
    assert min(sill.find_nearest(palm.matrix_local @ v.co)[3] for v in palm.data.vertices)<.005
    assert mesh_tree(sleeve).overlap(mesh_tree([palm]))
print('Checked both drivers for sleeve and wrist alignment and contact with the cab sills.')
gordon=fittings('Gordon','Swept front frame plate')
assert len(gordon)==2
for plate in gordon:
    # Full span of the longer, shallower sweep, including the hidden heel.
    vertices=np.array([tuple(plate.matrix_local @ v.co) for v in plate.data.vertices])
    assert np.allclose(np.ptp(vertices,axis=0),[.062,1.824,.638],atol=1e-5)
    assert np.allclose(vertices.min(axis=0)[1:],[-6.746,1.238],atol=1e-5)
saddle,=fittings('Gordon','Smokebox saddle')
saddle_y=min((saddle.matrix_local @ v.co).y for v in saddle.data.vertices)
casings=fittings('Gordon','Outside steam pipe casing')
assert len(casings)==2
for pipe in casings:
    points=np.array([tuple(pipe.matrix_local @ v.co) for v in pipe.data.vertices])
    levels=np.unique(points[:,2])
    sections=[points[points[:,2]==z] for z in levels]
    # In profile both end planes are vertical. Head-on, only the transverse
    # width changes as the sides run up into the barrel.
    for section in sections:
        ends=[section[:,1].min(),section[:,1].max()]
        assert np.allclose(ends,[saddle_y-.33,saddle_y+.33],rtol=0,atol=1e-5),pipe.name
    outer=np.array([np.abs(section[:,0]).max() for section in sections])
    inner=np.array([np.abs(section[:,0]).min() for section in sections])
    assert np.all(np.diff(outer)<0) and np.all(np.diff(inner)>0)
    assert np.all(np.hypot(sections[-1][:,0],levels[-1]-3.246)<1.218)
print('Verified vertical pipe edges in profile and inclined sides in front view.')
assert saddle_y-(-5.626)>.9, 'No clear overhang below the front of the smokebox'
front=min(fittings('Gordon','Beam'),key=lambda obj:obj.location.y)
assert abs(front.location.y+6.864)<1e-5
for part in fittings('Gordon','Lamp iron foot'):
    assert abs(part.location.y-front.location.y-.266)<1e-5
print('Verified saddle at pipe centreline and extended front beam with lamp irons.')
# Check the flanges against the entire underside of the sloped apron,
# including between vertices where the leading wheel comes closest.
bottom={}
for obj in fittings('Gordon','Swept footplate'):
    for v in obj.data.vertices:
        _,y,z=obj.matrix_local @ v.co
        bottom[y]=min(z,bottom.get(y,z))
edge=np.array(sorted(bottom.items()))
segments=np.diff(edge,axis=0)
def tyre_envelope(name):
    tyre,glb,_,_ = parts[name]
    position=glb['meshes'][tyre['mesh']]['primitives'][0]['attributes']['POSITION']
    half_width,flange,_=glb['accessors'][position]['max']
    return np.array(tyre['translation']),half_width,flange
bogie=[tyre_envelope('TyreGcarry'+str(i)) for i in range(2)]
axles=[]
for i,((_,up,forward),_,flange) in enumerate(bogie):
    axles.append(-forward)
    delta=np.array([-forward,up])-edge[:-1]
    t=np.clip((delta*segments).sum(axis=1)/(segments**2).sum(axis=1),0,1)
    clearance=np.linalg.norm(delta-segments*t[:,None],axis=1).min()-flange
    assert clearance>.03, (i,clearance)
    print('Bogie axle',i+1,'clearance to apron:',round(clearance,4))
assert abs(axles[0]-front.location.y-1.219)<1e-5
assert abs(axles[1]-axles[0]-1.429)<1e-5
frames=fittings('Gframe','Bogie frame')
assert len(frames)==2
for frame in frames:
    span=[(frame.matrix_local @ v.co).y for v in frame.data.vertices]
    assert np.allclose([min(span),max(span)],[axles[0]-.157,axles[1]+.157],atol=1e-5)
for y in axles:
    for fitting in ('Spring','Bearing','End cap'):
        assert sum(abs(o.location.y-y)<1e-5 for o in fittings('Gframe',fitting))==2
# The rear pair runs behind the cylinder jackets in profile. Check the
# rotating tyre envelope against both jackets and the first driving wheel.
jackets=fittings('Gframe','Cylinder casing')
assert len(jackets)==2
inner=min(abs((o.matrix_local @ v.co).x) for o in jackets for v in o.data.vertices)
rear,half_width,rear_flange=bogie[1]
driver,_,driver_flange=tyre_envelope('TyreGw0')
side_gap=inner-half_width
driver_gap=np.linalg.norm(driver-rear)-rear_flange-driver_flange
assert side_gap>0 and driver_gap>0
outlets=fittings('Gframe','Drain outlet')
assert len(outlets)==2
for outlet in outlets:
    points=np.array([tuple(outlet.matrix_local @ v.co) for v in outlet.data.vertices])
    assert np.abs(points[:,0]).min()>half_width
    assert points[:,1].min()<min(o.location.y for o in jackets)-.73
    assert points[:,2].max()<min(o.location.z for o in jackets)-1.087/2
print('Bogie tyre clearance to cylinder and first driver:',round(side_gap,4),round(driver_gap,4))
cheeks=fittings('Gordon','Curved tender side')
assert len(cheeks)==2
for side in cheeks:
    # Both ends must finish below the raised coal space, with a matching
    # curved cutaway on either side of the centre section.
    yz=np.array([(v.co.y+side.location.y,v.co.z+side.location.z) for v in side.data.vertices])
    assert yz[:,1].max()>4.3
    assert yz[yz[:,0]<6.3,1].max()<3.4 and yz[yz[:,0]>12.7,1].max()<3.4
barrel,=fittings('Gordon','Cylindrical boiler and firebox')
xyz=np.array([tuple(barrel.matrix_local @ v.co) for v in barrel.data.vertices])
x,y,z=xyz.T
round_surface=(y<=2.58501)|(z>=3.246-1e-5)
assert np.allclose(np.hypot(x[round_surface],z[round_surface]-3.246),1.181,atol=2e-6,rtol=0)
for station in np.unique(y[y>=3.0629]):
    select=(y==station)&(z<3.246-1e-5)
    for level in np.unique(z[select]):
        half=abs(x[select&(z==level)]).max()
        assert abs(half-1.181-.144*((3.246-level)/1.903)**2)<2e-6
bands=fittings('Gordon','Boiler band')
bead,=fittings('Gordon','Rolled firebox edge')
assert len(bands)==4
for hoop in [*bands,bead]:
    # A raked or skewed ring spans more than its material thickness in Y.
    stations=np.array([(hoop.matrix_local @ v.co).y for v in hoop.data.vertices])
    assert abs(np.ptp(stations)-(.036 if hoop==bead else .041))<2e-6,hoop.name
print('Verified constant barrel and crown radius, lower flare and four vertical hoops.')
print('Verified Gordon frame extensions, firebox edging and tender cutaways.')
def top_of(obj):
    return max((obj.matrix_local @ v.co).z for v in obj.data.vertices)
roof,=fittings('Coach','Arched roof')
cab,=fittings('Gordon','Arched roof')
vents=fittings('Coach','Roof ventilator')
assert abs(top_of(roof)-4.76)<.002
assert len(vents)==9 and top_of(roof)<min(map(top_of,vents))<=max(map(top_of,vents))<top_of(cab)
floor,=fittings('Coach','Floor')
assert abs(top_of(floor)-1.295)<.001
assert len(fittings('Coach','Bogie bolster'))==2
assert len(fittings('Coach','Wheel tread'))==8
assert len(fittings('Coach','Gangway hood'))==2
for part,windows,lights in [('Coach',13,10),('CoachDoor',1,0),('CoachSaloonDoor',1,1)]:
    assert len(fittings(part,'Bronze reveal'))==windows
    assert len(fittings(part,'Top light'))==lights
print('Checked coach roof, vents, bogies, gangways, windows and boarding floor height.')
def bottom_of(obj):
    return min((obj.matrix_local @ v.co).z for v in obj.data.vertices)

paving,=fittings('Platform','Paving')
awning,=fittings('Wayside','Canopy sheet')
sills=fittings('Wayside','Drip sill')+fittings('Wayside','Gable sill')
heads=fittings('Wayside','Stone lintel')
assert len(sills)==21 and len(heads)==17
assert min(map(bottom_of,sills))>top_of(paving)+.7
assert max(top_of(o) for o in heads if o.location.z<5)<bottom_of(awning)-.5
assert min(bottom_of(o) for o in sills if o.location.z>5)>top_of(awning)+.3
for pane in fittings('Wayside','Upper pane')+fittings('Wayside','Lower pane')+fittings('Wayside','Sash'):
    assert bottom_of(pane)>top_of(paving)+.7
    assert top_of(pane)<bottom_of(awning) or bottom_of(pane)>top_of(awning)
print('Checked all 21 station sills and the clearance between both window rows and the canopy.')
for name,facing in [('17   Annie',-1),('18   Clarabel',1)]:
    stock=bpy.data.collections[name].all_objects
    tyres=[o for o in stock if o.name.startswith('Tread')]
    assert len(tyres)==4 and len([o for o in stock if o.name.startswith('Axle.') or o.name=='Axle'])==2
    assert all(abs(min((o.matrix_local @ v.co).z for v in o.data.vertices))<.002 for o in tyres)
    panes=[o for o in stock if o.name.startswith('Toughened pane')]
    end_lights=[o for o in panes if all((o.matrix_local @ v.co).y*facing>4.9 for v in o.data.vertices)]
    assert len(panes)==26 and len(end_lights)==2
    for label in ('Painted eyelid','Coach pupil','Lash line','Smile crease'):
        assert len([o for o in stock if o.name.startswith(label)])==2
    nose,=[o for o in stock if o.name.startswith('Carved coach nose')]
    assert 5.3<max((nose.matrix_local @ v.co).y*facing for v in nose.data.vertices)<5.4
    assert not any(o.name.startswith(('Bellows','Gangway')) for o in stock)
print('Checked the branch coach wheels, painted faces, nose clearance and 26 panes per coach.')
total=0
for node, glb, doc, end in parts.values():
    obj = scene.objects['AO '+node['name']]
    assert obj.data.color_attributes.get('AO') is None
    primitive = glb['meshes'][node['mesh']]['primitives'][0]
    attr = primitive['attributes']
    coords = glb['accessors'][attr['TEXCOORD_0']]
    block = glb['bufferViews'][coords['bufferView']]
    count = coords['count']
    assert count == len(obj.data.vertices)
    packed = np.frombuffer(doc, dtype='<f4',count=count*2,offset=end+8+block['byteOffset']).reshape((-1,2))
    loops=np.empty(len(obj.data.loops),dtype='i')
    obj.data.loops.foreach_get('vertex_index',loops)
    data = np.empty(len(loops)*2,dtype='f')
    obj.data.uv_layers['AO'].uv.foreach_get('vector',data)
    data=data.reshape((-1,2))
    data[:,1]=1-data[:,1]
    assert np.allclose(data,packed[loops],atol=1e-6), node['name']
    binding=glb['materials'][primitive['material']]['occlusionTexture']
    image=glb['images'][glb['textures'][binding['index']]['source']]
    view=glb['bufferViews'][image['bufferView']]
    start=end+8+view['byteOffset']
    tex=next(n.image for n in obj.data.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
    assert tex.colorspace_settings.name=='Non-Color'
    assert tex.packed_file.data == doc[start:start+view['byteLength']],node['name']
    total+=tex.size[0]*tex.size[1]
for engine,default in [('T','grin'),('G','smug')]:
    moods=['smug','grin','doze','sour','gasp','tired']
    if engine=='T': moods.extend(['exhausted','yawn'])
    for mood in moods:
        obj=scene.objects['AO '+engine+mood]
        assert obj.hide_viewport == (mood != default)
print('Verified Blender and GLB UVs and packed maps with', total, 'texels across', len(scene.objects), 'mesh groups.')
