"""A first-series style seven-plank mineral wagon. Rail datum Z = 0."""
start('14   Mineral wagon',(15,0,0))
group('Mineral')
planks = [paint('Weathered oak '+str(i),c) for i,c in enumerate(
    ('817971','776E66','80766C','857D72','7A706A','786E65','82786F'))]
strap = paint('Door irons','484440',.58,.22)
pin = paint('Worn bolt heads','94897A',.46,.32)
frame = paint('Oil and soot','383434',.57,.14)
tyre = paint('Dark iron tyres','626064',.36,.56)

# Sills alongside the wheels, with the floor above the flanges. The buffer
# centres stay at the same coupling height as the engines and coaches.
box('Floor',(0,0,1.219),(2.93,6.305,.146),planks[1],.017)
for s in (-1,1):
    box('Solebar',(s*1.314,0,1.023),(.214,6.106,.266),frame,.012)
    box('Bottom flange',(s*1.321,0,.898),(.229,6.067,.037),strap)
    box('Headstock',(0,s*3.122,1.008),(2.908,.179,.331),frame,.013)
    for x in (-1.04,1.04):
        box('Buffer base',(x,s*3.224,.966),(.319,.064,.316),strap,.018)
        cyl('Buffer housing',(x,s*3.304,.962),.121,.158,graphite,Y,.01,16)
        cyl('Ram',(x,s*3.416,.962),.079,.146,tyre,Y,.007,12)
        cyl('Buffer head',(x,s*3.507,.962),.212,.066,frame,Y,.016,24)
    box('Draw plate',(0,s*3.229,1.015),(.332,.061,.295),black,.016)
    wire('Draw hook',[(0,s*3.214,1.008),(0,s*3.379,1.008),(0,s*3.447,1.121),
        (0,s*3.487,1.095)],.049,strap,curved=True)
    for j in range(3):
        wire('Chain',[(.072*cos(a) if j!=1 else 0,s*(3.348+(.064*cos(a) if j==1 else 0)),
            .912-.185*j+.123*sin(a)) for a in arc(0,tau,14)],.021,tyre)
    # End door is one board lower. A metal rail runs through the hinge eyes.
    for j in range(7):
        z=1.406+.234*j
        box('Side board',(s*1.406,0,z),(.124,6.271,.228),planks[j],.008)
        if j<6: box('End board',(0,s*3.086,z),(2.705,.127,.227),planks[(j+3)%7],.007)
    for x in (-1.366,0,1.366):
        box('End upright',(x,s*3.162,2.067),(.113,.064,1.592),strap,.009)
        for z in (1.39,1.884,2.563,2.826):
            cyl('Rivet',(x,s*3.2,z),.031,.028,pin,Y,0,8)
        cyl('Hinge eye',(x,s*3.156,2.827),.068,.148,frame,X,.007,12)
    cyl('End rail',(0,s*3.156,2.827),.037,2.943,tyre,X,0,12)
    for k in (-1,1):
        for y in (.924*k,3.051*k):
            box('Corner and door straps',(s*1.481,y,2.095),(.06,.121,1.633),strap,.009)
            for j in range(7):
                cyl('Coach bolt',(s*1.521,y,1.394+j*.234),.025,.028,pin,X,0,8)
        # Diagonal plate and the strap hinges on the drop-side door.
        coords=[(k*u,z) for u,z in ((.965,1.301),(1.136,1.301),(3.027,2.756),(3.027,2.887))]
        slab('Diagonal iron',coords,s*1.463,s*1.497,strap,0,.006)
        for j in range(1,6):
            cyl('Brace bolt',(s*1.501,k*(1.015+.293*j),1.326+.219*j),.025,.027,pin,X,0,8)
        box('Strap hinge',(s*1.494,.598*k,1.744),(.051,.108,.924),strap,.009)
        cyl('Hinge knuckle',(s*1.506,.598*k,1.293),.069,.247,frame,Y,.012,12)
        for z in (1.429,1.973,2.157): cyl('Bolt',(s*1.528,.598*k,z),.026,.028,pin,X,0,8)
    # V hanger and long brake lever on the outside of the solebar.
    for k in (-1,1):
        link('Hanger',(s*1.329,.41*k,.938),(s*1.329,0,.386),.048,strap,0,8)
    cyl('Brake pivot',(s*1.382,0,.425),.088,.355,tyre,X,.008,12)
    wire('Handbrake',[(s*1.519,0,.425),(s*1.519,1.875*s,.956),(s*1.544,2.721*s,.963)],.041,strap)
    box('Ratchet',(s*1.501,2.46*s,.864),(.076,.097,.642),frame,.008)

