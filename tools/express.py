"""No. 4 and coal tender. Rail at Z=0, forward is -Y."""
azure=enamel('Express blue','257FCA')
claret=enamel('Coach lake','8A2131')
lake=paint('Raised panels','B43633')
cream=paint('Coach ivory','F9DFAD')
slate=paint('Roof grey','495260')
def label(txt,p,size,m,s=1,extrude=.003,edge=0):
    data=bpy.data.curves.new(txt,'FONT')
    data.body=txt
    data.align_x=data.align_y='CENTER'
    data.size=size
    data.extrude=extrude
    data.offset=edge
    data.materials.append(m)
    return put(txt,data,p,(pi/2,0,pi/2*s))
def beams(y,s,front=False):
    global C
    fixed=C
    if not front:
        group('TenderBuffer' if y>10 else 'CoachFrontBuffer' if s<0 else 'CoachRearBuffer')
        moving=C
        C=fixed
    box('Beam',(0,y,.975),(3.16,.19,.552),red if front else graphite,.022)
    for x in (-1.04,1.04):
        if front:
            cyl('Socket',(x,y+s*.168,.962),.166,.218,red,Y,.016)
            # Straight bearing faces and four independent corner radii.
            outline=[]
            for corner,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                for a in arc(corner*pi/2,(corner+1)*pi/2,8):
                    outline.append((x+u*.247+.108*cos(a),.962+v*.108+.108*sin(a)))
            slab('Rectangular buffer head',outline,y+s*.262,y+s*.361,black,1,.018)
        else:
            cyl('Socket',(x,y+s*.134,.962),.146,.121,gun,Y,.01,24)
            cyl('Packing ring',(x,y+s*.188,.962),.127,.036,graphite,Y,.006,24)
            C=moving
            cyl('Polished ram',(x,y+s*.23,.962),.087,.199,steel,Y,.005,20)
            reach=.37 if y>10 else .375
            cyl('Buffer head',(x,y+s*(reach-.0375),.962),.204,.075,graphite,Y,.014,32)
            C=fixed
        for z in (.772,1.186):
            cyl('Rivet',(x*.73,y+s*.105,z),.033,.026,gun,Y,0,6)
    box('Draw hook',(0,y+s*.197,.933),(.116,.38,.16),black,.015)
    wire('Link',[(.113*cos(a),y+s*.316,.776+.191*sin(a)) for a in arc(0,tau,22)],.034,gun)
def archroof(y,w,l,z,rise,m):
    profile=[(x,z-rise*(x/w)**2) for x in arc(-w,w,28)]
    slab('Arched roof',profile+[(x,h-.109) for x,h in reversed(profile)],y-l/2,y+l/2,m,1,.014)
start('02   Gordon • No. 4',(-3,0,0))
group('Gordon')
# Use the beam as the datum for all the front fittings. Lengthening the
# foredeck must leave the leading axle, cylinders and smokebox in place.
beam_y=-6.864
beams(beam_y,-1,True)
wire('Vacuum hose',[(x,beam_y+dy,z) for x,dy,z in [
    (-.354,.156,1.284),(-.356,.045,1.537),(-.384,-.170,1.554),
    (-.407,-.268,1.208),(-.286,-.262,.732),(-.183,-.194,.57)]],.045,black,curved=True)
cyl('Vacuum pipe socket',(-.354,beam_y+.156,1.272),.085,.076,gun,Z,.009)
link('Coupler',(-.211,beam_y-.216,.615),(-.145,beam_y-.173,.521),.071,gun,.006)
box('Main frame',(0,.464,1.104),(1.72,11.266,.91),black,.053)
toe=beam_y+.66
apron=[(beam_y-.076,1.25)]+[(toe+(-5.02-toe)*t,1.25+.566*t*t*(3-2*t)) for t in arc(0,1,28)]
profile=apron+[(3.61,1.816),(4.13,1.388),(5.84,1.388)]
for d,h,m in ((0,.074,ivory),(-.074,.146,red)):
    slab('Swept footplate',[(y,z+d) for y,z in profile]+[(y,z+d-h) for y,z in reversed(profile)],-1.583,1.583,m,b=.015)
