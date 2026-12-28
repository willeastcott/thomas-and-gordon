"""Running gear, glazing, moving details and separate castings of No. 1."""
include('setup')
Z0 = 2.91
for part in ('body','cab','underframe'):
    include(part)
detail('thomas')
display[root] = engine_positions["Thomas"]
assembly = train
dynamic = set()
whistles=[o for o in boiler.objects if o.name.startswith('Brass whistle')]
assert len(whistles)==2*7, [o.name for o in whistles]
for obj in whistles:
    obj.data.materials[0]=polished_brass
register('TWhistle',whistles)
dynamic.update(whistles)
cab_glass=[o for o in cab.objects if o.name.startswith('Window  •  glazing')]
assert len(cab_glass)==6
register('ThomasGlass',cab_glass)
dynamic.update(cab_glass)
lid=[o for o in tanks.objects if o.location.x<0 and o.name.startswith('Tank lid') and 'handle' not in o.name]
# Curves are drawn in model coordinates, with their origins at the root.
lid.extend(o for o in tanks.objects if o.name.startswith('Tank lid handle') and o.data.splines[0].points[0].co.x<0)
assert len(lid)==2, [o.name for o in lid]
register('TLid',lid,(-1.107,-.916,3.323))
dynamic.update(lid)
front_buffers=[o for o in buffer.objects if o.location.y<0 and
               o.name.startswith('Buffer') and ('ram' in o.name or 'convex head' in o.name)]
assert len(front_buffers)==4, [o.name for o in front_buffers]
register('TBuffer',front_buffers)
dynamic.update(front_buffers)
C=wheels
for i, axle in enumerate([o for o in wheels.objects if o.type=='EMPTY']):
    # The display model has one pivot per side. Each tyre shares its
    # wheel's pivot in Blender and follows its parent in the player.
    for obj in list(axle.children):
        if obj.name.startswith('Tyre '):
            bpy.data.objects.remove(obj,do_unlink=True)
    name='Tw'+str(i)
    register(name, axle.children, axle.location)
    x,y,radius=axle.location
    tyre=turned_tyre(1 if x>0 else -1,y,radius,.063)
    tyre.parent=axle
    tyre.location-=axle.location
    register('Tyre'+name,[tyre],axle.location)
    dynamic.update(axle.children)
for side_id, direction in enumerate((1,-1)):
    parts = [o for o in rods.objects if direction*o.location.x>0 and not o.name.startswith('Brake')]
    register('Tr'+str(side_id),parts)
    dynamic.update(parts)
register('Thomas', [o for o in train.all_objects if o not in dynamic])
# The dialogue rig resamples this casting in its original local coordinates.
face_fit=(smoke_radius-.039,smoke_front-.015,Z0)
thomas_face(*face_fit)
bpy.data.meshes['Faceplate exhausted']['face_fit']=face_fit
