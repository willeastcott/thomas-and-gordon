"""Link the stable collection names. Child changes never require saving this file."""
import bpy
from math import radians
from mathutils import Euler


def build_master(output, directory, names):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.name = 'Thomas and Gordon'
    preview = bpy.data.scenes.new('AO - baked visibility')
    # Give Blender a project directory before assigning //-relative links.
    # Otherwise an unsaved file can resolve them against the drive root.
    master = str(output/'Railway.blend')
    bpy.ops.wm.save_as_mainfile(filepath=master,compress=True)
    links = []
    for name in names:
        filename = name+'.blend'
        path = output/filename if (output/filename).exists() else directory/filename
        with bpy.data.libraries.load(str(path), link=True) as (source, target):
            target.collections = [name+' models', name+' visibility']
        models, visibility = target.collections
        scene.collection.children.link(models)
        preview.collection.children.link(visibility)
        links.append((models.library,filename))
    for library,filename in links:
        library.filepath = '//'+filename
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = True
                space.overlay.show_overlays = False
                space.region_3d.view_distance = 21
                space.region_3d.view_location = (0,0,2.4)
                space.region_3d.view_rotation = Euler((radians(74),0,radians(28))).to_quaternion()
    bpy.ops.wm.save_as_mainfile(filepath=master,compress=True,relative_remap=False)
