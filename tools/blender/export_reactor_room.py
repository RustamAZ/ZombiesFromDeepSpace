"""Run in background Blender with art/models/Reactor_Room_Mobile.blend open."""
import json
import math
import struct
import sys
import tempfile
from collections import defaultdict
from pathlib import Path
from urllib.parse import unquote

import bmesh
import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[2]
MODULES = bpy.data.collections['Room • lightweight modules']
SOCKETS = bpy.data.collections['Sockets'].objects
EXIT = SOCKETS['Socket • exit / sector 06'].matrix_world.translation
# Blender +Z is up. The glTF loader in Babylon's left-handed scene maps
# Blender (x, y, z) to (-x, z, -y). Align the marked exit with game +Z.
ALIGN = Matrix.Rotation(-math.pi / 2 - math.atan2(EXIT.y, EXIT.x), 4, 'Z')
PORTALS = {'Sector 06': 4.2}
DOOR_HEIGHT = 3.0


def game_position(point):
    x, y, z = ALIGN @ point
    return [round(-x, 5), round(z, 5), round(-y, 5)]


def unlit(material):
    nodes = material.node_tree.nodes
    texture = next(n for n in nodes if n.type == 'TEX_IMAGE')
    output = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL')
    material.node_tree.links.new(texture.outputs['Color'], output.inputs['Surface'])
    material.use_backface_culling = False


def export_selected(filename, objects, shared_images=False, **options):
    if '--room-only' in sys.argv and filename != 'reactor-room.glb':
        return
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    target = ROOT / 'public/assets/models' / filename
    settings = dict(use_selection=True, export_normals=False, export_yup=True, **options)
    if not shared_images:
        bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', **settings)
        return
    # Keep the two kiosk atlases addressable by URL, including when several GLBs
    # use the same image. Geometry and animation stay in the model's BIN chunk.
    with tempfile.TemporaryDirectory() as folder:
        directory = Path(folder)
        source = directory / 'model.gltf'
        bpy.ops.export_scene.gltf(filepath=str(source), export_format='GLTF_SEPARATE', **settings)
        doc = json.loads(source.read_text(encoding='utf-8'))
        for image in doc['images']:
            path = directory / unquote(image['uri'])
            name = path.stem.split(' • ')[0] + path.suffix
            image['uri'] = name
            (target.parent / name).write_bytes(path.read_bytes())
        binary = (directory / doc['buffers'][0].pop('uri')).read_bytes()
        header = json.dumps(doc, separators=(',', ':')).encode()
        header += b' ' * (-len(header) % 4)
        binary += bytes(-len(binary) % 4)
        target.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(binary),
                                       len(header), b'JSON') + header
                           + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def split(mesh, point, normal):
    bmesh.ops.bisect_plane(mesh, geom=[*mesh.verts, *mesh.edges, *mesh.faces],
                           dist=0.00001, plane_co=point, plane_no=normal)


def cut_portal(obj, width):
    # Work in wall-local coordinates. Bisect preserves the baked UVs of the
    # remaining faces. Use the original end-cap swatch for all three reveals.
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    uv = mesh.loops.layers.uv.active
    cap = next(f for f in mesh.faces if abs(f.normal.x) > 0.99)
    swatch = cap.loops[0][uv].uv.copy()
    half = width / 2
    for x in [-half, half]:
        split(mesh, (x, 0, 0), (1, 0, 0))
    split(mesh, (0, 0, DOOR_HEIGHT), (0, 0, 1))
    cut = [f for f in mesh.faces if abs(f.calc_center_median().x) < half - 0.00001
           and f.calc_center_median().z < DOOR_HEIGHT - 0.00001]
    bmesh.ops.delete(mesh, geom=cut, context='FACES')
    # The cut edges follow the stepped face of the bulkhead.
    boundary = [e for e in mesh.edges if e.is_boundary]
    for axis, coord in [(0, -half), (0, half), (2, DOOR_HEIGHT)]:
        edges = [e for e in boundary if all(abs(v.co[axis] - coord) < 0.0001 for v in e.verts)]
        result = bmesh.ops.contextual_create(mesh, geom=edges)
        if not result['faces']:
            raise ValueError(f'Missing portal reveal on {obj.name} at {coord}')
        for face in result['faces']:
            for loop in face.loops:
                loop[uv].uv = swatch
    mesh.to_mesh(obj.data)
    mesh.free()


def lower_thresholds(deck, walls):
    mesh = bmesh.new()
    mesh.from_mesh(deck.data)
    for wall, width in walls:
        outward = wall.matrix_world.translation.normalized()
        tangent = Vector((-outward.y, outward.x, 0))
        half = width / 2
        for offset in [-half - 0.18, -half, half, half + 0.18]:
            split(mesh, tangent * offset, tangent)
        for v in mesh.verts:
            if v.co.dot(outward) > 10 and abs(v.co.dot(tangent)) <= half + 0.0001 and v.co.z > 0:
                v.co.z = 0
    mesh.to_mesh(deck.data)
    mesh.free()


