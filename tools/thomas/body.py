C=boiler
# Barrel, raised seams and smokebox
cyl('Rolled boiler',(0,-.045,Z0),.854,2.95,blue,Y,.018,144)
for i,y in enumerate((-1.482,-.99,-.485,.02,.568,1.121)):
    ring('Vermilion band  %02d'%(i+1),(0,y,Z0),.866,.846,.053,stripe,Y,.005,128)
cyl('Smokebox',(0,-2.085,Z0),.907,1.15,black,Y,.021,144)
ring('Smokebox  •  forward bead',(0,-2.634,Z0),.929,.883,.09,black,Y,.012,144)
ring('Smokebox  •  flange',(0,-1.56,Z0),.925,.872,.085,black,Y,.009,144)
tor('Door seal',(0,-2.686,Z0),.881,.017,dark,Y,144)
box('Smokebox saddle',(0,-2.027,1.915),(1.21,1.119,.825),black,.063)
for s in (-1,1):
    sill=[(-2.611,1.535),(-1.5,1.535),(-1.5,2.328),(-2.611,2.328)]
    slab('Saddle side'+side(s),sill,s*.58,s*.633,black,b=.024)
    box('Saddle foot'+side(s),(s*.628,-2.065,1.569),(.184,1.138,.061),graphite,.014)
    for y in (-2.47,-2.02,-1.62):
        cyl('Saddle bolt',(s*.684,y,1.611),.033,.028,gun,Z,.003,6)
    for a in arc(-.96,1.04,8):
        oval('Smokebox rivet',(s*.925*cos(a),-1.556,Z0+.925*sin(a)),(.015,.016,.015),black,16)
# Conform the foot of a fitting to the barrel, even off the centreline.
def seat(name,y,rad,base,profile,m,offset=0,n=96):
    vs=[]; fs=[]
    for j,(r,h,conform) in enumerate(profile):
        for i in range(n):
            t=i*tau/n
            x=r*cos(t)
            v=r*sin(t)
            vs.append((x,v,h+conform*(sqrt(rad**2-(offset+x)**2)-rad)))
            if j:
                a=(j-1)*n+i
                b=(j-1)*n+(i+1)%n
                fs.append((a,b,b+n,a+n))
    return geo(name,vs,fs,m,(offset,y,base),True)
seat('Chimney  •  saddle',-2.125,.907,Z0+.907,[(.341,-.014,1),(.34,.012,1),(.323,.031,1),(.291,.048,.8),(.246,.066,.38),(.23,.095,0),(.227,.118,0)],black)
turn('Chimney  •  cast flared lip',(0,-2.125,Z0+.907),[
    (.229,.078),(.23,.13),(.23,.72),(.237,.773),(.252,.80),(.276,.816),(.283,.829),(.283,.862),(.272,.88),(.247,.897),(.245,.937),(.234,.951),(.209,.952),(.198,.943),(.195,.926),(.195,.141),(.198,.078)],black,Z,128,True)
cyl('Chimney  •  bore',(0,-2.125,3.98),.202,.028,dark)
tor('Chimney  •  bead',(0,-2.125,4.657),.277,.011,graphite)
domeprofile=[(.486,-.017,1),(.488,.009,1),(.475,.021,1),(.432,.043,.95),(.41,.069,.83),(.378,.105,.35),(.368,.13,.09),(.364,.158,0),(.364,.192,0),(.364,.317,0)]
domeprofile+=[(.364*cos(t),.317+.337*sin(t),0) for t in arc(.037,pi/2-.012,40)]
dome=seat('Steam dome',-.49,.854,Z0+.854,domeprofile,blue)
bm=bmesh.new()
bm.from_mesh(dome.data)
bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(dome.data)
bm.free()
# Twin whistles. The painted pipes rise separately from the boiler.
cab_front_y=1.185
outlet=rig['thomas']['whistle']
for s in (-1,1):
    x,y,z=s*outlet['lateral'],outlet['aft'],outlet['height']
    valve=z-.23
    seat('Whistle stem'+side(s),y,.854,Z0+.854,[
        (.074,-.008,1),(.074,.007,1),(.07,.012,1),(.065,.016,1),
        (.064,.024,1),(.064,valve-(Z0+.854),0)],blue,x,24)
    # A square plug faces forward. The operating rod leads back into the cab.
    turn('Brass whistle valve'+side(s),(x,y,valve),[
        (.069,-.101),(.073,-.097),(.073,.092),(.072,.096),(.067,.10)],brass,Y,28)
    box('Brass whistle plug',(x,y-.106,valve),(.022,.023,.022),brass,.002,n=1)
    cyl('Brass whistle gland',(x,y+.12,valve),.031,.052,brass,Y,.002,6)
    link('Brass whistle rod',(x,y+.14,valve),(x,cab_front_y,valve),.012,brass,N=10)
    # Rounded cup, recessed throat and domed bell turned about the steam outlet.
    turn('Brass whistle bell'+side(s),(x,y,z),[
        (.052,-.192),(.052,-.126),(.054,-.114),(.065,-.099),(.074,-.081),
        (.079,-.062),(.08,-.045),(.08,-.018),(.078,-.016),(.054,-.016),
        (.051,-.013),(.051,.013),(.054,.016),(.078,.016),(.08,.018),
        (.08,.153),(.079,.17),(.074,.19),(.064,.21),(.049,.228),
        (.032,.241),(.015,.248)],brass,Z,32)
    cyl('Brass whistle nut',(x,y,z+.254),.021,.021,brass,Z,.0015,6)
    cyl('Brass whistle pin',(x,y,z+.274),.011,.03,brass,Z,.003,12)
