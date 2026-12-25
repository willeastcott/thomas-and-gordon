"""Chocolate and cream corridor stock. +Y is the rear, -X faces the platform."""
start('03   Express coaching stock',(9,0,0))
group('Coach')
walnut=paint('Varnished walnut','80513A',.37)
seat=paint('Woven moquette','613136',.82)
lining=paint('Compartment ceiling','DCC6A3',.57)
chocolate=enamel('Chocolate waist and skirt','492F25')
custard=enamel('Cream window band','F5E3AB')
goldline=paint('Fine gold lining','D9B565',.37,.35)
seal=paint('Window rubber','30251D',.49)
sash=paint('Bronze sliding lights','B89859',.32,.42)
canvas=paint('Grey roof canvas','B1B6BC',.7)
seam=paint('Roof joints','8B919A',.54)
bellows=paint('Gangway canvas','1E2026',.72)
ironwork=paint('Bogie castings','38383B',.44,.36)
leaf_steel=paint('Spring steel','635B54',.49,.42)
curtain=paint('Fawn curtains','EDAF77',.81)
fold=paint('Curtain folds','BC7548',.88)
pitch=1.382
waist=2.502
roof_z=4.76
rise=.461
pane_z=3.246
pane_height=1.216
panes=[]
box('Floor',(0,0,1.251),(2.987,12.698,.088),walnut,.008)
box('Ceiling',(0,0,4.063),(2.793,12.484,.052),lining)

# Hollow underframe, tie bars and the equipment between the bogies.
for s in (-1,1):
    beams(s*6.33,s)
    box('Solebar',(s*1.382,0,1.136),(.176,12.57,.196),black,.009)
    box('Angle iron',(s*1.394,0,1.055),(.194,12.442,.034),gun)
    for k in (-1,1):
        link('Queen post',(s*1.276,k*1.388,1.146),(s*1.276,k*1.388,.556),.042,ironwork,0,8)
        link('Truss diagonal',(s*1.276,k*3.411,1.128),(s*1.276,k*1.388,.576),.034,gun,0,8)
        cyl('Truss nut',(s*1.276,k*1.388,.532),.066,.084,gun,Z,0,6)
    box('Tie bar',(s*1.276,0,.574),(.066,2.795,.066),gun)
    box('Accumulator box',(s*.886,.863,.867),(.644,1.488,.571),graphite,.025)
    for y in (.339,1.386):
        box('Accumulator strap',(s*1.213,y,.873),(.028,.053,.552),gun)
    cyl('Vacuum cylinder',(s*.754,-1.45,.846),.27,1.378,ironwork,Y,.017,20)
    for y in (-1.953,-.946):
        ring('Cylinder band',(s*.754,y,.846),.289,.26,.064,gun,Y,0,16)

def carriage_bogie(y):
    box('Bogie bolster',(0,y,.845),(2.736,.371,.244),graphite,.014)
    for k in (-1,1):
        axle=y+k*.8155
        cyl('Axle',(0,axle,.463),.089,2.776,gun,X,0,14)
        for s in (-1,1):
            # A turned edge and a separate flange on the gauge side.
            cyl('Wheel disc',(s*1.065,axle,.463),.444,.152,black,X,.012,32)
            ring('Wheel tread',(s*1.065,axle,.463),.463,.409,.184,gun,X,0,36)
            ring('Wheel flange',(s*.957,axle,.463),.512,.403,.043,ironwork,X,0,36)
            cyl('Hub',(s*1.174,axle,.463),.132,.125,gun,X,.008,16)
            box('Axle box',(s*1.329,axle,.469),(.237,.317,.303),ironwork,.025)
            cyl('Oil cover',(s*1.461,axle,.474),.107,.071,gun,X,.009,14)
            cyl('Oil plug',(s*1.502,axle,.474),.041,.032,leaf_steel,X,0,6)
            for sign in (-1,1):
                box('Horn guide',(s*1.322,axle+sign*.209,.545),(.105,.077,.513),graphite,.007)
            box('Keeper plate',(s*1.323,axle,.298),(.118,.519,.058),gun)
            for j in range(3):
                w=.54-j*.102
                h=.747-j*.042
                strip=[(axle+a*w,h+.094*a*a) for a in arc(-1,1,6)]
                slab('Laminated spring',strip+[(u,v-.031) for u,v in reversed(strip)],
                     s*1.395-.046,s*1.395+.046,leaf_steel)
            box('Spring clip',(s*1.401,axle,.708),(.125,.107,.194),gun,.006)
    for s in (-1,1):
        box('Bogie transom',(s*1.277,y,.876),(.168,2.732,.186),ironwork,.016)
        box('Top flange',(s*1.277,y,.968),(.208,2.757,.048),black)
        for k in (-1,1):
            link('Swing hanger',(s*1.339,y+k*.454,.857),(s*1.339,y+k*.311,.385),.039,gun,0,8)
            cyl('Hanger pivot',(s*1.392,y+k*.454,.873),.052,.085,leaf_steel,X,0,10)
        box('Lower bolster',(s*1.353,y,.393),(.156,.791,.067),graphite)
        for j in range(3):
            strip=[(y+a*(.381-j*.049),.451+.093*a*a+.046*j) for a in arc(-1,1,6)]
            slab('Bolster spring',strip+[(u,v+.031) for u,v in reversed(strip)],
                 s*1.356-.06,s*1.356+.06,leaf_steel)
