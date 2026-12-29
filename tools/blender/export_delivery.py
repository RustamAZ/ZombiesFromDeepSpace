"""Background export from Reactor_Room_High.blend. Bake flat shading into vertex colours."""
from collections import defaultdict
from pathlib import Path
import math
import bpy
from mathutils import Matrix

scene = bpy.context.scene
scene.frame_set(787)
groups = defaultdict(list)
for collection, pivot, part in [('Wall_CargoAirlock_HP', 'CargoAirlock_HP', 'CargoFrame'),
                                ('06_Parcel_Shuttle_HP', 'Parcel_Shuttle_HP', 'Courier')]:
    root = bpy.data.objects[pivot]
    transform = Matrix.Rotation(math.pi, 4, 'Z') @ root.matrix_world.inverted()
    for obj in bpy.data.collections[collection].all_objects:
        if obj.type != 'MESH' or 'preview' in obj.name:
            continue
        key = part
        if obj.parent and obj.parent.name.startswith('Cargo_Lift'):
            key = obj.parent.name
        if 'transfer door' in obj.name:
            key = 'Courier' + obj.name.split('transfer door ')[1][0]
        if 'glass' in obj.name or 'reflection' in obj.name:
            key = 'CargoGlass'
        groups[key].append((obj, transform @ obj.matrix_world))

bpy.ops.object.select_all(action='DESELECT')
for key, objects in groups.items():
    vertices, faces, colors = [], [], []
    for obj, transform in objects:
        mesh = obj.data
        start = len(vertices)
        vertices.extend(transform @ v.co for v in mesh.vertices)
        for f in mesh.polygons:
            faces.append([start + i for i in f.vertices])
            mat = mesh.materials[f.material_index]
            node = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mat.node_tree else None
            rgba = node.inputs['Base Color'].default_value if node else mat.diffuse_color
            normal = transform.to_3x3() @ f.normal
            shade = .72 + .26 * normal.z + .1 * normal.x
            if node and node.inputs['Emission Strength'].default_value > 0 and max(node.inputs['Emission Color'].default_value[:3]) > .01:
                shade = 1.2
            # StandardMaterial reads vertex colours directly in display space.
            colors.extend([(*[min(1, (v*shade)**(1/2.2)) for v in rgba[:3]],1)] * len(f.vertices))
    print(key,len(faces),[(round(min(v[i] for v in vertices),2),round(max(v[i] for v in vertices),2)) for i in range(3)])
    mesh = bpy.data.meshes.new(key)
    mesh.from_pydata(vertices, [], faces)
    attr = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    for cell, color in zip(attr.data, colors):
        cell.color = color
    ob = bpy.data.objects.new('Delivery_' + key,mesh)
    scene.collection.objects.link(ob)
    ob.select_set(True)
assert {'CargoFrame','CargoGlass','Cargo_Lift_Window','Cargo_Lift_Upper','CourierL','CourierR','Courier'} == set(groups)
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[2]/'public/assets/models/delivery.glb'),
    export_format='GLB', use_selection=True, export_animations=False, export_normals=False,
    export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
