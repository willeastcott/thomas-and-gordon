C=cab
# Arched spectacle plates and round portholes.
def roof(x):
    return 4.528-.291*(x/1.53)**2
for s in (-1,1):
    y=cab_front_y if s==-1 else cab_back_y
    outline=[(-1.414,1.545),(1.414,1.545)]+[(x,roof(x)) for x in arc(1.414,-1.414,64)]
    wall=slab('Front spectacle plate' if s==-1 else 'Rear spectacle plate',outline,y-cab_wall_half,y+cab_wall_half,blue,1,.014)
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
# Sweep the brass section continuously around each light. Both edges turn
# about the same corner centres so the trim stays the same width on the bend.
def window_surround(s,a,b,glazed):
    low,high=3.234,4.144
    radius=.06
    corners=[(b-radius,low+radius),(b-radius,high-radius),
             (a+radius,high-radius),(a+radius,low+radius)]
    def outline(offset):
        r=radius+offset
        pts=[(y+r*cos(t),z+r*sin(t)) for i,(y,z) in enumerate(corners)
             for t in arc((i-1)*pi/2,i*pi/2,8)]
        if not glazed:
            # Stop the bottom rail on either side of the cab entrance.
            pts=[(door_back,low-offset),*pts,(door_front,low-offset)]
        return pts
    outer,inner=outline(.02),outline(-.02)
    vs=[]
    for p,q in zip(outer,inner):
        vs.extend([(s*1.418,*p),(s*1.444,*p),(s*1.444,*q),(s*1.418,*q)])
    faces=[]
    for i in range(len(outer) if glazed else len(outer)-1):
        j=4*((i+1)%len(outer))
        for k in range(4):
            n=(k+1)%4
            faces.append((4*i+k,4*i+n,j+n,j+k))
    if glazed:
        pane=[(s*1.425,y,z) for y,z in outline(0)]
        geo('Window  •  glazing',pane,[list(range(len(pane)))[::s]],glass)
    else:
        faces.extend([(3,2,1,0),tuple(range(len(vs)-4,len(vs)))])
    trim=geo('Window  •  brass surround'+side(s),vs,faces,gold,fix=True)
    bevel(trim,.004,2)

for s in (-1,1):
    x=1.36*s
    span=cab_back_y-cab_front_y
    mid=(cab_front_y+cab_back_y)/2
    box('Eave'+side(s),(x,mid,4.213),(.12,span+.052,.157),blue,.018)
    box('Rain gutter'+side(s),(s*1.541,mid,4.243),(.062,roof_end-roof_start+.048,.072),graphite,.019)

    # A narrow, fixed front light and a large opening with a painted mullion.
    # The lower brass rail is interrupted only at the cab entrance.
    front,divider=1.79,2.075
    def panel(label,a,b,z,height,width=.124):
        box('Cab window  •  '+label+side(s),(x,(a+b)/2,z),(width,b-a,height),blue,.011)
    panel('forward pillar',cab_front_y-.018,front+.011,3.719,1.065)
    panel('central pillar',divider-.01,opening_front+.01,3.697,.949)
    panel('rear pillar',opening_back-.012,cab_back_y+.017,3.681,1.16)
    panel('sill',cab_front_y+.03,door_front,3.187,.109,.119)
    panel('rear sill',door_back,cab_back_y+.005,3.187,.109,.119)
    window_surround(s,front,divider,glazed=True)
    window_surround(s,opening_front,opening_back,glazed=False)
    # The rear driver's crown rises into the footwell under the threshold.
    # Keep the threshold behind the bevel along the bottom of the tank.
    box('Cab threshold',(s*.997,door_mid,1.638),(.748,1.39,.214),graphite,.024)
    box('Door kick strip',(s*1.363,door_mid,1.607),(.041,.47,.066),brass,.009)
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
cyl('Firebox backhead',(0,1.963,2.724),.811,.384,graphite,Y,.063)
box('Firebox lower casing',(0,1.985,2.126),(1.609,.339,1.062),graphite,.051)
ring('Firehole surround',(0,2.179,2.289),.333,.245,.096,gun,Y,.015)
cyl('Firing door',(0,2.198,2.289),.26,.084,black,Y,.02)
for t in arc(0,1.75*pi,7):
    cyl('Firehole stud',(.289*cos(t),2.232,2.289+.289*sin(t)),.023,.022,steel,Y,.003,6)
