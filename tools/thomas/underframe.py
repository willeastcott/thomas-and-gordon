C=foot
# Swan-neck running board with dropped buffer beams.
def deckheight(y):
    f=min(1,max(0,(-y-2.423)/.653))
    r=min(1,max(0,(y-2.73)/.432))
    return 1.534-.401*f*f*(3-2*f)-.341*r*r*(3-2*r)
ys=[-3.52]+arc(-3.076,-2.423,30)+arc(2.73,3.162,26)+[3.52]
def board(name,x0,x1,lower,upper,m,b):
    poly=[(y,deckheight(y)+lower) for y in ys]+[(y,deckheight(y)+upper) for y in ys[::-1]]
    o=slab(name,poly,x0,x1,m,b=b)
    for f in o.data.polygons:
        if abs(f.normal.z)>.1:f.use_smooth=True
    return o
board('Running board  •  white deck',-1.534,1.534,-.064,.0,ivory,.011)
board('Main soleplate',-.892,.892,-.188,-.064,black,.012)
box('Underframe  •  centre girder',(0,.746,.967),(1.389,6.395,.69),graphite,.055)
for s in (-1,1):
    board('Valance'+side(s),s*1.341,s*1.533,-.197,-.062,red,.011)
    board('Inside frame'+side(s),s*.695,s*.849,-.74,-.155,black,.016)
    # Keep the outer edge fixed and clear the trailing crank at every angle.
    box('Cab step drop'+side(s),(s*1.445,door_mid,1.032),(.078,.34,.697),shade,.016)
    for z in (.707,1.038):
        box('Cab step'+side(s),(s*1.497,door_mid,z),(.185,.451,.065),blue,.013)
        for k in range(5):
            box('Raised step tread',(s*1.497,door_mid+.08*(k-2),z+.033),(.144,.022,.013),gun,.005)
    # Front deck braces with brass foot plates.
    for x in (.384,1.048):
        wire('Deck rib',[(s*x,y,deckheight(y)+.008) for y in arc(-3.124,-2.51,48)],.025,graphite)
        box('Brace foot',(s*x,-3.123,1.151),(.082,.083,.045),gun,.009)
        cyl('Brace screw',(s*x,-3.123,1.177),.021,.014,steel,Z,.003,6)
    box('Sand box',(s*.986,-2.823,.757),(.265,.343,.383),black,.032)
    wire('Sand delivery',[(s*.99,-2.82,.687),(s*.99,-2.738,.42),(s*1.06,-2.24,.227),(s*1.06,-2.02,.132)],.028,gun,curved=True)