for y in (-1.845,1.845):
    cyl('Axle',(0,y,.505),.081,2.669,graphite,X,0,16)
    for s in (-1,1):
        ring('Tyre',(s*1.065,y,.505),.505,.414,.181,tyre,X,.009,36)
        ring('Flange',(s*.961,y,.505),.557,.418,.047,graphite,X,.007,36)
        cyl('Wheel boss',(s*1.077,y,.505),.149,.23,frame,X,.011,18)
        for j in range(8):
            a=j*pi/4
            box('Wheel spoke',(s*1.063,y+.275*cos(a),.505+.275*sin(a)),(.09,.332,.072),frame,.007,(a,0,0))
        for k in (-1,1):
            link('Axle guard',(s*1.276,y+.438*k,.936),(s*1.276,y+.133*k,.298),.052,frame,0,8)
            box('Spring hanger',(s*1.341,y+.655*k,.838),(.131,.103,.233),strap,.012)
        for j in range(3):
            reach=.673-.093*j
            wire('Leaf spring',[(s*1.357,y+reach*t,.651+.044*j+.117*t*t)
                for t in arc(-1,1,6)],.031,frame if j!=1 else tyre)
        box('Axlebox',(s*1.351,y,.479),(.285,.352,.339),graphite,.034)
        box('Axlebox lid',(s*1.492,y,.499),(.049,.291,.226),strap,.019)
        box('Oil cap',(s*1.507,y,.617),(.085,.301,.058),tyre,.008)

# A distinct load lets the yard vary the height and orientation of the coal.
group('MineralLoad')
coaltones=[paint('Anthracite '+str(i),c,.44,.17) for i,c in enumerate(
    ('24242A','27282E','35363B','191B21','303035'))]
def coal_load():
    rng=np.random.default_rng(763)
    box('Coal bed',(0,0,2.299),(2.704,6.077,.588),coaltones[0])
    vs=[]; fs=[]
    for i in range(11):
        for j in range(23):
            x=(i-5)*.236+rng.uniform(-.041,.041)
            y=(j-11)*.254+rng.uniform(-.048,.048)
            h=2.634+.532*(1-(x/1.39)**2)*(1-(y/3.08)**2)+rng.uniform(-.048,.056)
            if i and j:
                k=len(vs)
                fs.extend([(k-24,k-1,k),(k-24,k,k-23)])
            vs.append((x,y,h))
            chips=[]
            theta=rng.random()*tau
            for z,r in ((-.137,.176),(.084,.125)):
                for a in range(5):
                    ang=theta+a*tau/5+rng.uniform(-.24,.24)
                    rad=r*rng.uniform(.77,1.25)
                    chips.append((x+rad*cos(ang),y+rad*sin(ang),h+z+rng.uniform(-.065,.055)))
            chips.append((x+.036,y,h+rng.uniform(.101,.191)))
            facets=[(4,3,2,1,0)]
            for a in range(5):
                b=(a+1)%5
                facets.extend(((a,b,b+5),(a,b+5,a+5),(a+5,b+5,10)))
            geo('Lump',chips,facets,coaltones[rng.integers(len(coaltones))])
    geo('Heap',vs,fs,coaltones[3])
coal_load()