for y in (-4.4965,4.4965): carriage_bogie(y)

# The roof is continuous rolled canvas. Keep light seams between bays
# and nine low mushroom vents along the crown.
archroof(0,1.604,12.964,roof_z,rise,canvas)
for s in (-1,1):
    box('Eaves gutter',(s*1.529,0,4.208),(.12,12.769,.105),black,.012)
    box('Cant rail',(s*1.432,0,4.098),(.14,12.635,.171),custard,.005)
for i in range(-4,5):
    y=i*pitch
    cyl('Roof ventilator',(0,y,4.789),.092,.082,seam,Z,.005,16)
    turn('Vent hood',(0,y,4.814),[(.144,0),(.137,.042),(.089,.078),(.046,.089)],canvas,Z,16)
    if i<4:
        rib=[(x,roof_z+.011-rise*(x/1.604)**2) for x in arc(-1.568,1.568,26)]
        slab('Canvas joint',rib+[(x,z-.023) for x,z in reversed(rib)],y+.675,y+.703,seam,1)
    # Opposing seats and a corridor down the offside of the coach.
    for k in (-1,1):
        box('Moquette back',(-.327,y+k*.551,2.286),(1.953,.151,1.124),seat,.036)
        box('Cushion',(-.327,y+k*.473,1.724),(1.946,.349,.162),seat,.028)
        box('Seat base',(-.327,y+k*.516,1.479),(1.897,.238,.361),walnut)
        box('Head rest',(-.327,y+k*.532,2.876),(1.946,.146,.094),walnut,.012)
    if i<4:
        box('Partition',(-.338,y+.691,2.67),(2.006,.054,2.782),walnut,.004)
    cyl('Reading lamp',(0,y,4.021),.142,.092,cream,Z,.015,12)

def profile(s,bottom,inset=0):
    # Keep one tumblehome across the moving doors, jambs and fixed panels.
    return [(s*(1.503-.102*((waist-z)/(waist-1.29))**3-inset),z)
            for z in [bottom]+arc(1.46,waist,6)]

def section(s,y,width,bottom):
    skirt=profile(s,bottom)
    slab('Chocolate tumblehome',skirt+[(s*1.364,waist),(s*1.364,bottom)],
         y-width/2,y+width/2,chocolate,1)
    box('Waist moulding',(s*1.509,y,waist-.023),(.037,width,.063),seal)
    box('Waist pinstripe',(s*1.529,y,waist-.014),(.009,width,.019),goldline)
    box('Lower lining',(s*1.447,y,1.486),(.017,width,.017),goldline)
    box('Kick rail',(s*1.417,y,1.368),(.026,width,.047),seal)

def window(s,y,bay,wide,door=False):
    # The rounded rubber reveal wraps the square cutout. The glass sits
    # inside it, on the same reflection plane as the branch stock.
    w=(1.073 if door else 1.177) if wide else .613
    h=pane_height
    for k in (-1,1):
        box('Window pier',(s*1.433,y+k*(bay+w)/4,pane_z),(.14,(bay-w)/2,h),custard)
    box('Cream sill',(s*1.433,y,(waist+pane_z-h/2)/2),(.14,bay,pane_z-h/2-waist),custard)
    head=4.003 if door else 4.013
    box('Cream header',(s*1.433,y,(head+pane_z+h/2)/2),(.14,bay,head-pane_z-h/2),custard)
    # Quarter circles on the inside, mitred corners on the outside.
    outer=[]
    inner=[]
    for j,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for a in arc(j*pi/2,(j+1)*pi/2,4):
            inner.append((y+u*(w/2-.117)+.082*cos(a),pane_z+v*(h/2-.117)+.082*sin(a)))
            outer.append((y+u*(w/2-.101)+.105*cos(a),pane_z+v*(h/2-.101)+.105*sin(a)))
        corners=[(y+u*w/2,pane_z+v*h/2)]
        slab('Rounded corner',corners+outer[-5:],s*1.434-.068,s*1.434+.068,custard)
    n=len(outer)
    vs=[(s*x,u,z) for x,loop in ((1.498,outer),(1.517,outer),(1.522,inner),(1.394,inner)) for u,z in loop]
    faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(3) for i in range(n)]
    geo('Bronze reveal',vs,faces if s>0 else [f[::-1] for f in faces],seal)
    if wide:
        box('Top light',(s*1.502,y,3.456),(.065,w-.031,.055),custard,.005)
        for k in (-1,1):
            box('Sliding light',(s*1.498,y+k*w*.235,3.656),(.039,.039,.368),sash,.004)
        box('Window catch',(s*1.539,y,3.47),(.021,.102,.017),brass)
    if not door: panes.append((0,s*1.489,y,pane_z,w-.012,h-.012,s))