shop = bpy.data.collections['Wall_TurretShop_LP']
housing = next(o for o in shop.objects if o.name.startswith('Sector '))
ammo_shop = bpy.data.collections['Wall_AmmoShop_LP']
ammo_housing = next(o for o in ammo_shop.objects if o.name.startswith('Sector '))
airlock = bpy.data.collections['Wall_TrashAirlock_LP']
airlock_housing = next(o for o in airlock.objects if o.name.startswith('Sector '))
objects = [o for o in MODULES.objects if o not in (housing, ammo_housing, airlock_housing)]
airlock_housing.matrix_world = ALIGN @ airlock_housing.matrix_world
airlock_housing.name = 'TrashAirlockHousing'
export_selected('trash-airlock.glb', [o for o in airlock.objects if not o.get('previewOnly')],
                export_animations=False, export_extras=True)
# Mount the module relative to the room, keeping pivots, authored motion and outlet.
housing.matrix_world = ALIGN @ housing.matrix_world
housing.name = 'TurretShopHousing'
unlit(housing.data.materials[0])
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 12, 58
scene.frame_set(12)
outlet = shop.objects['Shop_KitOutlet_LP']
outlet['releaseSeconds'] = (32 - scene.frame_start) * scene.render.fps_base / scene.render.fps
shop_parts = [o for o in shop.objects if not o.get('previewOnly') and o.name not in ('Shop_PricePreview_LP', 'Shop_FundsIndicator_LP')]
export_selected('turret-shop.glb', shop_parts, shared_images=True, export_animations=True, export_animation_mode='ACTIVE_ACTIONS',
                export_frame_range=True, export_anim_slide_to_zero=True, export_extras=True)
ammo_housing.matrix_world = ALIGN @ ammo_housing.matrix_world
ammo_housing.name = 'AmmoShopHousing'
scene.frame_start, scene.frame_end = 60, 115
scene.frame_set(60)
ammo_parts = [o for o in ammo_shop.objects if not o.get('previewOnly') and o.name not in ('AmmoShop_PricePreview_LP', 'AmmoShop_FundsIndicator_LP')]
export_selected('ammo-shop.glb', ammo_parts, shared_images=True, export_animations=True,
                export_animation_mode='ACTIVE_ACTIONS', export_frame_range=True,
                export_anim_slide_to_zero=True, export_extras=True)
ammo_crate = bpy.data.collections['Ammo_Crate_Mk1_LP']
ammo_crate.objects['AmmoCrate_Carrier_LP'].matrix_world = Matrix.Identity(4)
scene.frame_start, scene.frame_end = 1, 31
scene.frame_set(1)
export_selected('ammo-crate.glb', ammo_crate.objects, shared_images=True, export_animations=True,
                export_animation_mode='ACTIVE_ACTIONS', export_frame_range=True,
                export_anim_slide_to_zero=True, export_force_sampling=True, export_bake_animation=True)
kit = bpy.data.collections['Turret_Kit_Mk1_LP'].objects['Turret_Kit_Mk1_LP']
kit.matrix_world = Matrix.Identity(4)
unlit(kit.data.materials[0])
export_selected('turret-kit-mk1.glb', [kit], export_animations=False)
walls = []
groups = defaultdict(list)
for obj in objects:
    obj.data = obj.data.copy()
    sector = obj.name.split(' • ')[0]
    if sector in PORTALS:
        if not obj.get('authoredPortal'):
            cut_portal(obj, PORTALS[sector])
        walls.append((obj, PORTALS[sector]))
    if sector == 'Sector 01':
        obj.data.transform(ALIGN @ obj.matrix_world)
        obj.matrix_world = Matrix.Identity(4)
        obj.name = 'Reactor-CargoBlank'
        blank = obj
        continue
    groups[obj.data.materials[0]].append(obj)
assert len(walls) == len(PORTALS)
deck = next(o for o in objects if o.name.startswith('Deck'))
lower_thresholds(deck, walls)

exported = [blank]
for name in ('Passage_HeaderAnchor_LP', 'Passage_LeafTrack_LP'):
    anchor = bpy.data.objects[name]
    anchor_pose = ALIGN @ anchor.matrix_world
    anchor.parent = None
    anchor.matrix_world = anchor_pose
    exported.append(anchor)
for material, parts in groups.items():
    unlit(material)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    active = parts[0]
    bpy.context.view_layer.objects.active = active
    if len(parts) > 1:
        bpy.ops.object.join()
    active.data.transform(ALIGN @ active.matrix_world)
    active.matrix_world = Matrix.Identity(4)
    active.name = 'Reactor-' + material.name.split(' • ')[-1]
    exported.append(active)

export_selected('reactor-room.glb', exported, export_animations=False)

layout = {
    'wallRadius': round(EXIT.length, 5),
    'wallHeight': game_position(SOCKETS['Socket_Core_Ceiling'].matrix_world.translation)[1],
    'turretPads': [game_position(o.matrix_world.translation) for o in sorted(SOCKETS, key=lambda o: o.name)
                   if o.name.startswith('Socket • slot ')]
}
assert len(layout['turretPads']) == 4
(ROOT / 'src/game/levels/thirdLevel/reactorSockets.json').write_text(
    json.dumps(layout, indent=2) + '\n', encoding='utf-8')
