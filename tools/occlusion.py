"""Store the same linear occlusion image in the .blend and in glTF."""
def add_preview(scene,name,v,f,uv,image_path,loc,spare):
    image=bpy.data.images.load(str(image_path))
    image.colorspace_settings.name='Non-Color'
    image.pack()
    image.filepath_raw = '//' + image_path.name
    for packed in image.packed_files:
        packed.filepath = image.filepath_raw
    material=paint('Baked visibility '+name,'FFFFFF')
    nt=material.node_tree
    tex=nt.nodes.new('ShaderNodeTexImage')
    tex.image=image
    tex.extension='EXTEND'
    tex.location=(-600,0)
    emission=nt.nodes.new('ShaderNodeEmission')
    emission.location=(-300,0)
    nt.nodes.remove(nt.nodes.get('Principled BSDF'))
    nt.links.new(tex.outputs['Color'],emission.inputs['Color'])
    nt.links.new(emission.outputs[0],nt.nodes.get('Material Output').inputs[0])
    mesh=bpy.data.meshes.new('Visibility '+name)
    mesh.vertices.add(len(v))
    mesh.vertices.foreach_set('co',np.ascontiguousarray(v,dtype='f').ravel())
    mesh.loops.add(3*len(f))
    mesh.loops.foreach_set('vertex_index',np.ascontiguousarray(f,dtype='i').ravel())
    mesh.polygons.add(len(f))
    mesh.polygons.foreach_set('loop_start',np.arange(len(f),dtype='i')*3)
    mesh.update(calc_edges=True)
    # glTF coordinates start at the upper left and Blender UVs at the lower left.
    layer=mesh.uv_layers.new(name='AO')
    coords=uv[f.ravel()].copy()
    coords[:,1]=1-coords[:,1]
    layer.uv.foreach_set('vector',coords.astype('f').ravel())
    mesh.materials.append(material)
    obj=bpy.data.objects.new('AO '+name,mesh)
    scene.collection.objects.link(obj)
    obj.location=loc
    obj.hide_viewport=spare
    obj.hide_render=spare
