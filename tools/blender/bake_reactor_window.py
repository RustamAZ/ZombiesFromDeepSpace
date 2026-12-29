"""Blender -b --factory-startup -P tools/blender/bake_reactor_window.py [-- preview.png].

The two portholes share a front projection in Architecture. Render the detailed
module once, keeping the mobile glass, reveal UVs and other islands intact.
"""
import math
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np

MODELS = Path(__file__).resolve().parents[2] / 'art/models'
# Bottom left, width, height in the 2048px atlas. 8.60 x 5.50 m in wall space.
X, Y, W, H = 26, 207, 1292, 826


def render_wall(path):
    bpy.ops.wm.open_mainfile(filepath=str(MODELS / 'Reactor_Room_High.blend'))
    scene = bpy.data.scenes.new('Porthole bake')
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 1
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.world = bpy.data.worlds.new('Reactor fill')
    background = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
    background.inputs['Color'].default_value = (.614, .553, .596, 1)
    scene.render.film_transparent = True

    wall = bpy.data.collections['Wall_Window_HP']
    scene.collection.children.link(wall)
    wall.objects['Porthole • pressure pane'].hide_render = True
    # Match the solid wall's enamel response. Keep only the actual light guides
    # emissive in this pass. All material overrides live in the background process.
    for mat in {o.active_material for o in wall.all_objects if o.active_material and not o.hide_render}:
        shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        if shader.inputs['Emission Strength'].default_value < 1:
            shader.inputs['Emission Strength'].default_value = 0
            shader.inputs['Metallic'].default_value = 0
            shader.inputs['Roughness'].default_value = .58
            shader.inputs['Specular IOR Level'].default_value = .12

    def add(data, location):
        obj = bpy.data.objects.new(data.name, data)
        scene.collection.objects.link(obj)
        obj.location = location
        return obj

    camera = add(bpy.data.cameras.new('Wall projection'), (0, -8, 2.75))
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 8.6
    camera.rotation_euler.x = math.pi / 2
    scene.camera = camera

    # Reflected warm light from the two pier lamps and the ceiling above the wall.
    for side in (-1, 1):
        lamp = bpy.data.lights.new('Pier', 'POINT')
        lamp.energy = 26
        lamp.color = (1, .62, .35)
        lamp.shadow_soft_size = .48
        add(lamp, (side * 4.35, -.8, 2.55))
    key = bpy.data.lights.new('Cornice', 'AREA')
    key.shape = 'RECTANGLE'
    key.size, key.size_y = 6, 1.2
    key.energy = 23
    key.color = (1, .76, .52)
    add(key, (0, -2.2, 6)).rotation_euler.x = math.radians(38)
    scene.render.filepath = str(path)
    bpy.ops.render.render(scene=scene.name, write_still=True)


def pixels(image):
    w, h = image.size
    rgba = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(rgba)
    return rgba.reshape(h, w, 4)


def update_mobile(path):
    mobile = MODELS / 'Reactor_Room_Mobile.blend'
    bpy.ops.wm.open_mainfile(filepath=str(mobile))
    atlas = bpy.data.images['Baked • Architecture']
    assert tuple(atlas.size) == (2048, 2048) and atlas.depth == 24
    dest = Path(bpy.path.abspath(atlas.filepath))
    assert dest.read_bytes() == atlas.packed_file.data
    wall = bpy.data.images.load(str(path), check_existing=False)
    assert tuple(wall.size) == (W, H)
    rgba = pixels(atlas)
    # Pad the island to keep neighbouring mip levels clear of the old lighting.
    border = 8
    rgba[Y-border:Y+H+border, X-border:X+W+border] = np.pad(
        pixels(wall), ((border, border), (border, border), (0, 0)), mode='edge')
    bpy.data.images.remove(wall)
    atlas.pixels.foreach_set(rgba.ravel())
    output = bpy.data.scenes.new('Atlas output')
    output.view_settings.view_transform = 'Standard'
    output.render.dither_intensity = 0
    output.render.image_settings.file_format = 'PNG'
    output.render.image_settings.color_mode = 'RGB'
    atlas.save_render(str(dest), scene=output)
    bpy.data.scenes.remove(output)
    png = dest.read_bytes()
    atlas.pack(data=png, data_len=len(png))
    assert atlas.packed_file.data == png
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(mobile), compress=True)


if '--' in sys.argv:
    render_wall(Path(sys.argv[-1]).resolve())
else:
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / 'wall.png'
        render_wall(path)
        update_mobile(path)
