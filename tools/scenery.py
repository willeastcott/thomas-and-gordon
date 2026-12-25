"""Repeatable sections of the station and lineside miniatures."""
iron=paint('Painted iron','254D49')
green=paint('Jade','3B776A')
brick=paint('Brick','A5553D')
stone=paint('Bath stone','D9B687')
plaster=paint('Plaster','F4E2BE')
platform=paint('Platform','AA9D8F')
wood=paint('Bench','97441D')
uniform=paint('Serge','223557')
skintone=paint('Peach','E2A076')
def window(x,y,z,w,h,axis=1):
    p=[y,z]
    d=[w,h]
    for depth,xsize,zsize,m in [(.071,w+.177,h+.184,cream),(.112,w,h,glass),(.151,.052,h,ivory),(.172,w,.052,ivory)]:
        t=[xsize,zsize]
        t.insert(axis,depth)
        loc=p.copy()
        loc.insert(axis,x)
        box('Sash',loc,t,m)
def cottage(title,w,l,h,m,loc):
    start(title,loc)
    group(title)
    box('Walls',(0,0,h/2),(2*w,2*l,h),m)
    slab('Gable',[(-w,h),(0,h+1.91),(w,h)],-l,l,m,1)
    for s in (-1,1):
        pitch=atan2(1.91,w)
        box('Pitched roof',(s*w*.49,0,h+.985),(w/cos(pitch)+.58,2*l+.638,.203),slate,0,(0,pitch*s,0))
        box('Chimney',(w*.51,s*l*.617,h+1.079),(.72,.862,2.77),brick)
        box('Cap',(w*.51,s*l*.617,h+2.464),(.88,1.02,.198),stone)
        for i in (-.194,.194):
            cyl('Pot',(w*.51,s*l*.617+i,h+2.836),.147,.636,wood,Z,0,10)
        for k in (0,1):
            for u in (-.62,0,.62):
                window(w*s,u*l,1.521+k*(h-2.69),1.249,1.59,0)
            for u in (-.53,.53):
                window(l*s,u*w,1.521+k*(h-2.69),1.249,1.59)
        box('Door',(0,s*(l+.024),1.13),(1.282,.09,2.287),iron)
        box('Step',(0,s*(l+.27),.121),(1.624,.519,.24),platform)
    box('Plinth',(0,0,.196),(2*w+.191,2*l+.192,.395),stone)
    box('String course',(0,0,h*.53),(2*w+.102,2*l+.113,.166),stone)
cottage('House',3.626,4.22,5.836,brick,(21,0,0))
start('Signal cabin',(21,12,0))
group('SignalBox')
box('Ground floor',(0,0,1.526),(4.32,6.53,3.051),brick)
box('Cabin',(0,0,4.672),(4.749,6.862,3.342),plaster)
for i in range(7):
    box('Weatherboard',(0,0,3.15+i*.173),(4.841,6.958,.157),cream)
slab('Gable',[(-2.635,6.33),(0,7.914),(2.635,6.33)],-3.63,3.63,brick,1)
for s in (-1,1):
    box('Roof',(s*1.364,0,7.129),(3.299,7.605,.172),brick,0,(0,s*.542,0))
    for j in range(5): window(s*2.39,(j-2)*1.31,5.271,1.118,1.55,0)
    for j in range(3): window(s*3.449,(j-1)*1.473,5.271,1.277,1.55)
    for j in range(3): window(s*2.171,(j-1)*1.796,1.69,1.065,1.065,0)
    box('Sign',(s*2.49,0,3.743),(.091,4.357,.715),iron)
    label('KNAPFORD',(s*2.551,0,3.738),.547,ivory,s)
for j in range(13):
    box('Step',(2.937,j*.367-1.534,.124+j*.249),(1.066,.411,.152),wood)
