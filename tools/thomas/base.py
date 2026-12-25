"""Palette, geometry helpers and assembly roots for the Thomas model."""
import bpy, bmesh, sys, os, math, random
from math import sin, cos, pi, tau, exp, sqrt, atan2, radians
from mathutils import Vector, Matrix, Euler, Quaternion
from pathlib import Path
source=here / 'thomas'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Thomas   /   North Western Railway'
bpy.context.preferences.filepaths.save_version=0
def collection(name,parent=None):
    c=bpy.data.collections.new(name)
    (parent or sc.collection).children.link(c)
    return c
train=collection('01   Thomas  •  No. 1')
face=collection('01   Face & expression',train)
boiler=collection('02   Boiler & smokebox',train)
tanks=collection('03   Water tanks & livery',train)
cab=collection('04   Cab & brasswork',train)
bunker=collection('05   Coal bunker',train)
foot=collection('06   Running board & frame',train)
buffer=collection('07   Buffers, lamps & couplings',train)
wheels=collection('08   Driving wheels',train)
rods=collection('09   Coupling rods & brakes',train)
rail=collection('02   Display track')
studio=collection('03   Studio')
def linear(x):
    return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
def rgb(h):
    return tuple(linear(int(h[j:j+2],16)/255) for j in (0,2,4))+(1.,)
def paint(title,h,rough=.35,metal=.0,coat=.0,spec=.38,emit=0):
    m=bpy.data.materials.new(title)
    m.use_nodes=True
    v=rgb(h)
    m.diffuse_color=v
    m.metallic=metal
    m.roughness=rough
    b=m.node_tree.nodes.get('Principled BSDF')
    for key,val in [('Base Color',v),('Roughness',rough),('Metallic',metal),('Specular IOR Level',spec),('Coat Weight',coat),('Coat Roughness',.21),('Emission Color',v),('Emission Strength',emit)]:
        b.inputs[key].default_value=val
    return m
def enamel(name,col):
    return paint(name,col,.29,.12,.19,.33)
blue=enamel('01  •  NWR blue','047BCB')
rimblue=enamel('02  •  Wheel blue','127BBC')
shade=enamel('03  •  Prussian blue','114870')
stripe=enamel('04  •  Vermilion lining','F52A22')
red=enamel('05  •  Signal red','D91A14')
maroon=paint('06  •  Lettering keyline','BC1311',.34)
sun=paint('07  •  Chrome yellow','FFDA32',.31,.04,.12)
ivory=paint('08  •  Porcelain white','F6F4E9',.33,.06,.12)
black=paint('09  •  Stove black','151921',.32,.32,.11)
graphite=paint('10  •  Graphite','262932',.395,.35)
rubber=paint('11  •  India rubber','13151C',.53)
dark=paint('12  •  Deep shadow','080A10',.6,0,0,.17)
steel=paint('13  •  Burnished steel','AFBCC5',.25,.84)
gun=paint('14  •  Gunmetal','4A535E',.32,.74)
brass=paint('15  •  Brass','F5B640',.245,.77,.13)
gold=paint('16  •  Spectacle rims','FFC529',.28,.47,.12)
copper=paint('17  •  Copper','C96A33',.315,.73)
glass=paint('18  •  Smoked glass','1B3649',.13,.37,.38)
lens=paint('19  •  Warm lamp glass','FFD384',.15,.22,.38,.42,1.25)
ruby=paint('20  •  Tail light','EE1408',.15,.3,.4,.4,.42)
skin=paint('21  •  Silver grey face','BEC0C1',.398,.0,.0,.41)
white=paint('22  •  Eye whites','F9F9F4',.27,0,.07,.29)
pupil=paint('23  •  Polished pupils','07070D',.19,.02,.08,.2)
brow=paint('24  •  Eyebrows','211B21',.59,0,0,.13)
mouth=paint('25  •  Smile recess','452F2F',.64,0,0,.15)
tooth=paint('26  •  Smile enamel','FFFDF4',.38,0,0,.26,.12)
lightdot=paint('27  •  Catchlight','FFFFFF',.15,.1,0,.3,1.15)

root=None
def put(name,data,loc=(0,0,0),rot=None,parent=None):
    o=bpy.data.objects.new(name,data)
    C.objects.link(o)
    o.location=loc
    if isinstance(rot,Quaternion):
        o.rotation_mode='QUATERNION'
        o.rotation_quaternion=rot
    elif rot is not None:
        o.rotation_euler=rot
    if C!=studio and C!=rail:
        o.parent=parent or root
    return o
C=train
root=put('THOMAS  |  Move whole engine',None)
root.empty_display_type='CIRCLE'
root.empty_display_size=.6
root['Model']='Thomas the Tank Engine | North Western Railway No. 1'
root['Orientation']='Front is -Y. Rail head at Z = 0.'
def geo(name,vs,fs,m,loc=(0,0,0),smooth=False,fix=False):
    me=bpy.data.meshes.new(name)
    me.from_pydata(vs,[],fs)
    if fix:
        bm=bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(me)
        bm.free()
    me.update()
    if m: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return put(name,me,loc)
def bevel(o,b,n=3,angle=.48):
    if b:
        mod=o.modifiers.new('Softened edges','BEVEL')
        mod.width=b
        mod.segments=n
        mod.limit_method='ANGLE'
        mod.angle_limit=angle
        mod.harden_normals=True
        mod.use_clamp_overlap=True
        norm=o.modifiers.new('Face normals','WEIGHTED_NORMAL')
        norm.keep_sharp=True
        norm.weight=45
    return o