# The front of the saddle is in line with the pipe centres. Its top follows
# the underside of the smokebox, leaving the forward barrel clear of the deck.
zc=3.246
smokebox_radius=1.218
pipe_y=-4.688
saddle=[(-.856,1.8),(.856,1.8)]
saddle.extend((x,zc-sqrt(smokebox_radius**2-x*x)+.028) for x in arc(.856,-.856,48))
slab('Smokebox saddle',saddle,pipe_y,-3.465,black,1,.014)

def steam_case(s):
    # Keep both ends at fixed stations along the track. Only the transverse
    # section narrows as the jacket rises into the cylindrical smokebox.
    verts=[]; faces=[]; count=48
    half_depth=.33
    for j,z in enumerate(arc(1.728,3.06,12)):
        rise=z-1.816
        outer=1.422-.216*rise
        inner=.554+.424*rise
        for i in range(count):
            a=tau*i/count
            # Rounded shoulders give the cover a soft return at each end.
            u=cos(a)
            v=sin(a)*sqrt(1+.85*u*u)
            x=inner+(outer-inner)*(.5+.5*u)
            verts.append((s*x,pipe_y+half_depth*v,z))
            if j:
                k=j*count+i
                l=j*count+(i+1)%count
                faces.append((k-count,l-count,l,k))
    faces.extend([tuple(reversed(range(count))),tuple(range(len(verts)-count,len(verts)))])
    casing=geo('Outside steam pipe casing',verts,faces,azure,smooth=True,fix=True)
    for face in casing.data.polygons:
        if len(face.vertices)==count: face.use_smooth=False

for s in (-1,1):
    steam_case(s)
    # Upright frame extensions, with a much longer sweep than Thomas's.
    # The upper edge rises in a quarter ellipse. The underside runs into
    # the white apron so the plate shows its full profile from alongside.
    tip=beam_y+.118
    plate=[(tip,1.238),(tip,1.296)]
    plate.extend([(-5.802+(tip+5.802)*cos(a),1.296+.58*sin(a)) for a in arc(0,pi/2,24)[1:]])
    plate.extend([(-5.802+.88*t,1.876-.071*t*t*(3-2*t)) for t in arc(0,1,16)[1:]])
    plate.extend([(y,z-.012) for y,z in reversed(apron[1:])])
    slab('Swept front frame plate'+side(s),plate,s*.482,s*.544,black,b=.008)
    girder=[(beam_y+.087,.80),(toe,.91),(-5.58,1.168),(-5.074,1.217),(-5.074,1.629)]
    girder.extend([(y,z-.205) for y,z in reversed(apron[1:-2])])
    girder.append((beam_y+.087,1.045))
    slab('Front frame bearer'+side(s),girder,s*.624,s*.757,graphite,b=.012)
    cyl('Lamp iron foot',(s*1.217,beam_y+.266,1.273),.064,.047,gun,Z,.006)
    box('Lamp iron',(s*1.219,beam_y+.266,1.412),(.05,.057,.342),black)
    for y in (-1.999,.201,2.401):
        arcpts=[(y+.893*cos(t),1.812+.651*sin(t)) for t in arc(0,pi,32)]
        slab('Splasher',arcpts,.583*s,1.274*s,azure,b=.015)
        line=[(y+.729*cos(t),1.815+.507*sin(t)) for t in arc(.213,pi-.213,32)]
        pathstrip('Lining',line,.041,stripe,0,1.288*s)
