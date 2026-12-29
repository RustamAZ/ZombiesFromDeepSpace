"""Blender -b art/models/Reactor_Room_High.blend -P tools/blender/build_cargo_airlock.py

Pass -- --install to save the HP scene, -- --preview to render local review frames.
Uses the room's existing master/collection-instance convention. Front looks toward -Y.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ammo_storage_mesh import Panels, clipped, transverse as xz, section, xy

project = Path(__file__).resolve().parents[2]
scene = bpy.context.scene
args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
assert bpy.app.background and scene.name == 'Scene'
assets = bpy.data.collections['01_HighPoly_Assets']
installed = bpy.data.collections['02_HighPoly_Room']
slot = next(o for o in installed.objects if o.name.startswith('Sector 01 '))
master = 'Wall_CargoAirlock_HP'
assert slot.instance_collection.name in ('Wall_Solid_HP', master)
assert (slot.location - Vector((0,11,0))).length < .001

# Only replace the previous generated kit. Shared wall meshes belong to the passage.
for key in (master, 'Preview • cargo transfer'):
    old = bpy.data.collections.get(key)
    if old:
        assert old.get('cargo_generated')
        for obj in list(old.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(old)
for mark in list(scene.timeline_markers):
    if mark.name.startswith('Cargo • '):
        scene.timeline_markers.remove(mark)


def collection(name, parent):
    group = bpy.data.collections.new(name)
    group['cargo_generated'] = True
    parent.children.link(group)
    return group


kit = collection(master, assets)
kit.instance_offset = (56, -24, 0)
review = collection('Preview • cargo transfer', installed)
slot.name = 'Sector 01 • cargo airlock'
slot.instance_collection = kit
slot.instance_type = 'COLLECTION'
slot['destructible'] = False

# Cut the installed deck trim at the new entrance. Preserve the reusable
# unbroken master floor and its perimeter light for other scenes.
deck = bpy.data.objects['Deck • installed / Floor_Reactor_HP'].instance_collection
for part in list(deck.objects):
    if part.name.startswith(('Floor • Edge rail 01','Floor • Perimeter beacon 01 /')):
        deck.objects.unlink(part)
for side in ('L','R'):
    name = 'Floor • cargo rail return ' + side
    if name not in deck.objects:
        end = deck.objects['Floor • exit rail return ' + side].copy()
        end.name = name
        end.matrix_basis = Matrix.Rotation(3*math.pi/4,4,'Z') @ end.matrix_basis
        deck.objects.link(end)


def empty(name, parent, location=(0,0,0)):
    obj = bpy.data.objects.new(name, None)
    kit.objects.link(obj)
    obj.parent = parent
    obj.location = location
    obj.empty_display_size = .12
    return obj


root = empty('CargoAirlock_HP', None, kit.instance_offset)
root['destructible'] = False
root['frame_width_m'] = 4.2
root['opening_width_m'] = 3.92
root['clear_height_m'] = 3.0
root['opening_axis'] = '+Z'
root['socket_outward'] = '+Y'
empty('Cargo_Dock', root, (0, 3.36, 0))
empty('Cargo_Pickup', root, (0, 2.22, .025))
empty('Cargo_PassengerEntry', root, (0, -.92, .025))

# Reuse the same castings, header and light sources but leave out the horizontal
# door leaves and the solid header behind them. The lift needs a full-height slot.
source = bpy.data.collections['Wall_SlidingDoor_HP']
parts = {'Door_Module_HP':root}
for part in source.objects:
    if part.name in parts or part.name.startswith(('Door_Leaf_', 'Bulkhead • pocket shells','Bulkhead • crown')):
        continue
    obj = part.copy()
    obj.name = 'Cargo • ' + part.name
    kit.objects.link(obj)
    parts[part.name] = obj
    if part.type == 'FONT':
        obj.data = part.data.copy()
        obj.data.body = 'ГРУЗОВОЙ ШЛЮЗ'
        obj.data.size = .308
for part in source.objects:
    if part.parent and part.name in parts:
        parts[part.name].parent = parts[part.parent.name]


def stock(prefix):
    return next(m for m in bpy.data.materials if m.name.startswith(prefix))


def paint(name, rgb, emission=0, opacity=1, metal=.16):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    color = tuple((v/255)**2.2 for v in bytes.fromhex(rgb)) + (1,)
    mat.diffuse_color = (*color[:3],opacity)
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key, value in {'Base Color':color,'Metallic':metal,'Roughness':.3,
                       'Emission Color':color,'Emission Strength':emission,'Alpha':opacity}.items():
        bsdf.inputs[key].default_value = value
    if opacity < 1:
        mat.surface_render_method = 'BLENDED'
        mat.use_transparency_overlap = False
    return mat


ink, steel, teal, cream, cyan = (stock('Kit • '+n) for n in
    ('Recess |', 'Slate alloy', 'Aegean enamel', 'Porcelain enamel', 'Cyan guide'))
orange, bright, seam, rubber, gold, lamp = (stock('Exit • '+n) for n in
    ('mandarin armour','cut orange edge','oxide seam','graphite rubber','safety yellow','amber signal glass'))
blue = paint('Cargo • marine ceramic', '32628C')
rim = paint('Cargo • frost blue', '70CFFF', .55)
alloy = paint('Cargo • titanium', '94AABF', metal=.58)
pane = paint('Cargo • pressure glass', '47BFFF', .32, .109, .02)
glint = paint('Cargo • glass catchlight', '9FEAFF', .5, .15, 0)


class Plate(Panels):
    def face(self, x, z, w, h, start, end, mat, cut=0):
        self.panel(xz,x-w/2,x+w/2,z-h/2,z+h/2,start,end,mat,cut)

    def ring(self,x,z,w,h,cut,lip,start,end,mat):
        # A continuous open extrusion keeps the sight line through the window clear.
        n = len(self.vertices)
        for d in (start,end):
            for gap in (0,lip):
                points = clipped(x-w/2+gap,x+w/2-gap,z-h/2+gap,z+h/2-gap,cut-gap*.55)
                self.vertices.extend(xz(u,v,d) for u,v in points)
        if mat not in self.slots:
            self.slots.append(mat)
        for i in range(8):
            j = (i+1)%8
            for a,b in ((0,8),(8,24),(24,16),(16,0)):
                self.faces.append((n+a+i,n+a+j,n+b+j,n+b+i))
                self.colors.append(self.slots.index(mat))

    def bolt(self,x,z,r,start,end,mat):
        self.prism(xz,[(x+r*math.cos(i*math.pi/3),z+r*math.sin(i*math.pi/3))
                       for i in range(6)],start,end,mat)

    def mount(self, parent=root):
        obj = self.finish(kit)
        obj.parent = parent
        return obj


cornice = Plate('Cargo • split cornice',.018)
for a,b in ((-.076,.01),(.982,1.022)):
    cornice.face(0,4.95,8.6,.22,a,b,stock('Kit • Tangerine bezel'),.055)
    cornice.face(0,5.2675,8.6,.465,a-.04,b,teal,.109)
cornice.face(0,5.115,8.39,.098,-.128,-.115,stock('Kit • Recessed teal'),.023)
cornice.mount()
frame = Plate('Cargo • lift cassette and vertical tracks',.012)
for k in (-1,1):
    frame.face(k*3.2,2.74,2.2,5.48,.005,1.025,ink,.012)
    frame.face(k*2.065,2.74,.078,5.48,.125,.927,rubber)
    frame.face(k*2.046,2.74,.166,5.48,.134,.143,steel)
    frame.face(k*2.046,2.74,.166,5.48,.921,.936,steel)
    for y in (.296,.715):
        frame.face(k*2.052,2.74,.035,5.48,y-.062,y+.062,alloy)
    # Side strips on the existing portal, outside the clear passage.
    frame.face(k*2.383,1.62,.24,1.42,-.22,-.28,steel,.08)
    frame.face(k*2.383,1.62,.17,1.32,-.28,-.306,rubber,.07)
    frame.face(k*2.383,1.62,.106,1.21,-.306,-.324,lamp,.046)
    for z in (.79,2.45):
        frame.bolt(k*2.383,z,.049,-.224,-.271,steel)
        frame.bolt(k*2.383,z,.023,-.271,-.278,rubber)
for a,b in ((.005,.123),(.927,1.025)):
    frame.face(0,4.479,4.2,2.002,a,b,ink)
    for k in (-1,1):
        frame.prism(xz,[(k*2.101,3.06),(k*2.101,3.49),(k*1.67,3.49)],a,b,ink)
frame.face(0,5.47,4.2,.045,.123,.927,steel)
frame.mount()

# Two offset sections nest below the ceiling. At full lift the clear opening
# is 3.48 m in the centre and 3.0 m at the chamfered shoulders.
def lift(name, travel):
    obj = empty(name,root)
    obj['destructible'] = False
    obj['travel_m'] = travel
    for f, amount in ((556,0),(586,1),(616,1),(646,0)):
        obj.location.z = amount*travel
        obj.keyframe_insert(data_path='location',index=2,frame=f)
    obj.animation_data.action.name = name + ' • up and down'
    return obj


front = lift('Cargo_Lift_Window',3.466)
rear = lift('Cargo_Lift_Upper',1.607)
upper = Plate('Cargo • upper sliding armour',.017)
upper.face(0,2.71,4.04,1.636,.661,.902,rubber,.038)
upper.face(0,2.70,4,1.54,.629,.661,orange,.045)
lower = Plate('Cargo • observation sash',.013)
lower.face(0,.565,4.04,1.074,.211,.48,orange,.022)
lower.face(0,1.913,4.04,.102,.211,.48,orange,.015)
for k in (-1,1):
    lower.face(k*1.841,1.482,.358,.76,.211,.48,orange)
lower.ring(0,1.482,3.56,.885,.177,.176,.205,.486,steel)
lower.face(0,.188,4.036,.32,.184,.502,rubber,.015)
detail = Plate('Cargo • window seals and foot protection',.006)
for reverse in (False,True):
    # Front and reverse detailing, each confined to its own rail.
    def d(t):
        return .48+t if reverse else .211-t

    def u(t):
        return .902+t*.25 if reverse else .629-t

    for k in (-1,1):
        x=k*1.145
        upper.face(x,2.56,1.61,.71,u(0),u(.022),seam,.116)
        upper.face(x,2.56,1.535,.63,u(.021),u(.046),bright,.094)
        for j in range(3):
            upper.face(k*1.54,2.424+j*.136,.51,.069,u(.046),u(.055),ink,.034)
        for z in (2.37,2.75):
            upper.bolt(k*.491,z,.036,u(.046),u(.06),steel)
        for z in (1.21,1.76):
            detail.bolt(k*1.875,z,.053,d(0),d(.024),steel)
            detail.bolt(k*1.875,z,.026,d(.024),d(.029),rubber)
        detail.face(k*1.175,.688,1.53,.496,d(0),d(.018),seam,.098)
        detail.face(k*1.175,.688,1.46,.425,d(.018),d(.038),bright,.074)
        for j in range(3):
            detail.face(k*1.552,.58+j*.108,.44,.053,d(.038),d(.048),ink,.019)
    upper.face(0,2.568,.576,.694,u(0),u(.027),seam,.09)
    upper.face(0,2.568,.528,.648,u(.027),u(.04),ink,.08)
    for z in (2.406,2.624):
        upper.prism(xz,[(-.19,z),(-.19,z+.107),(0,z+.219),(.19,z+.107),
                        (.19,z),(0,z+.112)],u(.04),u(.059),lamp)
    detail.ring(0,1.482,3.612,.907,.178,.105,d(0),d(.042),blue)
    detail.ring(0,1.482,3.428,.726,.129,.072,d(.042),d(.062),rim)
    detail.ring(0,1.482,3.279,.579,.085,.029,d(.041),d(.063),rubber)
    detail.ring(0,1.482,3.228,.53,.069,.014,d(.042),d(.061),cyan)
    for j in range(9):
        x = -1.963 + .436*j
        detail.prism(xz,[(x,.061),(x+.219,.061),(x+.401,.317),(x+.182,.317)],d(.027),d(.042),gold)
    # Small parcel emblem below the window, with the taped seam on top.
    detail.face(0,.699,.687,.59,d(0),d(.033),seam,.11)
    detail.face(0,.699,.626,.538,d(.033),d(.049),ink,.099)
    detail.prism(xz,[(-.205,.809),(0,.914),(.205,.809),(0,.712)],d(.049),d(.059),gold)
    for k in (-1,1):
        detail.prism(xz,[(k*.014,.689),(k*.201,.778),(k*.201,.595),(k*.014,.495)],
                     d(.049),d(.059),cream if k<0 else gold)
upper.mount(rear)
lower.mount(front)
detail.mount(front)
glass = Plate('Cargo • laminated inspection glass',.003)
glass.face(0,1.482,3.26,.57,.327,.352,pane,.073)
glass.mount(front).display_type='WIRE'
reflection = Plate('Cargo • glazing highlights',0)
for x,w in ((-1.42,.12),(-1.22,.041),(.84,.19)):
    reflection.prism(xz,[(x,1.22),(x+w,1.22),(x+w+.345,1.744),(x+.345,1.744)],.324,.325,glint)
reflection.mount(front).display_type='WIRE'

# Short transfer sleeve. The end plane is the reference surface for a visiting ship.
sleeve = Plate('Cargo • transfer sleeve',.017)
sleeve.panel(xy,-2.14,2.14,1.11,3.36,-.18,.018,steel)
sleeve.panel(xy,-2.23,2.23,1.094,3.36,3.502,3.68,ink)
for k in (-1,1):
    sleeve.face(k*2.168,1.75,.143,3.51,1.097,3.36,ink)
    sleeve.panel(xy,k*1.798-.033,k*1.798+.033,1.12,3.34,.017,.024,gold)
    for j in range(3):
        y = 1.13+j*.732
        sleeve.panel(section,y,y+.708,.2,3.36,k*2.025,k*2.108,teal,.09)
        sleeve.panel(section,y+.01,y+.698,.75,2.92,k*1.998,k*2.029,steel,.11)
        sleeve.panel(section,y+.036,y+.672,1.48,1.547,k*1.98,k*2,cyan,.026)
        sleeve.panel(section,y+.14,y+.566,.35,.427,k*1.996,k*2.034,lamp,.025)
        sleeve.panel(xy,k*1.6-.046,k*1.6+.046,y+.09,y+.618,.018,.026,cyan,.027)
    sleeve.prism(xz,[(k*2.032,2.92),(k*2.098,3.528),(k*1.508,3.528)],1.104,3.35,ink)
for y in (1.36,2.28,3.08):
    sleeve.panel(xy,-1.06,1.06,y-.122,y+.122,3.42,3.514,steel,.061)
    sleeve.panel(xy,-.95,.95,y-.068,y+.068,3.396,3.425,cyan,.035)
sleeve.ring(0,1.75,4.69,3.954,.488,.217,3.205,3.35,teal)
sleeve.ring(0,1.75,4.566,3.81,.42,.134,3.346,3.36,rubber)
sleeve.mount()


def aim(obj, point):
    obj.rotation_euler = (Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()


def light(name, pos, point, color, watts, size):
    data = bpy.data.lights.new(name,'AREA')
    obj = bpy.data.objects.new(name, data)
    kit.objects.link(obj)
    obj.parent = root
    obj.location = pos
    aim(obj,point)
    data.color, data.energy, data.size = color, watts, size


light('Cargo • sleeve bounce',(0,2.3,3.23),(0,1,1),(.26,.69,1),115,1.6)
light('Cargo • lintel bounce',(0,-1.5,4.59),(0,.2,1.48),(1,.67,.49),86,3)

# Only the review collection contains the starfield and camera, never the asset.
stars = Plate('Cargo • preview stars',0)
rand = random.Random(37)
spark = paint('Cargo • starlight','BCEDFF',2.2)
for _ in range(120):
    x,z = rand.uniform(-5.4,5.4), rand.uniform(-2.2,5.8)
    r = rand.uniform(.006,.026)
    stars.bolt(x,z,r,18.86,18.88,spark)
stars.finish(review)['previewOnly'] = True
cam = bpy.data.objects.new('Interior • cargo hatch',bpy.data.cameras.new('Cargo • review lens'))
review.objects.link(cam)
cam.location = (1.45,5.17,2.36)
cam.data.lens = 22
aim(cam,(0,11,2.31))
for f, label in ((548,'закрыт'),(556,'подъём'),(586,'открыт'),(616,'спуск'),(646,'закрыт снова')):
    marker = scene.timeline_markers.new('Cargo • '+label,frame=f)
    if f==548:
        marker.camera=cam
scene.frame_end = 654
scene.frame_preview_end = scene.frame_end
scene.frame_preview_start = 548
scene.use_preview_range = True
scene.frame_set(548)
scene.camera = cam
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D' and screen == bpy.context.window.screen:
            space = area.spaces.active
            space.camera = cam
            space.region_3d.view_perspective = 'CAMERA'
            space.region_3d.view_camera_zoom = 12
            space.region_3d.view_camera_offset = (0,0)
            space.overlay.show_overlays = False

def check_motion():
    # Evaluate meshes through their collection instance so bevels and the
    # installed deck are both included. Only the two sections move.
    graph = bpy.context.evaluated_depsgraph_get()
    fixed, moving = [], []
    for inst in graph.object_instances:
        ob = inst.object
        if ob.type != 'MESH' or not inst.is_instance:
            continue
        if inst.parent.original != slot and not inst.parent.name.startswith(('Deck • installed','Ceiling • installed')):
            continue
        mat = inst.matrix_world
        if max((mat @ Vector(v)).y for v in ob.bound_box) < 11.1:
            continue
        pts = [mat @ v.co for v in ob.data.vertices]
        faces = [p.vertices[:] for p in ob.data.polygons]
        parent = ob.original.parent
        if parent in (front,rear):
            moving.append((ob.name,pts,faces,parent))
        else:
            fixed.append((ob.name,BVHTree.FromPolygons(pts,faces)))
    assert len(moving)==5 and len(fixed)>10
    for frame in range(556,647):
        scene.frame_set(frame)
        for name,pts,faces,parent in moving:
            verts = [v+parent.location for v in pts]
            body = BVHTree.FromPolygons(verts,faces)
            for other,tree in fixed:
                assert not body.overlap(tree), (frame,name,other)
            if frame==586:
                assert min(p.z for p in verts)>3.48 and max(p.z for p in verts)<5.45
    assert max(p.y for _,vs,_,part in moving if part==front for p in vs) < min(
        p.y for _,vs,_,part in moving if part==rear for p in vs)
    scene.frame_set(548)
    print('Lift clearance checked against',len(fixed),'static meshes across 91 frames')


check_motion()
if '--install' in args:
    bpy.ops.wm.save_as_mainfile(filepath=str(project/'art/models/Reactor_Room_High.blend'),compress=True)

if '--preview' in args:
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=6
    scene.cycles.use_denoising=True
    scene.render.resolution_percentage=80
    scene.render.image_settings.file_format='PNG'
    for frame, name in ((548,'closed'),(586,'open')):
        scene.frame_set(frame)
        scene.render.filepath=str(project/f'docs/previews/reactor-cargo-{name}.png')
        bpy.ops.render.render(write_still=True)
