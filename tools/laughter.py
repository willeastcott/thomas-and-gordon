"""Close-up figures on the platform. Head and open smile have separate pivots."""
def laughing_figure(title,jacket,walking_parts):
    for s in (-1,1):
        link('Collar',(s*.103,-.113,1.516),(s*.039,-.172,1.409),.031,cream,0,10)
    if title!='Visitor':
        slab('Tie',[(-.045,1.43),(0,1.476),(.045,1.43),(.015,1.403),(.055,1.222),
                    (0,1.177),(-.055,1.222),(-.015,1.403)],-.215,-.183,claret if title=='Clerk' else gold,1)
    if title=='Porter':
        box('Pocket',(-.163,-.166,1.349),(.104,.033,.061),jacket,.014)
        box('Badge',(-.163,-.187,1.38),(.121,.017,.023),brass,.012)
    register(title,[o for o in C.objects if o not in walking_parts])
    group(title+'Head',(0,0,1.539))
    skinmat=paint(title+' complexion',{'Clerk':'C58B68','Visitor':'EAB48F','Porter':'D29C76'}[title])
    hair=paint(title+' hair','5E3824' if title=='Visitor' else '3A2C22')
    oval('Head',(0,0,1.733),(.205,.194,.233),skinmat,24)
    oval('Hair',(0,.058,1.79),(.212,.171,.187),hair,20)
    oval('Nose',(0,-.189,1.712),(.043,.047,.039),skinmat,16)
    for s in (-1,1):
        oval('Ear',(s*.198,0,1.718),(.037,.045,.06),skinmat,14)
        oval('Side lock',(s*.181,-.064,1.806),(.033,.048,.095),hair,16)
        oval('Cheek',(s*.106,-.131,1.681),(.066,.041,.046),skinmat,16)
        # Cheeks push the eyes into little crescents.
        wire('Laughing eyes',[(s*(.082+.032*t),-.181+.015*t,1.755-.014*t*t)
              for t in arc(-1,1,10)],.009,black)
        wire('Brow',[(s*(.085+.044*t),-.177+.021*t,1.807-.013*t*t-.009*t)
              for t in arc(-1,1,10)],.01,hair)
    if title=='Visitor':
        oval('Bun',(0,.169,1.713),(.152,.111,.157),hair,16)
        cyl('Brim',(0,-.024,1.897),.326,.039,cream,Z,.01,28)
        cyl('Straw hat',(0,0,1.958),.223,.153,cream,Z,.041,28)
        cyl('Ribbon',(0,0,1.935),.229,.045,claret,Z,.004,28)
        for t in range(6):
            a=t*tau/6
            sph('Petal',(.152+cos(a)*.045,-.181,1.959+sin(a)*.042),.032,ivory,12)
        sph('Centre',(.152,-.201,1.959),.029,gold,12)
    elif title=='Clerk':
        cyl('Bowler brim',(0,-.01,1.893),.267,.034,graphite,Z,.008,26)
        oval('Bowler',(0,0,1.928),(.222,.215,.178),graphite,24)
        cyl('Band',(0,0,1.93),.226,.053,black,Z,.004,24)
        for s in (-1,1):
            tor('Spectacles',(s*.088,-.188,1.746),.062,.007,brass,Y,20,6)
        link('Bridge',(-.034,-.195,1.748),(.034,-.195,1.748),.007,brass,0,8)
    else:
        cyl('Visor',(0,-.068,1.885),.229,.031,black,Z,.009,24)
        cyl('Uniform cap',(0,0,1.954),.243,.141,uniform,Z,.029,24)
        cyl('Band',(0,0,1.928),.25,.042,black,Z,.005,24)
        cyl('Badge',(0,-.246,1.947),.038,.017,brass,Y,.003,14)
    group(title+'Smile',(0,-.182,1.641))
    arcx=arc(-1,1,24)
    shape=[(.082*t,1.665+.01*t*t) for t in arcx]+[(.082*t,1.592+.078*t*t) for t in reversed(arcx)]
    slab('Open smile',shape,-.197,-.143,mouth,1,.004)
    teeth=[(.068*t,1.662+.009*t*t) for t in arcx]+[(.068*t,1.646+.018*t*t) for t in reversed(arcx)]
    slab('Teeth',teeth,-.201,-.189,ivory,1)
    oval('Tongue',(0,-.198,1.607),(.035,.007,.01),lake,16)

laughing_figure(title,jacket,walking_parts)