cyl('Smokebox',(0,-4.53,zc),smokebox_radius,2.192,black,Y,.021,96)
ring('Rim',(0,-5.604,zc),1.236,1.165,.118,black,Y,.016)
# Both crowns use the same circular section and axis. Every section lies
# in one vertical plane (constant Y). Only the lower half changes shape.
boiler_radius=1.181
crown=zc+boiler_radius
def firebox():
    n=96
    def section(y,amount):
        # The base disappears into the running plate, including its step.
        step=max(0,min(1,(y-3.61)/.52))
        depth=zc-(1.771-.428*step)
        points=[]
        for i in range(n):
            a=i*tau/n
            x,z=boiler_radius*sin(a),zc+boiler_radius*cos(a)
            t=min(i,n-i)
            if t>24 and amount:
                # A quadratic starts tangent to the circular crown at the
                # spring line. Width does not depend on the lengthwise station.
                drop=depth*min(1,(t-24)/15)
                width=boiler_radius+.144*(drop/1.903)**2
                side=width*min(1,(48-t)/9)*(1 if i<=48 else -1)
                x+=(side-x)*amount
                z+=(zc-drop-z)*amount
            points.append(Vector((x,y,z)))
        return points
    def skin(rows,wrap=False):
        m=len(rows)
        return [(i*n+j,i*n+(j+1)%n,((i+1)%m)*n+(j+1)%n,((i+1)%m)*n+j)
                for i in range(m if wrap else m-1) for j in range(n)]

    # Retain a true cylinder past the last hoop. Round the underside into
    # the firebox behind the hoop, hidden in part by the rear splasher.
    rows=[section(-3.51,0),section(2.585,0)]
    rows.extend(section(2.585+.478*t,t*t*(3-2*t)) for t in arc(0,1,12)[1:])
    rows.extend(section(y,1) for y in (3.61,4.13,4.21))
    vs=[v for row in rows for v in row]
    faces=skin(rows)
    faces.extend((tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))))
    body=geo('Cylindrical boiler and firebox',vs,faces,azure,smooth=True,fix=True)
    for f in body.data.polygons:
        if len(f.vertices)>4: f.use_smooth=False

    # The casing bead also sits square to the axis, hugging the flare.
    rim=section(3.355,1)
    normals=[]
    for i in range(n):
        t=rim[(i+1)%n]-rim[i-1]
        normals.append(Vector((-t.z,0,t.x)).normalized())
    profile=[(-.018,-.007),(-.018,.008),(-.012,.016),(.012,.016),(.018,.008),(.018,-.007)]
    vs=[v+Vector((0,dy,0))+normal*lift for dy,lift in profile
        for v,normal in zip(rim,normals)]
    geo('Rolled firebox edge',vs,skin(profile,True),paint('Boiler edging','71AEE3',.31,.38),smooth=True,fix=True)
firebox()
for y in (-3.421,-1.64,.32,2.284):
    ring('Boiler band',(0,y,zc),boiler_radius+.013,boiler_radius-.017,.041,stripe,Y,.003,96)
for s in (-1,1):
    link('Boiler handrail',(s*.944,-5.254,4.185),(s*.944,3.032,4.185),.021,gun)
    for y in (-5.222,-3.28,-1.316,.614,3.008):
        link('Stanchion',(s*.813,y,4.054),(s*.944,y,4.185),.027,steel)
        sph('Handrail knob',(s*.944,y,4.185),.046,steel,16)
turn('Chimney',(0,-4.85,4.403),[(.442,0),(.433,.061),(.332,.114),(.312,.248),(.352,.292),(.387,.318),(.387,.393),(.348,.435),(.324,.468),(.308,.502),(.263,.508),(.251,.09)],black,Z,48,True)
turn('Dome',(0,-.498,4.337),[(.571,0),(.563,.072),(.456,.124),(.423,.333),(.389,.411),(.282,.461),(.121,.478)],azure,Z,48)
boiler_collection=C
group('GWhistle')
whistle_base=crown-.006
turn('Whistle',(0,3.192,whistle_base),[(.089,0),(.089,.043),(.06,.053),(.046,.124),
    (.072,.144),(.072,.165),(.049,.172),(.049,.198),(.071,.21),(.071,.392),
    (.065,.413),(.03,.424),(.024,.457),(.013,.462)],polished_brass,Z,36)