link('Handrail',(3.445,-1.61,1.05),(3.445,2.962,4.137),.063,iron)
mortar=paint('Lime mortar','A07862')
kiln=[paint('Platform brick '+str(i),c) for i,c in enumerate(('994F3C','A7583E','99513E','A5563E','A65039'))]
def brickwork(x,side,y0,grade=0):
    # Stagger the joints, clipping the last brick of each course to the slope.
    batches=[([],[]) for _ in kiln]
    for row in range(10):
        z=-.43+row*.136
        end=min(8,(.939-z)/grade) if grade else 8
        for i in range(26):
            p=.32*i-.16*(row%2)
            a=max(.002,p+.006)
            b=min(end,7.998,p+.314)
            if b<=a: continue
            u=min(z+.124,.94-grade*a)
            v=min(z+.124,.94-grade*b)
            verts,faces=batches[(row*7+13*i+i*row+int(cos(17*i+row)*7))%5]
            start=len(verts)
            verts.extend((x+side*.096,y0-t,h) for t,h in [(a,z),(b,z),(b,v),(a,u)])
            faces.append(tuple(range(start,start+4))[::side])
    for (verts,faces),colour in zip(batches,kiln):
        geo('Running bond',verts,faces,colour)

def platform_bay(x,s):
    box('Brick face',(x+s*3.0435,0,.26),(5.865,7.998,1.378),mortar)
    brickwork(x,s,4)
    box('Paving',(x+s*3.0165,0,1.002),(6,7.999,.177),platform)
    for j in range(8):
        box('Edge',(x+s*.3055,j-3.5,1.068),(.611,.982,.147),ivory,.007)

start('16   Wayside platform',(-13,-8,0))
group('Platform')
platform_bay(0,1)
start('04   Knapford • 8m bay',(-25,0,0))
group('Station')
for s in (-1,1):
    platform_bay(s*4.6485,s)
    for r,h,z,m in ((.198,5.498,3.786,iron),(.298,.914,1.541,green),(.283,.211,2.071,cream),(.321,.335,6.195,green)):
        cyl('Cast column',(s*8.6,-3.85,z),r,h,m,Z,0,12)
    box('Plate',(s*8.65,0,6.373),(.393,7.998,.357),green)
    link('Inward brace',(s*8.6,-3.85,4.832),(s*8.6,-3.85+1.342,6.318),.068,iron,0,8)
    box('Valance',(s*8.812,0,6.546),(.215,7.998,.697),plaster)
    box('Gutter',(s*8.928,0,6.802),(.214,7.997,.188),iron)
def truss(t):
    return 8.788*cos(t),6.674+4.161*sin(t)
for a,b in zip(arc(0,pi,24),arc(0,pi,24)[1:]):
    x,z=truss(a); x2,z2=truss(b)
    link('Rib',(x,-3.857,z),(x2,-3.857,z2),.114,iron,0,8)
    link('Purlin',(x,-4,z),(x,4,z),.066,green,0,8)
    if max(abs(x),abs(x2))>7.72:
        slab('Zinc',[(x,z),(x2,z2),(x2,z2+.105),(x,z+.105)],-4,4,slate,1)
    if round(a*24/pi)%3==0:
        link('Web',(x,-3.857,z),(x,-3.857,6.581),.057,iron,0,8)
        link('Strut',(x,-3.857,z),(x+.98*(1 if x<0 else -1),-3.857,6.581),.052,green,0,8)
box('Tie',(0,-3.857,6.584),(17.634,.193,.181),iron)
for x in (-5.346,5.346):
    cyl('Pendant',(x,-3.861,6.061),.042,1.017,iron)
    turn('Shade',(x,-3.861,5.504),[(.395,0),(.378,.071),(.11,.262)],iron,Z,16)
    sph('Glow',(x,-3.861,5.514),.155,lens,12)
# Only an interior column has another roof bay to support on its far side.
group('BayBraces')
C['spare']=True
for s in (-1,1):
    link('Brace to next bay',(s*8.6,-3.85,4.832),(s*8.6,-3.85-1.342,6.318),.068,iron,0,8)
# The trackside origin is at the end of the last level coping stone.
# Reflect the same assembly across either track or end of the station.
start('15   Platform ramp',(-13,-12,0))
group('Ramp')
def ramp():
    length=8.4
    def run(name,x1,x2,a,b,level,thick,material,bevel=0,base=None):
        hi=level-1.491*a/length
        lo=level-1.491*b/length
        slab(name,[(-a,hi),(-b,lo),(-b,lo-thick if base is None else base),
                   (-a,hi-thick if base is None else base)],x1,x2,material,0,bevel)
    run('Retaining wall',.111,5.976,0,8.0,.949,0,mortar,base=-.572)
    brickwork(0,1,0,1.491/length)
    run('Sloping pavement',.017,6.016,0,length,1.0905,.177,platform)
    for i in range(9):
        run('Coping',0,.611,(i+.009)*length/9,(i+.991)*length/9,1.1415,.147,ivory,.007)
