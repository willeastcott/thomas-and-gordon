"""Shared turned cross section, with a bright shoulder and a radiused flange."""
tyre_steel=paint('Polished tyre steel','F1F4F7',.108,.96)

def turned_tyre(s,y,radius,thick):
    # Axial position and radius relative to the contact surface. Keep the
    # running radius on the rail centre and the lip inside the gauge.
    # A gentle crown on the outer face turns the reflection across the rim.
    profile=[(.925,-thick),(.925,.026),(.93,.041),(.94,.049),(.951,.049),
             (.96,.044),(.969,.024),(.978,.009),(.988,.003),(.999,0),
             (1.065,0),(1.142,-.003),(1.154,-.007),(1.164,-.015),
             (1.169,-.022),(1.172,-thick*.56),(1.169,-thick+.012),
             (1.163,-thick+.004),(1.149,-thick)]
    segments=96 if radius>.65 else 72
    section=[(radius+dr,s*x) for x,dr in profile[::s]]
    tyre=turn('Steel tread and flange',(0,y,radius),section,tyre_steel,X,segments,True)
    for f in tyre.data.polygons:
        if f.index//segments==len(section)-1: f.use_smooth=False
    return tyre
