"""Running plate and beam fittings for the miniature in the story.
Adapt the imported display model without altering the separate source library.
"""
def running_plate():
    global C
    # Use the original sweep at the front only. The rear valance meets the
    # vertical buffer beam at a square corner, with no dip under the bunker.
    def remove(collection,prefixes):
        for obj in list(collection.objects):
            if obj.name.startswith(prefixes):
                bpy.data.objects.remove(obj,do_unlink=True)

    def level(y):
        return deckheight(min(0,y))

    def deck(name,x1,x2,lower,upper,end,material,bevel):
        section=[(y,level(y)) for y in [-3.52,*arc(-3.076,-2.423,30),end+rear_extension]]
        poly=[(y,z+lower) for y,z in section]+[(y,z+upper) for y,z in reversed(section)]
        part=slab(name,poly,x1,x2,material,b=bevel)
        for f in part.data.polygons:
            if abs(f.normal.z)>.1: f.use_smooth=True

    remove(foot,('Running board','Main soleplate','Valance','Inside frame',
                 'Deck rib','Brace foot','Brace screw'))
    remove(buffer,('Rear buffer beam',))
    C=foot
    deck('Running board  •  white deck',-1.534,1.534,-.064,0,3.52,ivory,.011)
    deck('Main soleplate',-.892,.892,-.188,-.064,3.337,black,.012)
    for s in (-1,1):
        deck('Valance'+side(s),s*1.341,s*1.533,-.197,-.062,3.339,red,.011)
        deck('Inside frame'+side(s),s*.695,s*.849,-.74,-.155,3.334,black,.016)

        # Thin vertical plates viewed edge-on from the front. The top turns
        # down in a radius at the leading end. The heel enters the saddle.
        edge=[(-3.369,1.12),(-3.369,1.257)]
        edge.extend([(-3.076-.293*cos(a),1.257+.296*sin(a)) for a in arc(0,pi/2,18)[1:]])
        heel=saddle_front+.075
        edge.extend([(heel,1.553),(heel,level(heel)-.011)])
        edge.extend([(y,level(y)-.011) for y in arc(heel,-3.076,32)[1:]])
        slab('Front frame plate'+side(s),edge,s*.466,s*.518,black,b=.006)

    # Straight sheet edges and unbroken lining above the level rear deck.
    C=bunker
    # Move the coal space, rear sheet and side rails together. Only the side
    # panels continue forward below the extended open cab window.
    for obj in bunker.objects:
        obj.location.y+=rear_extension
    cheek_end=3.216+rear_extension
    lining_start=door_back+lining_inset
    lining_end=cheek_end-lining_inset
    for s in (-1,1):
        box('Bunker cheek'+side(s),(s*1.3685,(door_back+cheek_end)/2,2.35),
            (.099,cheek_end-door_back,1.632),blue,.015)
        border=[(lining_start,lining_bottom),(lining_end,lining_bottom),
                (lining_end,lining_top),(lining_start,lining_top)]
        pathstrip('Bunker lining'+side(s),border,lining_width,stripe,0,1.424*s)

    C=buffer
    box('Rear buffer beam',(0,3.428,1.071),(3.069,.191,.8),red,.017)
    # Keep the fittings centred at the original buffer height. Lift the
    # return end of the rear vacuum pipe above the higher deck.
    def aft(obj):
        if obj.type=='CURVE':
            return obj.data.splines[0].points[0].co.y>0
        return obj.location.y>0

    lamp_x=1.109
    for o in list(buffer.objects):
        if o.name.startswith(('Lamp','Oil lamp')) and not aft(o):
            o.location+=Vector((1.249-lamp_x,-.067,0))
        elif o.name.startswith(('Vacuum brake hose','Hose rib','Hose dock','Hose ferrule')) and aft(o):
            bpy.data.objects.remove(o,do_unlink=True)

    def rear_hose(t):
        return Vector((.403,3.564+.177*sin(1.226*pi*t)-.117*t*t,.946+.921*sin(t*1.98)))
    wire('Vacuum brake hose',[rear_hose(t) for t in arc(0,1,64)],.041,rubber)
    for t in arc(.11,.47,10):
        d=rear_hose(t+.001)-rear_hose(t-.001)
        tor('Hose rib',rear_hose(t),.042,.006,graphite,d.to_track_quat('Z','Y').to_euler(),24,8)
    cyl('Hose dock',(.403,rear_hose(1).y,1.639),.057,.241,black,Z,.008,32)
    cyl('Hose ferrule',(.403,rear_hose(1).y,1.769),.064,.074,gun,Z,.004,32)

    # Carry every rear beam fitting, including the draw hook and hose,
    # with the new deck end. The front rams travel independently.
    for obj in buffer.objects:
        if aft(obj):
            obj.location.y+=rear_extension

    # Three matching sockets across the front beam. The white lamp slips
    # down over the left iron. Only the centre and right blades are exposed.
    for i,x in enumerate((-lamp_x,0,lamp_x)):
        box('Lamp iron foot',(x,-3.341,1.146),(.104,.153,.032),black,.007)
        box('Lamp iron blade',(x,-3.372,1.329),(.051,.042,.377),graphite,.006)
        cyl('Lamp iron rivet',(x,-3.296,1.165),.018,.012,gun,Z,.002,8)

running_plate()
