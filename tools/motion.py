"""Build Gordon's rolling chassis in the same rest pose as the JS solver."""
import subprocess

motion_file = (project/'src/motion.js').as_uri()
module = f"import {{ rig }} from '{motion_file}'; console.log(JSON.stringify(rig))"
rig = json.loads(subprocess.check_output(['node','--input-type=module','-e',module], text=True))
r = rig['drivingRadius']
lead_y, rear_y = (pair[0] for pair in rig['carrying'][:2])
bogie_y = (lead_y + rear_y) / 2
# Keep the frame ends over the two bearing boxes as the wheelbase changes.
bogie_length = rear_y - lead_y + .314
nickel = paint('Polished motion', 'F3F6FA', .145, .96)
satin = paint('Machined links', 'D8E0EA', .18, .94)
blued = paint('Blued rod flutes', '8090A0', .32, .85)
bearing = paint('Oiled bronze', 'CD8B43', .29, .57)

# Frame-mounted cylinder blocks, top slidebars and expansion-link bearings.
group('Gframe')
for s in (1,-1):
    for i,y in enumerate(rig['driverY']):
        cyl('Axle box',(s*.922,y,r),.27,.138,black,X,.018)
        box('Leaf spring',(s*.939,y,1.411),(.163,1.187,.14),gun,.025)
        if i!=0:
            link('Brake lever',(s*1.07,y-1.11,1.58),(s*1.07,y-1.11,.794),.049,black)
            cyl('Brake pivot',(s*1.07,y-1.11,.833),.066,.224,gun,X)
    for i,(y,rad) in enumerate(rig['carrying']):
        box('Spring',(s*1.207,y,.731 if i>2 else .794),(.088,.829,.1),graphite,.019)
        box('Bearing',(s*1.211,y,rad),(.096,.315,.342),gun,.018)
        cyl('End cap',(s*1.272,y,rad),.092,.056,black,X,.009,12)
    box('Bogie frame',(s*1.221,bogie_y,.576),(.082,bogie_length,.146),gun,.017)
    box('Extension',(s*1.024,-4.214,1.357),(.436,1.114,.424),graphite,.033)
    box('Cylinder casing',(s*1.403,-4.253,1.02),(.436,1.46,1.087),azure,.092)
    for y in (-4.946,-3.562):
        cyl('Cylinder cover',(s*1.397,y,.966),.328,.101,shade,Y,.017)
        cyl('Cylinder relief',(s*1.397,y-.054,.966),.268,.065,azure,Y,.021)
        cyl('Valve cover',(s*1.486,y,1.397),.137,.129,shade,Y,.019)
        box('Lining',(s*1.623,y+(.057 if y<-4 else -.057),1.031),(.013,.031,.916),stripe)
    cyl('Piston gland',(s*1.422,-3.45,.966),.123,.174,gun,Y,.017)
    cyl('Valve gland',(s*1.515,-3.443,1.397),.088,.152,brass,Y,.009)
    # Forward-facing drain below the outside cylinder, clear of the leading bogie.
    drain=rig['cylinderDrain']
    x,y,z=s*drain['lateral'],-drain['forward'],drain['height']
    cyl('Drain union',(x,y+.226,z+.067),.071,.103,bearing,Z,.006,6)
    cyl('Drain body',(x,y+.226,z),.065,.155,gun,Y,.008)
    cyl('Drain pipe',(x,y+.121,z),.049,.132,bearing,Y,.004)
    cyl('Drain bore',(x,y+.059,z),.038,.017,black,Y)
    ring('Drain outlet',(x,y+.035,z),.055,drain['bore'],.070,gun,Y,.004,20)
    box('Motion bracket',(s*1.389,-1.05,1.449),(.117,.162,.377),graphite,.021)
    cyl('Trunnion',(s*1.452,-1.05,1.269),.089,.249,gun,X,.008)

# The polished guides stay fixed while the crossheads slide underneath.
group('GearGuides')
for s in (1,-1):
    box('Slidebar',(s*1.413,-2.588,1.187),(.172,1.874,.065),nickel,.01)
    box('Slidebar support',(s*1.339,-1.741,1.378),(.109,.12,.438),satin,.021)

# Rotationally asymmetric wheels make the correct rolling rate visible on
# all axles, including the leading truck, trailing wheels and tender.
def rolling_pair(y,radius,driving):
    global C
    thick=.076 if driving else .058
    wheel=C
    group('Tyre'+wheel.name,(0,y,radius))
    for s in (-1,1): turned_tyre(s,y,radius,thick)
    C=wheel
    cyl('Axle',(0,y,radius),.134 if driving else .086,2.218,gun,X,.009)
    for s in (1,-1):
        m=rimblue if driving else azure
        ring('Rim',(s*1.066,y,radius),radius-thick+.008,radius-thick*2.15,.196,m,X,.008,64)
        start_r=radius*.146
        end_r=radius-thick*1.93
        mid_r=(start_r+end_r)/2
        for t in arc(0,tau,20 if driving else 12)[:-1]:
            box('Spoke',(s*1.059,y+mid_r*cos(t),radius+mid_r*sin(t)),(.132,end_r-start_r,.066 if driving else .044),m,.009,(t,0,0))
        cyl('Hub',(s*1.069,y,radius),radius*.191,.222,azure,X,.016)
        if driving:
            cyl('Axle cap',(s*1.19,y,radius),.10,.044,steel,X,.008)
        else:
            cyl('Centre',(s*1.162,y,radius),.121,.044,gun,X,.008)
for i,(y,rad) in enumerate(rig['carrying']):
    group('Gcarry'+str(i),(0,y,rad))
    rolling_pair(y,rad,False)