drive=rig['thomas']
axes=drive['axles']
R=drive['radius']
# Preserve tyre and rim section thickness as the wheel diameter changes.
rim=R-.055
C=wheels
for j,y in enumerate(axes):
    cyl('Axle  %02d'%(j+1),(0,y,R),.124,2.18,gun,X,.008)
    for s in (-1,1):
        C=wheels
        # Quartered crank pins. Every wheel has its own axle-centred pivot.
        pivot=put(('Leading','Centre','Trailing')[j]+' driver'+side(s),None,(drive['lateral']*s,y,R))
        pivot.empty_display_type='PLAIN_AXES'
        pivot.empty_display_size=.18
        parts=[]
        def part(o):
            o.parent=pivot
            o.location-=pivot.location
            return o
        def wheelring(name,x,outer,inner,width,m,b=.006):
            return part(ring(name,(s*x,y,R),outer,inner,width,m,X,b,96))
        def hub(name,x,r,w,m,b=.008):
            return part(cyl(name,(s*x,y,R),r,w,m,X,b))
        wheelring('Tyre  •  rolled steel',1.064,R,R-.074,.187,steel,.01)
        wheelring('Tyre  •  flange',.949,R+.051,R-.067,.055,gun,.013)
        wheelring('Wheel rim',1.073,rim,rim-.087,.181,rimblue,.013)
        wheelring('Outer bead',1.163,rim+.003,rim-.028,.02,blue,.005)
        wheelring('Inner bead',1.15,rim-.069,rim-.092,.027,blue,.005)
        hub('Wheel boss',1.074,.167,.196,rimblue,.014)
        hub('Hub collar',1.171,.12,.034,blue)
        hub('Axle end',1.198,.08,.026,gun)
        hub('Axle plug',1.214,.051,.011,steel,.003)
        a=drive['phase'] if s==1 else drive['phase']-pi/2
        for t in (a+k*tau/16 for k in range(16)):
            # Flared cast spoke with fillets at the hub and rim.
            verts=[]
            for rad,dx in [(.126,-.048),(.21,-.032),(rim-.173,-.025),(rim-.068,-.043),(rim-.068,.043),(rim-.173,.025),(.21,.032),(.126,.048)]:
                verts.append((y+rad*cos(t)-dx*sin(t),R+rad*sin(t)+dx*cos(t)))
            part(slab('Wheel spoke',verts,1.023*s,1.134*s,rimblue,b=.011))
        # Crescent balance weight opposite each crank.
        pts=[(y+(rim-.064)*cos(t),R+(rim-.064)*sin(t)) for t in arc(a+pi-.86,a+pi+.86,30)]
        pts+=[(y+(rim-.227)*cos(t),R+(rim-.227)*sin(t)) for t in arc(a+pi+.59,a+pi-.59,24)]
        part(slab('Balance weight',pts,1.031*s,1.146*s,rimblue,b=.012))
        ypin=y+drive['crank']*cos(a)
        zpin=R+drive['crank']*sin(a)
        part(box('Crank web',(1.133*s,(y+ypin)/2,(R+zpin)/2),(.082,.327,.218),rimblue,.03,(a,0,0)))
        part(cyl('Crank boss',(1.132*s,ypin,zpin),.139,.119,blue,X,.013))
        part(cyl('Crank pin',(1.235*s,ypin,zpin),.087,.206,gun,X,.009))
        C=rods
        # Bolted rod joint
        cyl('Big end',(s*1.261,ypin,zpin),.14,.097,steel,X,.012)
        cyl('Oiled bearing',(s*1.316,ypin,zpin),.099,.028,gun,X,.005)
        ring('Bronze bush',(s*1.335,ypin,zpin),.083,.062,.015,brass,X,.003,48)
        cyl('Lock nut',(s*1.351,ypin,zpin),.067,.041,steel,X,.005,6)
        cyl('Cotter pin',(s*1.377,ypin,zpin),.026,.011,graphite,X,.003,24)
        if j<2:
            length=axes[j+1]-y
            box('Coupling rod',(s*1.255,ypin+length*.5,zpin),(.078,length,.121),steel,.013)
            box('Rod  •  milled flute',(s*1.295,ypin+length*.5,zpin),(.006,length-.376,.044),gun,.002)
            for k in (-1,1):
                cyl('Rod flute  •  end',(s*1.295,ypin+length*.5+k*(length-.376)/2,zpin),.022,.006,gun,X,0,24)
        # Brake blocks hang behind the driving wheels.
        if j<2:
            link('Brake hanger',(s*1.066,y+R+.165,1.375),(s*1.066,y+R+.085,R-.087),.048,gun,.006)
            shoe=[(y+r*cos(t),R+r*sin(t)) for r,angles in ((R+.105,arc(-.31,.31,12)),(R+.027,arc(.31,-.31,12))) for t in angles]
            slab('Brake shoe',shoe,s*1.001,s*1.133,graphite,b=.009)
            cyl('Brake pivot',(s*1.129,y+R+.069,R+.003),.049,.057,steel,X,.005,6)