tor('Whistle bell rim',(0,3.192,whistle_base+.216),.071,.006,polished_brass)
for y in (2.624,2.829):
    turn('Safety valve',(0,y,whistle_base),[(.102,0),(.102,.035),(.064,.046),(.064,.088),
        (.081,.096),(.081,.185),(.074,.21),(.053,.22)],polished_brass,Z,32)
C=boiler_collection
cyl('Whistle slot',(0,3.192,whistle_base+.184),.055,.031,graphite,Z,0,20)
# The front sheet must meet the underside of the roof across the whole arch.
outline=[(-1.48,1.386),(1.48,1.386)]+[(x,4.966-.325*(x/1.49)**2) for x in arc(1.48,-1.48,32)]
cab_front=4.143
spectacle=slab('Spectacle plate',outline,cab_front,cab_front+.129,azure,1,.016)
archroof(5.013,1.613,2.037,5.04,.387,black)
# The 1984 cab lights have vertical ends. Their top edges follow the roof
# and their lower edges rise more steeply on the boiler side.
def cab_light(s):
    profile=[]
    for x in arc(.825,1.343,10):
        profile.append((s*x,4.817-.382*(x/1.49)**2))
    profile.extend([(s*1.343,4.112),(s*.825,4.482)])
    cutter=slab('Window cutter',profile,cab_front-.2,cab_front+.26,black,1)
    window=spectacle.modifiers.new('Cab light','BOOLEAN')
    window.operation='DIFFERENCE'
    window.object=cutter
    bpy.context.view_layer.objects.active=spectacle
    bpy.context.view_layer.update()
    bpy.ops.object.modifier_apply(modifier=window.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    wire('Brass window surround',[(x,cab_front-.018,h) for x,h in profile],.022,brass,loop=True)
    wire('Recessed seal',[(x,cab_front+.023,h) for x,h in profile],.015,graphite,loop=True)
    return profile
lights=[cab_light(s) for s in (-1,1)]
cab_lining(spectacle,1,-1)
box('Firebox backhead',(0,4.313,2.372),(1.593,.146,1.947),graphite,.055)
ring('Firehole surround',(0,4.405,2.289),.333,.245,.096,gun,Y,.015)
cyl('Firing door',(0,4.424,2.289),.26,.084,black,Y,.02)
cab_collection=C
group('GordonGlass')
cab_glass=C
for profile in lights:
    geo('Cab front glazing',[(x,cab_front+.049,h) for x,h in profile],
        [list(range(len(profile))) if profile[0][0]<0 else list(reversed(range(len(profile))))],glass)
C=cab_collection
for s in (-1,1):
    # Keep the forward light glazed. The rear sash is slid open for the crew.
    sheet=box('Cab side sheet',(s*1.406,4.989,3.018),(.17,1.68,3.266),azure,.019)
    sheet.data=sheet.data.copy()
    cutter=box('Side opening',(s*1.406,4.905,3.796),(.5,1.218,1.018),black)
    cut=sheet.modifiers.new('Open cab window','BOOLEAN')
    cut.object=cutter
    cut.operation='DIFFERENCE'
    sheet.modifiers.move(len(sheet.modifiers)-1,0)
    bpy.context.view_layer.objects.active=sheet
    bpy.context.view_layer.update()
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    cab_lining(sheet,0,s)
    for sign in (-1,1):
        box('Gold frame',(s*1.503,4.905+sign*.618,3.796),(.052,.04,1.071),gold,.007)
        box('Gold frame',(s*1.504,4.905,3.796+sign*.519),(.058,1.207,.04),gold,.007)
    cyl('Window divider',(s*1.508,4.905,3.796),.023,1.016,brass)
    C=cab_glass
    geo('Cab side glazing',[(s*1.497,y,z) for y,z in
        [(4.301,3.29),(4.906,3.29),(4.906,4.302),(4.301,4.302)]],
        [[0,1,2,3] if s>0 else [3,2,1,0]],glass)
    C=cab_collection
    box('Driver seat base',(s*1.117,5.395,2.025),(.328,.302,1.32),shade,.025)
    box('Driver seat cushion',(s*1.117,5.395,2.661),(.397,.364,.106),rubber,.037)
    cyl('Cab control',(s*.591,4.704,2.209),.036,1.723,graphite,Z,.008,12)
    link('Cab control grip',(s*.59,4.71,3.044),(s*.71,5.061,2.96),.037,brass,.012,12)
    pathstrip('Keyline',[(4.233,1.542),(5.71,1.542),(5.71,3.136),(4.233,3.136)],.042,stripe,0,s*1.498)
    wire('Cab grab rail',[(s*1.475,5.755,1.605),(s*1.55,5.755,1.605),
          (s*1.55,5.755,3.728),(s*1.475,5.755,3.728)],.024,steel)
    for z in (.58,.901,1.214):
        box('Step',(s*1.443,5.25,z),(.273,.61,.082),black)
# Six-wheel tender. No. 4 on both sides.
box('Tender chassis',(0,9.408,1.03),(2.65,7.322,.586),black,.047)
box('Tender running plate',(0,9.441,1.278),(3.057,7.006,.169),graphite,.014)
box('Water tank',(0,9.469,2.273),(2.737,6.852,1.891),azure,.041)
# The coal space rises above the tank between two inward-curving ends.
# Keep the sides thin so the open upper corners show the black bunker.
def tender_profile(inset):
    a=6.015+inset
    b=12.905-inset
    low=1.331+inset
    high=4.345-inset
    base=3.276-inset
    front=[(a+(1.136-.46*inset)*sin(t),base+(high-base-.115)*(1-cos(t)))
           for t in arc(0,pi/2,24)]
    rear=[(b-(.874-.46*inset)*sin(t),base+.036+(high-base-.151)*(1-cos(t)))
          for t in arc(0,pi/2,24)]
    return [(a,low),*front,(front[-1][0],high),(rear[-1][0],high),*reversed(rear),(b,low)]
box('Coal bunker',(0,9.569,3.682),(2.648,4.884,1.107),graphite,.064)
box('Tender front hopper',(0,6.697,3.63),(2.415,.976,.941),black,.075)
box('Water filling shelf',(0,12.436,3.216),(2.746,.889,.086),azure,.026)
cyl('Water cap flange',(0,12.493,3.282),.342,.073,graphite,Z,.013)
cyl('Tank cap',(0,12.493,3.342),.294,.078,azure,Z,.012)
for s in (-1,1):
    slab('Curved tender side',tender_profile(0),s*1.336,s*1.453,azure,b=.016)
    pathstrip('Shaped tender lining',tender_profile(.143),.044,stripe,0,s*1.46)
    label('4',(s*1.47,9.563,2.809),1.185,maroon,s,.005,.041)
    label('4',(s*1.488,9.563,2.809),1.185,sun,s,.005,.011)
    wire('Tender grab rail',[(s*1.433,6.065,1.522),(s*1.52,6.065,1.522),
          (s*1.52,6.065,3.217),(s*1.433,6.065,3.217)],.022,steel)
    for z in (.628,.972):
        box('Tender step',(s*1.418,6.175,z),(.281,.441,.08),azure,.015)
    for y in (7.268,9.48,11.7):
        box('Tender spring',(s*1.323,y,.967),(.118,1.302,.137),black,.029)
        box('Axlebox',(s*1.345,y,.698),(.206,.411,.436),graphite,.032)
        cyl('Axlebox cover',(s*1.462,y,.685),.137,.083,gun,X,.015,20)
beams(13.055,1)
for i in range(165):
    x=random.uniform(-1.134,1.134)
    y=random.uniform(7.325,11.813)
    rock=std('Coal',('lump',i%3),(x,y,4.288+.325*(1-x*x*.704)*sin((y-7.15)*.64)),(0,random.random()*pi,random.random()*pi),random.choice(coals),0,lambda bm:bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1))
    rock.scale=(.318,.334,.204)
detail('motion')
detail('gordon')
gordon_faces(1.183,-5.651,zc)
