C=cab
# Through the glass, the paint on the inside of a cab sheet is visible.
# Keep both colours on the same mesh, including the bevel around the opening.
def cab_lining(sheet,axis,outward):
    tint=sheet.data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    inside=rgb('233341')
    outside=sheet.data.materials[0].diffuse_color
    for v in sheet.data.vertices:
        tint.data[v.index].color=outside if v.co[axis]*outward>0 else inside

crew_aft=2.19
# Arched spectacle plates and round portholes.
def roof(x):
    return 4.528-.291*(x/1.53)**2
for s in (-1,1):
    y=cab_front_y if s==-1 else cab_back_y
    outline=[(-1.414,1.545),(1.414,1.545)]+[(x,roof(x)) for x in arc(1.414,-1.414,64)]
    wall=slab('Front spectacle plate' if s==-1 else 'Rear spectacle plate',outline,y-.055,y+.055,blue,1,.014)
    for k in (-1,1):
        x=.936*k
        z=3.803
        cutter=cyl('Porthole tool',(x,y,z),.239,.4,dark,Y,0,72)
        hole=wall.modifiers.new('Circular window','BOOLEAN')
        hole.object=cutter
        hole.operation='DIFFERENCE'
        hole.solver='EXACT'
        wall.modifiers.move(len(wall.modifiers)-1,0)
        bpy.context.view_layer.objects.active=wall
        bpy.ops.object.modifier_apply(modifier=hole.name)
        bpy.data.objects.remove(cutter,do_unlink=True)
        ring('Window  •  gold rim',(x,y+.065*s,z),.277,.222,.056,gold,Y,.008,80)
        ring('Window  •  inner rim',(x,y-.054*s,z),.257,.224,.036,brass,Y,.006,80)
        pane=[(x+.236*cos(a),y,z+.236*sin(a)) for a in arc(0,tau,64)[:-1]]
        geo('Window  •  glazing',pane,[list(range(len(pane)))[::-s]],glass)
        tor('Window  •  gasket',(x,y+.029*s,z),.224,.01,rubber,Y,80)
        if s==1:
            # Two vertical guards per rear light, seated in the outer rim
            # on the bunker side of the glass.
            for dx in (-.075,.075):
                cyl('Rear window guard',(x+dx,y+.068,z),.019,.464,gold,Z,.003,12)
    cab_lining(wall,1,s)
arch=[(x,roof(x)-.006) for x in arc(-1.549,1.549,80)]
top=[(x,z+.078) for x,z in reversed(arch)]
roof_start=cab_front_y-.112
roof_end=cab_back_y+.105
cap=slab('Cab roof  •  rolled steel',arch+top,roof_start,roof_end,black,1,.013)
for f in cap.data.polygons:
    if abs(f.normal.z)>.75:f.use_smooth=True
for y in (roof_start+.017,roof_end-.017):
    wire('Roof piping',[(x,y,roof(x)+.026) for x in arc(-1.55,1.55,80)],.027,black)