for j,y in enumerate(rig['driverY']):
    group('Gw'+str(j),(0,y,r))
    rolling_pair(y,r,True)
    for side,s in enumerate((1,-1)):
        pose=rig['rest'][side]
        a=pose['phase']
        py,pz=pose['pins'][j]
        box('Crank web',(1.132*s,(py+y)/2,(pz+r)/2),(.126,rig['throwRadius'],.216),azure,.026,(a,0,0))
        cyl('Crank boss',(1.157*s,py,pz),.144,.112,azure,X,.015)
        cyl('Crankpin',(1.23*s,py,pz),.086,.199,gun,X,.011)
        weight=[(y+k*cos(t),r+k*sin(t)) for k,extent,sign in ((.901,.832,1),(.696,.561,-1))
                for t in arc(a+pi-extent*sign,a+pi+extent*sign,18)]
        slab('Balance weight',weight,1.031*s,1.164*s,m=azure,b=.017)

def motion(side,p):
    s=1 if side==0 else -1
    def piece(name,pin):
        group('Gear'+name+str(side),(0,*pin))
    def bar(name,x,u,v,width,depth,metal=nickel,flute=True):
        dy,dz=v[0]-u[0],v[1]-u[1]
        l=math.hypot(dy,dz)
        mid_y,mid_z=(u[0]+v[0])/2,(u[1]+v[1])/2
        rotation=(atan2(dz,dy),0,0)
        box(name,(s*x,mid_y,mid_z),(depth,l,width),metal,min(.012,width*.11),rotation)
        if flute:
            box('Milled flute',(s*(x+depth/2+.001),mid_y,mid_z),(.005,l-.29,width*.32),blued,.002,rotation)
    def joint(x,pos,radius,depth=.083,cap=True):
        cyl('Joint',(s*x,*pos),radius,depth,nickel,X,.009,24)
        if cap:
            cyl('Bush',(s*(x+depth/2),*pos),radius*.75,.018,bearing,X,.004,20)
            cyl('Cotter',(s*(x+depth/2+.018),*pos),radius*.476,.028,gun,X,.003,6)
    pin=p['crank']
    cross=p['crosshead']
    piece('Coupling',pin)
    for i,pt in enumerate(p['pins']):
        joint(1.269,pt,.129,.081,i!=1)
        if i: bar('Side rod',1.265,p['pins'][i-1],pt,.123,.064)
    piece('Main',pin)
    bar('Connecting rod',1.419,pin,cross,.132,.076)
    joint(1.409,pin,.145,.145,False)
    # The outer cap belongs to the slide. The connecting rod ends behind it.
    joint(1.426,cross,.087,.11,False)
    piece('Slide',cross)
    box('Slipper',(1.409*s,cross[0],1.111),(.174,.346,.086),nickel,.012)
    box('Crosshead block',(1.368*s,cross[0],.999),(.106,.262,.18),satin,.02)
    cyl('Piston rod',(1.422*s,cross[0]-.836,.966),.049,1.75,nickel,Y)
    bar('Drop arm',1.507,cross,p['drop'],.079,.044,satin,False)
    joint(1.493,cross,.079,.053)
    piece('Return',pin)
    bar('Return crank',1.529,pin,p['eccentric'],.119,.061,satin,False)
    joint(1.529,pin,.105,.093)
    joint(1.533,p['eccentric'],.074,.095,False)
    piece('Eccentric',p['eccentric'])
    bar('Eccentric rod',1.597,p['eccentric'],p['heel'],.085,.045)
    joint(1.596,p['eccentric'],.071,.055)
    joint(1.599,p['heel'],.071,.066)
    piece('Rocker',p['trunnion'])
    # Two cheeks following a circular slot of radius equal to the radius rod.
    def slot(z,dy):
        a=p['rock']
        y=dy+sqrt(rig['radiusLength']**2-z*z)-rig['radiusLength']
        return (p['trunnion'][0]+y*cos(a)-z*sin(a),p['trunnion'][1]+y*sin(a)+z*cos(a))
    for k in (-1,1):
        poly=[slot(z,k*.056+j*.023) for j in (1,-1) for z in arc(-.416,.258,18)[::j]]
        slab('Expansion link',poly,1.492*s,1.559*s,satin,b=.006)
    bar('Foot',1.521,slot(-.399,0),p['heel'],.127,.076,satin,False)
    bar('Crown',1.52,slot(.256,-.064),slot(.256,.064),.049,.073,satin,False)
    joint(1.519,p['trunnion'],.083,.084,False)
    joint(1.535,p['heel'],.081,.091,False)
    piece('Radius',p['die'])
    bar('Radius rod',1.675,p['die'],p['head'],.069,.043)
    joint(1.631,p['die'],.059,.156)
    joint(1.667,p['head'],.055,.065)
    piece('Lever',p['foot'])
    bar('Combination lever',1.603,p['foot'],p['head'],.071,.05,satin,False)
    joint(1.603,p['head'],.051,.075,False)
    joint(1.605,p['valve'],.058,.064)
    joint(1.601,p['foot'],.066,.081)
    piece('Union',p['drop'])
    bar('Union link',1.555,p['drop'],p['foot'],.066,.044)
    joint(1.55,p['drop'],.072,.072)
    joint(1.552,p['foot'],.057,.05,False)
    piece('Stem',p['valve'])
    cyl('Valve spindle',(s*1.524,p['valve'][0]-.376,p['valve'][1]),.033,.758,nickel,Y)
    joint(1.526,p['valve'],.064,.099,False)

for i,pose in enumerate(rig['rest']):
    motion(i,pose)