C=tanks
# The main cab light sets the centreline of the whole entrance, from
# the tank and bunker edges down to the two steps on the running board.
rear_extension=.4
cab_back_y=2.522+rear_extension
opening_front,opening_back=1.698,cab_back_y-.117
door_mid=(opening_front+opening_back)/2
door_front,door_back=door_mid-.25,door_mid+.25
def numeral(s,y,z,scale):
    # Hand drawn engine number with a mitred red outline.
    pts=[(-.237,-.5),(.236,-.5),(.236,-.362),(.117,-.362),(.117,.5),(-.038,.5),(-.24,.386),(-.24,.211),(-.091,.275),(-.091,-.362),(-.237,-.362)]
    for ext,mat,depth,label in [(.035,maroon,1.420,'Red outline'),(0,sun,1.430,'Yellow numeral')]:
        poly=[]
        for i,pt in enumerate(pts):
            q=Vector(pt)
            a=(q-Vector(pts[i-1])).normalized()
            b=(Vector(pts[(i+1)%len(pts)])-q).normalized()
            d=Vector((a.y+b.y,-a.x-b.x))*ext/(1+a.dot(b))
            u,v=q+d
            poly.append((y+s*u*scale*.9,z+v*scale))
        slab('No. 1  •  '+label+side(s),poly,s*depth,s*(depth+.010),mat,b=.003)
for s in (-1,1):
    shape=[(-1.931,2.266),(-.953,2.266),(-.953,1.558),(door_front,1.558),(door_front,3.226),(-1.931,3.226)]
    tank=slab('Side tank'+side(s),shape,s*.521,s*1.418,blue,b=.034)
    # Behind the cab front only the outside sheet continues to the door.
    # Leave space for the crew's knees and footrests inside the cab.
    recess=box('Footwell tool',(.75*s,1.7,2.35),(1.08,.994,2),black)
    cut=tank.modifiers.new('Cab footwell','BOOLEAN')
    cut.object=recess
    cut.operation='DIFFERENCE'
    tank.modifiers.move(len(tank.modifiers)-1,0)
    bpy.context.view_layer.objects.active=tank
    bpy.context.view_layer.update()
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(recess,do_unlink=True)
    box('Tank foot'+side(s),(.982*s,(door_front-.958)/2,1.555),(.918,door_front+.944,.074),shade,.016)
    box('Tank  •  top seam'+side(s),(.985*s,-.343,3.224),(.848,3.136,.034),blue,.014)
    lining_end=door_front-.114
    border=[(-1.825,2.385),(-.84,2.385),(-.84,1.692),(lining_end,1.692),(lining_end,3.102),(-1.825,3.102)]
    pathstrip('Tank lining'+side(s),border,.052,stripe,0,1.424*s)
    numeral(s,(lining_end-.882)/2,2.396,.873)
    # Filler hatches with hinge and handle
    x=s*1.107
    y=-1.145
    cyl('Water filler neck'+side(s),(x,y,3.265),.224,.073,blue,Z,.012)
    cyl('Filler seal'+side(s),(x,y,3.304),.229,.02,shade,Z,.003)
    cyl('Tank lid'+side(s),(x,y,3.329),.242,.046,blue,Z,.013)
    wire('Tank lid handle'+side(s),[(x,y-.084,3.342),(x,y-.084,3.389),(x,y+.084,3.389),(x,y+.084,3.342)],.015,gun)
    cyl('Water filler hinge',(x,y+.229,3.323),.03,.168,blue,X,.004)
    # Front wheel splashers
    cy=rig['thomas']['axles'][0]
    def guard(radius,height):
        return [(cy+radius*cos(a),1.531+height*sin(a)) for a in arc(0,pi,72)]
    guardbody=slab('Leading splasher'+side(s),guard(.735,.636),s*.739,s*1.424,blue,b=.016)
    for f in guardbody.data.polygons:
        if abs(f.normal.x)<.12 and f.normal.z>.0:f.use_smooth=True
    line=[(cy+.59*cos(a),1.537+.508*sin(a)) for a in arc(.238,pi-.238,64)]
    pathstrip('Splasher lining'+side(s),line,.047,stripe,0,s*1.431)
    for i in range(10):
        oval('Tank rivet',(s*1.416,-1.74+.37*i,3.173),(.012,.017,.017),blue,16)
    for i in range(7):
        oval('Tank foot rivet',(s*1.416,-.75+.39*i,1.617),(.012,.017,.017),blue,16)
