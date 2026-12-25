"""The arrival station. Local X=0 is the platform façade, facing the line."""
start('17   Wayside booking hall',(-48,0,0))
group('Wayside')

def wayside():
    paving=1.0905
    sash=paint('Painted sash','F4E8C9')
    sandstone=paint('Window dressings','D7B787')
    trim=paint('Deep green joinery','214940')
    pane=paint('Reflected skylight','425966')
    tile=paint('Welsh slate','414956')
    roof=paint('Canopy green','365951')
    # One central two-storey booking hall and a lower wing on either side.
    # Keep a solid spandrel behind the canopy between the two storeys.
    box('Station masonry',(-3.2,0,2.626),(6.4,38.4,6.052),brick)
    box('Stone base',(-3.2,0,1.235),(6.55,38.54,.399),sandstone)
    box('Upper floor',(-3.2,0,7.049),(6.4,12.8,2.868),brick)
    box('Belt course',(-3.2,0,5.628),(6.64,38.59,.186),plaster)
    for side in (-1,1):
        for i in range(10):
            box('Corner stone',(-.102,side*(19.135-.05*(i%2)),1.63+i*.409),
                (.298+.101*(i%2),.316+.119*(i%2),.373),sandstone)
        box('Pilaster',(-.048,side*6.4,3.456),(.301,.417,4.14),brick)
        box('Capital',(-.018,side*6.4,5.444),(.34,.548,.21),sandstone)
        for y,top in ((side*16.95,8.255),(side*5.36,10.744)):
            box('Stack',(-3.2,y,top-1.172),(.86,1.15,2.365),brick)
            box('Chimney cap',(-3.2,y,top),(.983,1.321,.178),sandstone)
            for d in (-.287,.287):
                cyl('Chimney pot',(-3.2,y+d,top+.408),.189,.678,wood,Z,0,12)
                cyl('Pot rim',(-3.2,y+d,top+.721),.217,.129,brick,Z,0,12)
                cyl('Flue',(-3.2,y+d,top+.788),.147,.013,graphite,Z,0,12)

    for wing in (-1,0,1):
        y=wing*12.8
        top=5.669 if wing else 8.476
        length=12.77 if wing else 13.46
        centre=wing*13.053
        slab('Brick gable',[(-6.4,top),(-3.2,top+1.609),(0,top)],y-6.4,y+6.4,brick,1)
        box('Ridge tiles',(-3.2,centre,top+1.739),(.24,length+.049,.201),tile,.019)
        for pitch in (-1,1):
            box('Slate roof',(-3.2+pitch*1.751,centre,top+.827),
                (3.973,length,.181),tile,0,(0,pitch*.469,0))
            box('Eaves',(-3.2+pitch*3.436,centre,top-.119),(.142,length+.011,.213),sash)
            for end in (wing,) if wing else (-1,1):
                box('Bargeboard',(-3.2+pitch*1.753,centre+end*length/2,top+.797),
                    (3.985,.126,.209),plaster,0,(0,pitch*.469,0))

    def window_bay(y,level):
        box('Window reveal',(.016,y,level),(.103,1.69,2.112),trim)
        box('Lower pane',(.068,y,level-.482),(.055,1.485,.964),glass)
        box('Upper pane',(.068,y,level+.478),(.059,1.485,.955),pane)
        for side in (-1,1):
            box('Jamb',(.099,y+side*.779,level),(.103,.111,2.023),sash)
            box('Sash rail',(.105,y,level+side*.96),(.102,1.528,.093),sash)
        box('Meeting rail',(.12,y,level),(.121,1.548,.085),sash)
        box('Glazing bar',(.107,y,level),(.072,.055,1.876),sash)
        box('Drip sill',(.097,y,level-1.101),(.345,1.927,.157),sandstone,.014)
        box('Stone lintel',(.053,y,level+1.126),(.242,1.93,.185),sandstone)
        box('Keystone',(.121,y,level+1.158),(.158,.268,.268),plaster)

    for y,room in ((12.8,'WAITING ROOM'),(0,'BOOKING OFFICE'),(-12.8,'PARCELS')):
        for offset in (-4.86,-2.47,2.47,4.86):
            window_bay(y+offset,paving+1.943)
        box('Threshold',(.173,y,paving+.039),(.446,2.264,.081),sandstone)
        box('Door surround',(.035,y,paving+1.531),(.228,2.188,3.026),plaster)
        box('Double doors',(.126,y,paving+1.48),(.137,1.945,2.839),trim)
        for side in (-1,1):
            u=y+side*.481
            box('Recessed panel',(.199,u,paving+.632),(.026,.747,.854),green)
            box('Door light',(.194,u,paving+1.831),(.058,.743,1.257),glass)
            box('Fanlight',(.196,u,paving+2.687),(.051,.875,.242),pane)
            box('Muntin',(.226,u,paving+1.831),(.036,.054,1.291),sash)
            box('Crossbar',(.228,u,paving+1.987),(.041,.754,.049),sash)
            sph('Door knob',(.243,y+side*.121,paving+1.128),.065,gold,10)
        box('Door stile',(.201,y,paving+1.497),(.077,.067,2.817),iron)
        box('Room sign frame',(.083,y,4.536),(.203,3.474,.587),sash)
        box('Room sign',(.187,y,4.536),(.055,3.354,.476),trim)
        label(room,(.225,y,4.536),.303,ivory)
    for y in (-4.86,-2.47,0,2.47,4.86):
        window_bay(y,7.052)
    for side in (-1,1):
        for x in (-1.71,-4.69):
            window(19.215*side,x,paving+1.941,1.33,1.92)
            box('Gable sill',(x,19.28*side,paving+.893),(1.691,.293,.165),sandstone)

    # A shallow fall from the wall plate to the gutter, with a folded
    # standing seam on each sheet and a cut timber valance at the eaves.
    box('Wall plate',(.119,0,5.161),(.312,39.446,.268),trim)
    box('Canopy sheet',(2.626,0,5.133),(5.317,39.64,.125),roof,0,(0,.078,0))
    for i in range(45):
        box('Standing seam',(2.632,(i-22)*.892,5.204),(5.283,.044,.052),iron,0,(0,.078,0))
    box('Rain gutter',(5.283,0,4.957),(.162,39.747,.159),trim)
    box('Fascia',(5.188,0,4.791),(.134,39.566,.235),sash)
    for i in range(96):
        y=(i-47.5)*.411
        slab('Valance',[(y-.201,4.708),(y+.201,4.708),(y+.201,4.587),
                        (y+.11,4.486),(y,4.444),(y-.11,4.486),(y-.201,4.587)],5.116,5.226,sash)
    for j in range(-3,4):
        y=j*6.1
        box('Canopy beam',(2.619,y,4.975),(5.191,.125,.23),plaster,0,(0,.078,0))
        for radius,height,level,colour in ((.105,3.864,3.004,iron),(.186,.565,1.356,trim),
                                           (.156,.104,1.677,sash),(.174,.251,4.719,green),
                                           (.207,.098,4.855,sash)):
            cyl('Canopy column',(2.287,y,level),radius,height,colour,Z,0,12)
        for sign in (-1,1):
            x=2.287+sign*1.147
            link('Knee brace',(2.287,y,3.837),(x,y,5.159-.078*x),.061,trim,0,8)
    for y in (-19.71,19.71):
        box('End fascia',(2.619,y,5.071),(5.268,.143,.26),sash,0,(0,.078,0))

wayside()