C=buffer
# Match the E2's roughly one head diameter of projection from the beam.
# The ram runs inside the stock even at full extension.
head_y=drive['frontReach']-.04
for s in (-1,1):
    z=.845 if s==-1 else .9
    y=3.428*s
    box('Front buffer beam' if s==-1 else 'Rear buffer beam',(0,y,z),(3.069,.191,.458),red,.017)
    for k in (-1,1):
        x=.998*k
        cyl('Buffer  •  mounting flange',(x,s*3.543,z),.162,.052,red,Y,.006)
        cyl('Buffer  •  stock',(x,s*3.661,z),.105,.228,red,Y,.009)
        cyl('Buffer  •  ram',(x,s*(head_y-.125),z),.074,.25,gun,Y,.005)
        for t in (pi/4,3*pi/4,5*pi/4,7*pi/4):
            cyl('Buffer bolt',(x+.133*cos(t),s*3.573,z+.133*sin(t)),.017,.02,red,Y,.003,6)
        turn('Buffer  •  convex head',(x,s*head_y,z),[
            (.086,-.056),(.112,-.038),(.18,-.03),(.237,-.022),(.247,-.015),
            (.247,.008),(.24,.017),(.182,.029),(.096,.037),(.035,.04)],black,(-s*pi/2,0,0),96)
        for xx in (.49,1.431):
            for dz in (-.148,.148):
                oval('Beam fastener',(xx*k,3.519*s,z+dz),(.023,.017,.023),red,20)
    # Coupling hook with screw link, and flexible vacuum hose.
    box('Draw plate',(0,s*3.54,z),(.32,.058,.24),graphite,.034)
    for xx in (-.117,.117):
        for zz in (-.078,.078):
            cyl('Draw plate bolt',(xx,s*3.575,z+zz),.022,.028,gun,Y,.004,6)
    hook=[(3.535,.066),(3.715,.066),(3.788,.027),(3.844,.039),(3.855,.128),(3.895,.167),(3.946,.14),(3.948,.031),(3.867,-.079),(3.795,-.104),(3.624,-.057),(3.535,-.063)]
    slab('Draw hook',[(u*s,v+z) for u,v in hook],-.051,.051,gun,b=.013)
    wire('Upper shackle',[(.113*cos(a),s*(3.772+.058*sin(a)),z-.103+.214*sin(a)) for a in arc(0,tau,52)[:-1]],.026,gun,True)
    cyl('Cross pin',(0,s*3.718,z-.307),.047,.298,gun,X,.008)
    cyl('Turnbuckle',(0,s*3.705,z-.395),.039,.195,graphite,Z,.005,8)
    wire('Lower shackle',[(.084*cos(a),s*(3.677+.039*sin(a)),z-.503+.107*sin(a)) for a in arc(0,tau,44)[:-1]],.019,gun,True)
    x=.403*s
    cyl('Brake hose flange',(x,s*3.551,z+.046),.091,.072,black,Y,.011)
    def hose(t):
        return Vector((x,s*(3.564+.177*sin(1.226*pi*t)-.161*t*t),z+.046+.64*sin(t*1.98)))
    wire('Vacuum brake hose',[hose(t) for t in arc(0,1,80)],.041,rubber)
    for t in arc(.11,.47,10):
        d=hose(t+.001)-hose(t-.001)
        tor('Hose rib',hose(t),.042,.006,graphite,d.to_track_quat('Z','Y').to_euler(),24,8)
    cyl('Hose dock',(x,hose(1).y,z+.456),.057,.368,black,Z,.008,32)
    cyl('Hose ferrule',(x,hose(1).y,z+.6),.064,.074,gun,Z,.004,32)
    # White oil lamp with a glazed bullseye and loop handle
    if s==-1:
        x,y,base=-1.249,-3.274,deckheight(-3.274)
        box('Lamp foot',(x,y,base+.029),(.32,.263,.062),ivory,.015)
    else:
        # The tail lamp hangs from a short iron on the bunker centreline.
        x,y,base=0,rear_y+.169,lamp_height-.208
        box('Lamp iron bracket',(x,rear_y+.04,base+.145),(.092,.092,.264),black,.009)
        cyl('Lamp foot',(x,y,base+.01),.102,.104,ivory,Z,.009)
    turn('Oil lamp  •  body',(x,y,base),[(.141,.053),(.141,.081),(.127,.094),(.123,.292),(.115,.312),(.074,.332),(.067,.37),(.086,.38),(.086,.407),(.077,.416)],ivory)
    tor('Lamp collar',(x,y,base+.341),.073,.008,brass)
    cyl('Lamp bezel',(x,y+s*.124,base+.208),.128,.111,ivory,Y,.016)
    tor('Lamp  •  brass rim',(x,y+s*.178,base+.208),.106,.013,brass,Y)
    oval('Lamp  •  lens',(x,y+s*.178,base+.208),(.095,.041,.095),lens if s==-1 else ruby,48)
    if s==-1:
        wire('Lamp handle',[(x+.12*cos(t),y,base+.303+.201*sin(t)) for t in arc(0,pi,24)],.012,ivory)
    else:
        loop=[(-.09,.312)]+[(-.052+.038*cos(a),.505+.038*sin(a)) for a in arc(pi,pi/2,6)]
        wire('Lamp handle',[(x+dx,y,base+dz) for dx,dz in loop]+
             [(x-dx,y,base+dz) for dx,dz in reversed(loop)],.017,ivory)