for s in (-1,1):
    x=.384*s
    wire('Copper feed pipe',[(s*.749,2.165,1.688),(s*.748,2.200,2.94),(s*.676,2.212,3.138),(s*.41,2.212,3.196),(s*.38,2.212,3.354)],.027,copper,curved=True)
    cyl('Pressure gauge body',(x,2.209,3.357),.174,.122,brass,Y,.015)
    cyl('Gauge dial',(x,2.274,3.357),.142,.012,ivory,Y,.003)
    link('Gauge hand',(x,2.287,3.357),(x+.065*s,2.287,3.438),.009,black)
    for a in arc(-.5,pi+.5,12):
        link('Gauge tick',(x+.109*cos(a),2.285,3.357+.109*sin(a)),(x+.131*cos(a),2.285,3.357+.131*sin(a)),.004,black,N=8)
    cyl('Valve stem',(s*.521,2.225,2.836),.042,.193,brass,Y,.007)
    tor('Regulator',(s*.521,2.339,2.836),.134,.016,red,Y)
    if s==1:
        link('Regulator grip',(.611,2.335,2.933),(.611,crew_aft-.138,2.933),.026,gun,.006,12)
    for t in (0,tau/3,2*tau/3):
        link('Regulator spoke',(s*.521,2.337,2.836),(s*.521+.131*cos(t),2.337,2.836+.131*sin(t)),.012,red)

C=bunker
# A single plain sheet from the deck to the rounded edge. Start the
# flare below the top side bar so the turn is gradual in profile.
rear_y=3.235
bunker_top=3.884
radius=.42
half_thickness=.04
angle=radians(44)
bend_z=bunker_top-half_thickness-(radius+half_thickness)*sin(angle)
def sheet_point(r,a):
    return (rear_y+radius-r*cos(a),bend_z+r*sin(a))
outer=[sheet_point(radius,a) for a in arc(0,angle,16)]
inner=[sheet_point(radius+2*half_thickness,a) for a in arc(angle,0,16)]
cy,cz=sheet_point(radius+half_thickness,angle)
# Sample the crown explicitly so the lip finishes level with both sides.
rim_angles=arc(angle,-pi/2,9)[1:]+arc(-pi/2,angle-pi,3)[1:-1]
rim=[(cy+half_thickness*cos(a),cz-half_thickness*sin(a)) for a in rim_angles]
deck_z=1.534
lamp_height=(deck_z+bunker_top)/2
profile=[(outer[0][0],deck_z),*outer,*rim,*inner,(inner[-1][0],deck_z)]
sheet=slab('Bunker rear sheet',profile,-1.416,1.416,blue,b=.005)
for f in sheet.data.polygons:
    if abs(f.normal.x)<.1 and f.center.z+sheet.location.z>bend_z:
        f.use_smooth=True

# Only the sides have open rails. Extend the top rail into the flare.
post=cab_back_y-rear_extension+.063
for s in (-1,1):
    for y in (post,3.151):
        box('Coal rail post',(s*1.336,y,3.48),(.104,.105,.725),blue,.014)
    for z in (3.255,3.435,3.615):
        box('Bunker rail',(s*1.366,(post+3.151)/2,z),(.105,3.245-post,.10),blue,.011)
        for y in (post+.05,3.128):
            oval('Rail bolt',(1.422*s,y,z),(.013,.023,.023),blue,16)
    box('Coal board cap',(1.364*s,(post+3.151)/2,3.157),(.14,3.245-post,.049),blue,.011)
    cap=[(post-.04,3.742),(3.244,3.742),(cy,bunker_top),(post-.04,bunker_top)]
    slab('Bunker top rail',cap,s*1.313,s*1.419,blue,b=.009)
box('Bunker bottom',(0,(post+3.151)/2,2.391),(2.64,3.151-post,1.694),dark,.016)
coal_load(False,post+.06,bunker_top-3.738)