ramp()
start('05   Running shed',(-25,20,0))
group('Shed')
for s in (-1,1):
    box('Wall',(s*3.406,0,2.844),(.407,14.015,6.234),brick)
    box('Roof',(s*1.856,0,6.799),(4.261,14.709,.221),slate,0,(0,.453*s,0))
    for z in (.455,5.605):
        box('Course',(s*3.413,0,z),(.541,14.21,.29),stone)
    for j in range(5):
        window(s*3.622,j*2.685-5.307,3.491,1.839,2.65,0)
    # Keep the outer edge fixed so the roofs still meet on 5.6 m centres.
    # With the shed scaled to the track spacing, the jambs clear each side
    # of Thomas's running plate by about 35 cm.
    setback=.335
    box('Pillar',(s*(2.963+setback/2),-6.895,2.777),(1.249-setback,.582,6.283),brick)
    box('Trim',(s*(2.399+setback),-7.185,2.72),(.133,.14,5.454),stone)
    for j in range(6):
        box('Open door',(s*(2.43+setback),-7.357-.408*j,2.665),(.169,.398,5.341),iron)
    for z in (.513,2.76,4.923): box('Batten',(s*(2.43+setback),-8.355,z),(.214,2.39,.141),green)
slab('Pediment',[(-3.78,5.394),(3.78,5.394),(3.78,5.913),(0,7.824),(-3.78,5.913)],-7.149,-6.829,brick,1)
box('Architrave',(0,-7.242,5.594),(7.412,.275,.298),stone)
box('Back',(0,7,3.407),(6.651,.332,7.421),brick)
cyl('Oculus',(0,-7.166,6.636),.482,.105,cream,Y)
cyl('Vent',(0,-7.242,6.636),.386,.104,graphite,Y)
for i in range(5): box('Louvre',(0,-7.305,6.386+i*.133),(.633,.104,.05),iron)
start('06   Platform fittings',(0,-20,0))
group('Clock')
for r,d,m in ((.936,.302,iron),(.858,.341,gold),(.802,.361,ivory)):
    cyl('Dial',(0,0,0),r,d,m,Y,.013)
for i in range(12):
    a=i*pi/6
    box('Hour mark',(.675*sin(a),-.2,.675*cos(a)),(.052,.031,.173),black,0,(0,a,0))
link('Suspension',(0,0,.871),(0,0,1.63),.081,iron)
# The neutral pose of both hands is eight o'clock.
group('Hour')
cyl('Hour hand collar',(0,-.214,0),.062,.056,black,Y,.004)
link('Hour hand',(0,-.224,0),(-.452*sin(pi/3),-.224,-.226),.046,black)
group('Minute')
box('Hand',(0,-.248,.242),(.057,.048,.791),black,.016)
cyl('Centre',(0,-.281,0),.074,.042,red,Y)
start('07   Semaphore',(4,-20,0))
group('Signal')
box('Post',(0,0,3.337),(.265,.288,7.277),ivory)
for z in (.683,6.83): box('Band',(0,0,z),(.284,.311,.377),black)
for x in (-.236,.236): cyl('Ladder',(x,.427,3.401),.038,6.792,gun)
for i in range(18): box('Rung',(0,.43,.268+i*.366),(.532,.051,.056),gun)
sph('Finial',(0,0,7.063),.187,red)
group('Arm')
box('Arm',(-.838,0,0),(2.761,.143,.503),red,.017)
box('Bar',(-1.708,0,0),(.398,.156,.506),ivory)
cyl('Pivot',(0,0,0),.18,.245,black,Y)
for i,m in enumerate((ruby,green)):
    cyl('Spectacle',(.384,0,-.382*i),.256,.224+i*.006,black,Y)
    cyl('Lens',(.384,0,-.382*i),.185,.239,m,Y)
for obj in C.objects: obj.location+=Vector((0,-.278,6.19))
origins['Arm']=Vector((0,-.278,6.19))
start('08   Water crane',(12,-20,0))
group('Tank')
for r,z,h,m in ((.631,.228,.701,graphite),(.312,2.775,5.552,green),(.412,1.014,.174,brass),(.416,4.742,.155,iron),(.51,5.445,.543,iron)):
    cyl('Standpipe',(0,0,z),r,h,m,Z,.031)