def handle(s,y,wide=False):
    # Recessed lock, brass T handle and a vertical grab rail.
    cyl('Door lock',(s*1.536,y-.464,2.351),.041,.083,sash,X,.006,12)
    box('T handle',(s*1.582,y-.464,2.351),(.044,.144,.029),sash,.007)
    grab=y+(.568 if wide else .465)
    wire('Passenger grab',[(s*1.499,grab,2.158),(s*1.565,grab,2.211),
                           (s*1.565,grab,2.748),(s*1.499,grab,2.797)],.016,sash)
    for k in (-1,1):
        box('Handle bracket',(s*1.515,grab,2.478+k*.318),(.033,.064,.071),sash,.005)

def drapes(s,y,i):
    # Pull each pleated curtain into its own tieback, leaving the view
    # through the compartment clear. Vary how much material is gathered.
    for k in (-1,1):
        width=.195+.054*cos(3.21*i+s*2.7+k*1.43)
        for j in range(6):
            vs=[]
            for h,f in ((2.612,.87),(2.87,.49),(3.497,1)):
                for a in (j,j+1):
                    vs.append((s*(1.318+.032*(a%2)),y+k*(.57-width*f*a/6),h))
            fs=[(0,1,3,2),(2,3,5,4)]
            geo('Curtain pleat',vs,fs if k!=s else [face[::-1] for face in fs],curtain if j%2 else fold)
        box('Tieback',(s*1.348,y+k*.524,2.87),(.034,.12,.038),goldline)

for s in (-1,1):
    # The corridor side has three narrow doors and a continuous lower panel.
    if s>0: section(s,0,12.598,1.271)
    for i in range(-4,5):
        y=i*pitch
        wide=i not in (-4,0,4)
        door=i%2==0 if s<0 else not wide
        width=1.518 if i%2 else 1.246
        if door:
            box('Door threshold',(s*1.621,y,1.269),(.327,1.251,.069),gun,.008)
            box('Step tread',(s*1.667,y,1.298),(.202,1.196,.015),walnut,.004)
            box('Footboard',(s*1.619,y,1.006),(.265,1.27,.065),ironwork,.009)
            for k in (-1,1):
                box('Step bracket',(s*1.541,y+k*.472,1.112),(.096,.056,.206),graphite)
                if s<0:
                    jamb=profile(s,1.303,.012)+[(s*1.491,3.999),(s*1.35,3.999),(s*1.35,1.303)]
                    slab('Door stop',jamb,y+k*.625-.01,y+k*.625+.01,seal,1)
            if s<0: continue
        if s<0: section(s,y,width,1.271)
        window(s,y,width,wide)
        if door: handle(s,y)
        if wide: drapes(s,y,i)
    for k in (-1,1):
        if s<0: section(s,k*6.225,.148,1.271)
        box('Corner post',(s*1.433,k*6.225,3.2575),(.14,.148,1.511),custard)