for s in (-1,1):
    x=1.36*s
    span=cab_back_y-cab_front_y
    mid=(cab_front_y+cab_back_y)/2
    box('Eave'+side(s),(x,mid,4.213),(.12,span+.052,.157),blue,.018)
    box('Rain gutter'+side(s),(s*1.541,mid,4.243),(.062,roof_end-roof_start+.048,.072),graphite,.019)

    # A narrow, fixed front light and a large opening with a painted mullion.
    # The lower brass rail is interrupted only at the cab entrance.
    front,divider=1.267,1.563
    def panel(label,a,b,z,height,width=.124):
        box('Cab window  •  '+label+side(s),(x,(a+b)/2,z),(width,b-a,height),blue,.011)
    panel('forward pillar',cab_front_y-.018,front+.011,3.719,1.065)
    panel('central pillar',divider-.01,opening_front+.01,3.697,.949)
    panel('rear pillar',opening_back-.012,cab_back_y+.017,3.681,1.16)
    panel('sill',cab_front_y+.03,door_front+.045,3.187,.109,.119)
    panel('rear sill',door_back-.045,cab_back_y+.005,3.187,.109,.119)
    pane=[(s*1.425,y,z) for y,z in [(front,3.238),(divider,3.238),(divider,4.145),(front,4.145)]]
    geo('Window  •  glazing',pane,[[0,1,2,3][::s]],glass)
    for w in (front,divider,opening_front,opening_back):
        box('Window  •  brass upright',(s*1.432,w,3.685),(.023,.042,.939),gold,.004)
    for a,b in ((front,divider),(opening_front,opening_back)):
        box('Window  •  head',(s*1.431,(a+b)/2,4.144),(.026,b-a,.04),gold,.005)
    for a,b in ((front,divider),(opening_front,door_front+.041),(door_back-.041,opening_back)):
        box('Window  •  sill cap',(s*1.431,(a+b)/2,3.236),(.026,b-a,.039),gold,.005)
    box('Cab threshold',(s*1.02,door_mid,1.583),(.794,.484,.095),graphite,.012)
    box('Door kick strip',(s*1.409,door_mid,1.607),(.041,.47,.066),brass,.009)
    for y in (door_front-.054,door_back+.054):
        for z in (1.787,3.063):
            cyl('Handrail socket',(s*1.464,y,z),.041,.103,gun,X,.008,32)
            sph('Handrail ball',(s*1.524,y,z),.037,steel,20)
        cyl('Cab grab rail',(s*1.524,y,2.425),.022,1.311,steel,Z,.006,24)
    box('Cab seat base',(s*1.08,crew_aft+.264,2.063),(.34,.26,.985),shade,.036)
    box('Cab seat cushion',(s*1.076,crew_aft+.23,2.58),(.385,.33,.111),rubber,.048)
    box('Cab seat back',(s*1.076,crew_aft+.365,2.783),(.385,.095,.42),rubber,.035)
box('Cab floor',(0,mid,1.578),(2.723,span,.087),graphite,.022)
# Detailed boiler backhead visible through the cab openings
cyl('Firebox backhead',(0,1.458,2.724),.811,.384,graphite,Y,.063)
box('Firebox lower casing',(0,1.48,2.126),(1.609,.339,1.062),graphite,.051)
ring('Firehole surround',(0,1.674,2.289),.333,.245,.096,gun,Y,.015)
cyl('Firing door',(0,1.693,2.289),.26,.084,black,Y,.02)
for t in arc(0,1.75*pi,7):
    cyl('Firehole stud',(.289*cos(t),1.727,2.289+.289*sin(t)),.023,.022,steel,Y,.003,6)
for s in (-1,1):
    x=.384*s
    wire('Copper feed pipe',[(s*.749,1.66,1.688),(s*.748,1.695,2.94),(s*.676,1.707,3.138),(s*.41,1.707,3.196),(s*.38,1.707,3.354)],.027,copper,curved=True)
    cyl('Pressure gauge body',(x,1.704,3.357),.174,.122,brass,Y,.015)
    cyl('Gauge dial',(x,1.769,3.357),.142,.012,ivory,Y,.003)
    link('Gauge hand',(x,1.782,3.357),(x+.065*s,1.782,3.438),.009,black)
    for a in arc(-.5,pi+.5,12):
        link('Gauge tick',(x+.109*cos(a),1.78,3.357+.109*sin(a)),(x+.131*cos(a),1.78,3.357+.131*sin(a)),.004,black,N=8)
    cyl('Valve stem',(s*.521,1.72,2.836),.042,.193,brass,Y,.007)
    tor('Regulator',(s*.521,1.834,2.836),.134,.016,red,Y)
    if s==1:
        link('Regulator grip',(.611,1.83,2.933),(.611,crew_aft-.138,2.933),.026,gun,.006,12)
    for t in (0,tau/3,2*tau/3):
        link('Regulator spoke',(s*.521,1.832,2.836),(s*.521+.131*cos(t),1.832,2.836+.131*sin(t)),.012,red)