cache={}
def std(name,key,loc,rot,m,b,creator,sm=False,n=3):
    key=(key,m)
    if key not in cache:
        bm=bmesh.new()
        creator(bm)
        if sm:
            for f in bm.faces:
                f.smooth=sm==True or len(f.verts)<=4
        me=bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        me.update()
        cache[key]=me
    return bevel(put(name,cache[key],loc,rot),b,n)
def box(name,p,d,m,b=0,rot=None,n=3):
    return std(name,('box',*d),p,rot,m,b,lambda bm:bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal(Vector((*d,1)))),False,n)
X=(0,pi/2,0)
Y=(pi/2,0,0)
Z=(0,0,0)
def cyl(name,p,r,length,m,axis=Z,b=.0,N=64):
    return std(name,('cyl',r,length,N),p,axis,m,b,lambda bm:bmesh.ops.create_cone(bm,cap_ends=True,segments=N,radius1=r,radius2=r,depth=length),'sides' if N>10 else False)
def link(name,p1,p2,r,m,b=0,N=24):
    a,d=Vector(p1),Vector(p2)-Vector(p1)
    return cyl(name,a+d*.5,r,d.length,m,d.to_track_quat('Z','Y'),b,N)
def oval(name,p,rs,m,N=32,rot=None):
    return std(name,('oval',*rs,N),p,rot,m,0,lambda bm:bmesh.ops.create_uvsphere(bm,u_segments=N,v_segments=N//2,radius=1,matrix=Matrix.Diagonal(Vector((*rs,1)))),True)
def sph(name,p,r,m,N=32):
    return oval(name,p,(r,r,r),m,N)
def turn(name,p,profile,m,axis=Z,N=96,closed=False,smooth=True):
    # Radial profile runs bottom to top along local z.
    vs=[(r*cos(t*tau/N),r*sin(t*tau/N),z) for r,z in profile for t in range(N)]
    q=len(profile)
    fs=[(j*N+i,j*N+(i+1)%N,((j+1)%q)*N+(i+1)%N,((j+1)%q)*N+i) for j in range(q if closed else q-1) for i in range(N)]
    if not closed: fs+=[list(reversed(range(N))),list(range((q-1)*N,q*N))]
    o=geo(name,vs,fs,m,p,smooth)
    if not closed:
        for i in (-1,-2):o.data.polygons[i].use_smooth=False
    o.rotation_euler=axis
    return o
def tor(name,p,R,r,m,axis=Z,N=64,n=12):
    return turn(name,p,[(R+r*cos(i*tau/n),r*sin(i*tau/n)) for i in range(n)],m,axis,N,True)
def ring(name,p,R,r,w,m,axis=Z,b=0,N=96):
    o=turn(name,p,[(R,-w/2),(R,w/2),(r,w/2),(r,-w/2)],m,axis,N,True)
    for i,f in enumerate(o.data.polygons):
        if (i//N)%2:f.use_smooth=False
    return bevel(o,b)
def wire(name,pts,r,m,loop=False,curved=False,res=4):
    cu=bpy.data.curves.new(name,'CURVE')
    cu.dimensions='3D'
    cu.bevel_depth=r
    cu.bevel_resolution=res
    cu.resolution_u=12
    cu.use_fill_caps=True
    sp=cu.splines.new('BEZIER' if curved else 'POLY')
    if curved:
        sp.bezier_points.add(len(pts)-1)
        for k,pos in zip(sp.bezier_points,pts):
            k.co=pos
            k.handle_left_type=k.handle_right_type='AUTO'
    else:
        sp.points.add(len(pts)-1)
        for k,pos in zip(sp.points,pts):k.co=(*pos,1)
    sp.use_cyclic_u=loop
    cu.materials.append(m)
    return put(name,cu)
def slab(name,coords,start,end,m,dim=0,b=0):
    # X extrudes a YZ outline, Y an XZ outline and Z an XY outline.
    vs=[]
    for depth in (start,end):
        for u,v in coords:
            a=[u,v]
            a.insert(dim,depth)
            vs.append(a)
    k=len(coords)
    fs=[list(reversed(range(k))),list(range(k,2*k))]
    fs.extend((i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k))
    o=geo(name,vs,fs,m,fix=True)
    mid=sum((Vector(v) for v in vs),Vector())/len(vs)
    o.data.transform(Matrix.Translation(-mid))
    o.location=mid
    return bevel(o,b)
def pathstrip(name,pts,width,m,axis,depth):
    # Flat, mitred lining along a closed polygon.
    vs=[]
    for i,P in enumerate(pts):
        p=Vector(P)
        a=(p-Vector(pts[i-1])).normalized()
        b=(Vector(pts[(i+1)%len(pts)])-p).normalized()
        d=Vector((a.y+b.y,-a.x-b.x))*(width/2)/(1+a.dot(b))
        for pt in (p+d,p-d):
            xyz=list(pt)
            xyz.insert(axis,depth)
            vs.append(xyz)
    n=len(vs)
    fs=[(k,(k+2)%n,(k+3)%n,k+1) for k in range(0,n,2)]
    o=geo(name,vs,fs,m)
    mod=o.modifiers.new('Enamel','SOLIDIFY')
    mod.thickness=.005
    mod.offset=0
    return o
def arc(a,b,n=32):
    return [a+(b-a)*i/n for i in range(n+1)]
def side(s):
    return '   R' if s>0 else '   L'

def include(module):
    p=source/(module+'.py')
    exec(compile(p.read_text(encoding='utf-8-sig'),str(p),'exec'),globals())