# Black bow ends, flexible corridor connection, rain deflectors, step
# irons and vacuum pipes. Keep the faces just inside the buffer plane.
for s in (-1,1):
    for k in (-1,1):
        box('End sheet',(k*.981,s*6.297,2.733),(1.057,.154,2.94),graphite,.019)
        box('Outer corner',(k*1.496,s*6.303,2.731),(.066,.141,2.952),black,.015)
        box('End stanchion',(k*.734,s*6.387,2.781),(.066,.067,2.742),gun)
        for j in range(4):
            box('Bellows fold',(k*(.625+.016*(j%2)),s*(6.407+j*.072),2.64),
                (.154,.059,2.644),bellows,.014)
        box('Gangway face',(k*.618,s*6.654,2.663),(.171,.086,2.703),black,.013)
        cyl('Suspension rod',(k*.771,s*6.449,2.814),.025,2.548,ironwork,Z,0,10)
        link('Hood stay',(k*.748,s*6.418,4.173),(k*.606,s*6.652,3.892),.027,gun,0,8)
    crown=[(x,roof_z-.052-rise*(x/1.604)**2) for x in arc(-1.532,1.532,26)]
    slab('End arch',crown+[(1.532,4.131),(-1.532,4.131)],s*6.307-.063,s*6.307+.063,graphite,1)
    box('Gangway hood',(0,s*6.501,4.024),(1.426,.384,.142),black,.031)
    box('Gangway step',(0,s*6.473,1.327),(1.178,.424,.085),gun,.012)
    box('Vestibule',(0,s*6.361,1.946),(1.044,.096,1.37),graphite,.012)
    box('Door transom',(0,s*6.365,3.963),(1.027,.1,.414),graphite)
    for k in (-1,1):
        box('Door upright',(k*.44,s*6.366,3.189),(.202,.104,1.17),graphite,.009)
        box('Gangway lining',(k*.475,s*6.472,2.644),(.088,.346,2.647),bellows)
    panes.append((1,s*6.391,0,3.194,.724,1.171,-s))
    wire('Vacuum train pipe',[(-.296,s*6.412,.81),(-.389,s*6.474,1.289),(-.98,s*6.418,1.53),
                              (-1.132,s*6.419,3.891),(-1.039,s*6.412,4.185)],.041,black)
    for h in (1.775,2.49,3.246,3.974):
        box('Pipe clip',(-1.067,s*6.426,h),(.161,.117,.048),ironwork)
    for j in range(6):
        box('End ladder tread',(1.062,s*6.475,1.596+j*.424),(.325,.206,.042),ironwork,.005)
    wire('Roof handrail',[(.927,s*6.368,4.181),(.927,s*6.514,4.39),(.938,s*6.433,4.694),
                          (.98,s*6.153,4.706),(.98,s*6.075,4.571)],.022,black,curved=True)

def working_door(name,y,wide):
    hinge=(-1.578,y+.626,0)
    group(name,hinge)
    section(-1,y,1.228,1.312)
    window(-1,y,1.228,wide,True)
    handle(-1,y,wide)
    box('Inner panel',(-1.356,y,1.931),(.034,1.08,1.145),walnut,.009)
    box('Inside sill',(-1.351,y,2.593),(.046,1.128,.074),walnut,.005)
    for h in (1.535,2.484,3.781):
        box('Hinge leaf',(-1.538,y+.571,h),(.105,.078,.095),sash,.004)
        cyl('Door hinge',(-1.578,y+.626,h),.031,.127,brass,Z,.004,10)
    cyl('Inner lock',(-1.339,y-.467,2.34),.043,.078,brass,X,.004,10)
    box('Inner handle',(-1.299,y-.408,2.34),(.046,.18,.035),brass,.005)
    group(name+'Glass',hinge)
    coach_pane(0,-1.489,y,pane_z,1.061 if wide else .601,pane_height-.012,-1)

glazing=paint('Carriage glass','C3E5ED',.064)
bsdf=glazing.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Transmission Weight'].default_value=.92
bsdf.inputs['IOR'].default_value=1.5
bsdf.inputs['Alpha'].default_value=.32
glazing.diffuse_color=(*glazing.diffuse_color[:3],.32)
for obj in models['GordonGlass']: obj.data.materials[0]=glazing
def coach_pane(axis,d,u,z,w,h,direction):
    vertices=[]
    for a,b in ((-1,-1),(1,-1),(1,1),(-1,1)):
        vertex=[u+w*a*.5,z+h*b*.5]
        vertex.insert(axis,d)
        vertices.append(vertex)
    geo('Toughened pane',vertices,[(0,1,2,3) if direction>0 else (3,2,1,0)],glazing)
group('CoachGlass')
for pane in panes: coach_pane(*pane)
working_door('CoachDoor',0,False)
working_door('CoachSaloonDoor',2*pitch,True)
# Use the same hinge locations when the stock is viewed in Blender.
instances=collection('Other compartment doors',assembly)
for name,dy in (('CoachDoor',-4*pitch),('CoachDoor',4*pitch),('CoachSaloonDoor',-4*pitch)):
    for key in (name,name+'Glass'):
        for source in models[key]:
            leaf=source.copy()
            instances.objects.link(leaf)
            leaf.location.y+=dy
