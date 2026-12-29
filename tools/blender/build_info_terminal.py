"""Ship module information plaque. Face points toward Blender -Y."""
from pathlib import Path
import bpy
import math

root = Path(__file__).resolve().parents[2]
bpy.ops.wm.read_factory_settings(use_empty=True)


def paint(name, color, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*color, 1)
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = m.diffuse_color
    bsdf.inputs['Roughness'].default_value = .43
    if glow:
        bsdf.inputs['Emission Color'].default_value = m.diffuse_color
        bsdf.inputs['Emission Strength'].default_value = glow
    return m


navy = paint('Abyss', (.015, .042, .072))
cream = paint('Porcelain', (.96, .72, .51))
teal = paint('Hull', (.045, .28, .32))
cyan = paint('Backlight', (.04, .94, 1), 2)
gold = paint('Amber', (1, .32, .012), .6)


def plate(name, w, h, depth, cut, front, material, x=0, z=0):
    a, b = w/2, h/2
    outline = [(-a+cut, -b), (a-cut, -b), (a, -b+cut), (a, b-cut),
               (a-cut, b), (-a+cut, b), (-a, b-cut), (-a, -b+cut)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x+i, d, z+j) for d in (-front, depth-front) for i, j in outline], [],
                     [tuple(range(8)), tuple(reversed(range(8, 16)))] +
                     [(i, i+8, (i+1)%8+8, (i+1)%8) for i in range(8)])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(material)
    mod = obj.modifiers.new('Edge light', 'BEVEL')
    mod.width = min(.008, cut*.35, depth*.2)
    mod.segments = 1


plate('Wall mount', .78, .97, .06, .13, .06, navy)
plate('Shell', .76, .93, .052, .12, .10, cream)
plate('Inset', .66, .75, .04, .097, .127, teal)
plate('Screen bezel', .588, .643, .022, .078, .14, cyan)
plate('Screen', .56, .615, .023, .074, .146, navy)
plate('Information stem', .082, .205, .02, .014, .159, cyan, z=-.053)
plate('Baseline', .175, .046, .02, .012, .16, cyan, z=-.14)
plate('Dot', .1, .1, .02, .03, .159, cyan, z=.137)
plate('Status housing', .41, .10, .045, .037, .127, navy, z=.407)
plate('Status', .32, .046, .025, .02, .142, gold, z=.407)
for side in [-1, 1]:
    plate('Grip', .074, .33, .058, .026, .126, gold, x=side*.355)
    for z in [-.368, .368]:
        plate('Rivet', .042, .042, .018, .012, .115, navy, side*.29, z)
for j in range(3):
    plate('Speaker', .072, .023, .021, .009, .112, navy, (j-1)*.095, -.414)
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'art/models/Info_Terminal.blend'), compress=True)
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = bpy.data.objects['Wall mount']
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(root / 'public/assets/models/info-terminal.glb'), export_format='GLB')