link('Stay',(0,0,3.682),(-1.893,0,5.411),.082,iron)
wire('Spout',[(0,0,5.362),(-.279,0,5.573),(-2.142,0,5.573),(-2.387,0,5.391),(-2.403,0,5.137)],.211,green,False,True)
ring('Coupling band',(-2.403,0,5.124),.249,.188,.128,brass,Z,.009,48)
ring('Outlet collar',(-2.403,0,4.183),.23,.155,.137,gun,Z,.011,48)
ring('Outlet lip',(-2.403,0,4.113),.222,.147,.036,steel,Z,.005,48)
cyl('Hose',(-2.403,0,4.65),.221,.954,rubber)
tor('Handwheel',(.518,0,1.851),.383,.057,red,X,24)
for i in range(3): box('Spoke',(.518,0,1.851),(.06,.069,.712),red,0,(i*pi/3,0,0))
start('09   Bench',(17,-20,0))
group('Bench')
for x in (-1,1):
    box('Leg',(x,0,.275),(.107,.584,.541),iron)
    box('Back',(x,.241,.75),(.111,.084,.671),iron)
for i in range(3):
    box('Slat',(0,i*.174-.182,.552),(2.664,.149,.061),wood,.017)
    box('Slat',(0,.21,.705+i*.164),(2.664,.053,.131),wood,.017)
for i,(title,jacket,trouser) in enumerate((('Guard',uniform,graphite),('Driver',shade,uniform),('Lady',lake,claret),('Man',wood,slate),
        ('Clerk',wood,slate),('Visitor',lake,claret),('Porter',uniform,graphite))):
    start('10   '+title,(i*2,-25,0))
    group(title)
    walking_parts=[]
    for s in (-1,1):
        leg=[cyl('Trouser',(s*.115,0,.478),.103,.837,trouser,Z,.027,12),
             oval('Shoe',(s*.117,-.056,.092),(.125,.21,.096),black,12)]
        if s==1 and i==0: continue
        arm=[link('Sleeve',(s*.234,0,1.397),(s*.325,-.086,.929),.086,jacket,.035,12),
             sph('Hand',(s*.328,-.096,.899),.082,skintone,12)]
        if i>=2:
            sph('Coat shoulder',(s*.233,0,1.386),.092,jacket,12)
            walking_parts.extend(leg+arm)
            if s==1:
                # The rig mirrors this side in PlayCanvas. Blender keeps
                # the left sleeve and shoe in the assembled figure too.
                register(title+'Leg',leg,(.115,0,.845))
                register(title+'Arm',arm,(.234,0,1.397))
    oval('Coat',(0,0,1.173),(.296,.186,.421),jacket,16)
    cyl('Jacket',(0,0,.986),.268,.256,jacket,Z,.039,16).scale.y=.683
    if i in (2,5): turn('Skirt',(0,0,0),[(.379,.291),(.249,1.054)],claret,Z,16)
    for j in range(3): sph('Button',(0,-.188,1.037+j*.139),.023,gold,8)
    sph('Neck',(0,0,1.54),.12,skintone,12)
    if i>=4:
        detail('laughter')
        continue
    oval('Head',(0,0,1.717),(.196,.186,.226),skintone,16)
    sph('Nose',(0,-.179,1.689),.043,skintone,12)
    wire('Smile',[(t*.061,-.171+.018*t*t,1.627+.017*t*t) for t in arc(-1,1,10)],.007,mouth)
    for s in (-1,1):
        oval('Ear',(s*.189,0,1.702),(.037,.038,.06),skintone,12)
        sph('Eye',(s*.078,-.169,1.739),.018,graphite,12)
        link('Brow',(s*.048,-.169,1.788),(s*.108,-.14,1.781),.009,black)
        link('Collar',(s*.095,-.123,1.512),(s*.031,-.162,1.437),.025,ivory)
    if i!=2:
        slab('Tie',[(-.036,1.455),(0,1.49),(.036,1.455),(.016,1.425),(.056,1.278),(0,1.223),(-.056,1.278),(-.016,1.425)],-.193,-.17,red if not i else black,1)
        box('Belt',(0,-.18,.997),(.354,.013,.043),black,.004)
        box('Buckle',(0,-.203,.997),(.067,.017,.05),brass,.012)
    cyl('Brim',(0,-.035,1.876),.226 if i!=2 else .315,.041,black if i!=2 else cream,Z,.008,20)
    cyl('Hat',(0,0,1.941),.211,.154,jacket if i<3 else graphite,Z,.034,20)
    if i<2:
        cyl('Cap band',(0,0,1.916),.219,.026,black)
        cyl('Badge',(0,-.216,1.964),.034,.017,brass,Y)
        box('Pocket',(-.163,-.166,1.349),(.104,.033,.061),graphite,.014)
        box('Badge',(-.163,-.187,1.38),(.121,.017,.023),brass)
    if walking_parts:
        register(title,[o for o in C.objects if o not in walking_parts])
    if i==0:
        sph('Shoulder',(.218,0,1.401),.111,jacket,20)
        group('Flag',(.233,0,1.401))
        link('Sleeve',(.23,0,1.401),(.76,0,1.401),.095,jacket,.019)
        sph('Hand',(.774,0,1.401),.101,skintone)
        cyl('Stick',(.789,0,1.767),.026,1.081,wood)
        box('Flag',(1.18,0,2.031),(.805,.047,.525),paint('Go','13BA56'),.031)