C=bunker
# Coal bunker slopes into the rear step.
rail_levels=(3.228,3.371,3.514)
sides=[(2.402,1.548),(2.846,1.548),(3.029,1.223),(3.233,1.223),(3.233,3.166),(2.402,3.166)]
for s in (-1,1):
    slab('Bunker cheek'+side(s),sides,1.319*s,1.418*s,blue,b=.018)
    pathstrip('Bunker lining'+side(s),[(2.526,1.678),(2.878,1.678),(3.07,1.37),(3.123,1.37),(3.123,3.043),(2.526,3.043)],.044,stripe,0,1.424*s)
    for y in (2.585,3.181):
        box('Coal rail post',(s*1.336,y,3.407),(.104,.105,.579),blue,.014)
    for z in rail_levels:
        box('Bunker rail',(s*1.366,2.89,z),(.105,.69,.088),blue,.011)
        for y in (2.637,3.128):
            oval('Rail bolt',(1.422*s,y,z),(.013,.023,.023),blue,16)
    box('Coal board cap',(1.364*s,2.85,3.157),(.14,.772,.049),blue,.011)
box('Bunker rear sheet',(0,3.178,2.196),(2.816,.113,1.948),blue,.021)
pathstrip('Bunker  •  rear lining',[(-1.285,1.358),(1.285,1.358),(1.285,3.048),(-1.285,3.048)],.051,stripe,1,3.241)
for z in rail_levels:
    box('Rear coal rail',(0,3.184,z),(2.748,.103,.088),blue,.011)
# Carry all three rails around the corners, below a separate rolled lip.
# The inside and outside faces bend about the same centre. A half round
# on the free edge joins them tangentially across the full width.
lip_angle=radians(77)
def lip_point(r,a):
    return (3.379-r*cos(a),3.613+r*sin(a))
outer=[lip_point(.144,a) for a in arc(0,lip_angle,18)]
inner=[lip_point(.212,a) for a in arc(lip_angle,0,18)]
cy,cz=lip_point(.178,lip_angle)
rim=[(cy+.034*cos(a),cz-.034*sin(a)) for a in arc(lip_angle,lip_angle-pi,12)[1:-1]]
lip=slab('Flared bunker lip',outer+rim+inner,-1.416,1.416,blue,b=.005)
for f in lip.data.polygons:
    if abs(f.normal.x)<.1 and f.center.z+lip.location.z>3.614:
        f.use_smooth=True
for s in (-1,1):
    cap=[(2.545,3.613),(3.201,3.613),(3.248,3.738),(2.545,3.738)]
    slab('Bunker top rail',cap,s*1.313,s*1.419,blue,b=.009)
for x in (-.875,0,.875):
    box('Rear coal rail post',(x,3.125,3.391),(.105,.093,.55),blue,.014)
for z in (1.683,2.153,2.623,3.053):
    wire('Rear grab handle',[(-1.179,3.233,z),(-1.179,3.333,z),(-.811,3.333,z),(-.811,3.233,z)],.022,gun)
    for x in (-1.179,-.811):
        cyl('Grab handle foot',(x,3.25,z),.049,.04,black,Y,.004,24)
box('Bunker bottom',(0,2.889,2.338),(2.64,.602,1.585),dark,.016)
coals=[paint('Anthracite  '+str(i),v,.39+i*.04,.17) for i,v in enumerate(('191C23','252831','13141A','20242A'))]
random.seed(871)
for i in range(175):
    x=random.uniform(-1.208,1.208)
    y=random.uniform(2.643,3.057)
    z=random.uniform(3.128,3.55)+.15*(1-x*x/1.55)
    m=random.choice(coals)
    rock=std('Coal',('rock',random.randrange(10)),(x,y,z),tuple(random.random()*pi for _ in range(3)),m,0,lambda bm:bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1))
    rock.scale=(random.uniform(.099,.183),random.uniform(.077,.141),random.uniform(.074,.131))