start('11   Stone road bridge',(1,36,0))
group('Bridge')
for s in (-1,1):
    box('Abutment',(s*12.01,0,2.221),(10.1,5.632,5.242),brick)
    box('Capping',(s*11.978,0,4.729),(10.141,5.852,.288),stone)
    slab('Haunch',[(s*7,4.742),(s*16.998,4.742),(s*16.998,8.36),(0,8.36)]+[(s*7*cos(t),4.742+3.095*sin(t)) for t in arc(pi/2,0,34)[:-1]],-2.774,2.774,brick,1)
    for i in range(24):
        z=.2+i*.369
        for sign in (-1,1):
            box('Mortar',(11.99*s,sign*(2.819 if i<13 else 2.778),z),(9.922,.016,.018),stone)
# Individual keystones run through the arch.
for j in range(31):
    a,b=pi*j/31+.002,pi*(j+1)/31-.002
    slab('Arch stone',[(r*cos(t),4.742+(r-3.85)*sin(t)) for r,t in ((6.59,a),(7.22,a),(7.22,b),(6.59,b))],-2.849,2.849,stone if j%3 else platform,1,.016)
box('Parapet',(0,0,8.74),(34,5.561,.867),brick)
for s in (-1,1):
    box('Coping',(0,2.697*s,9.263),(34.26,.474,.205),stone,.027)
    box('Course',(0,2.779*s,8.453),(34.26,.253,.125),cream)
    for x in (-9.21,9.21):
        box('Pier',(x,s*2.821,4.379),(1.095,.654,9.767),brick)
        box('Plinth',(x,s*2.821,9.289),(1.384,.916,.302),stone)
        for i in range(11): box('Rustication',(x,s*3.149,.286+i*.756),(1.132,.118,.641),stone)

start('12   Windmill',(-28,39,0))
group('Mill')
turn('Tower',(0,0,-.5),[(3.212,0),(2.184,10.478)],plaster,Z,24)
turn('Cap',(0,0,9.955),[(2.632,0),(2.12,1.191),(1.227,1.919),(.229,2.29)],slate,Z,24)
for z in (2.454,5.221,8.106):
    window(-3.259+z*.098,0,z,.82,1.316)
    cyl('Course',(0,0,z-.976),3.238-z*.098,.136,stone)
group('Sails',(0,-3.406,9.728))
for i in range(4):
    a=i*pi/2
    for r in (.031,1.011):
        link('Spar',(-sin(a)*r,-3.406,9.728+cos(a)*r),(cos(a)*8.372-sin(a)*r,-3.406,9.728+sin(a)*8.372+cos(a)*r),.094,wood)
    for k in range(13):
        r=2.031+k*.515
        box('Sail',(cos(a)*r-sin(a)*.5,-3.41,9.728+sin(a)*r+cos(a)*.5),(.452,.115,1.22),ivory,0,(0,-a,0))
cyl('Axle',(0,-2.671,9.728),.447,2.474,graphite,Y)

start('13   Station name board',(22,-24,0))
group('Sign')
for x in (-1.69,1.69): cyl('Post',(x,0,1.393),.074,2.774,green)
box('Frame',(0,0,2.53),(4.237,.232,1.051),cream,.032)
box('Face',(0,0,2.53),(4.114,.246,.928),iron,.019)
for s in (1,-1):
    obj=label('KNAPFORD',(0,-s*.134,2.53),.671,ivory,s)
    obj.rotation_euler.z=0 if s==1 else pi
