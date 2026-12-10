"""Bake the editable exit into the mobile room. Run with Blender --background --python."""
import math
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / 'art/models'
PUBLIC = ROOT / 'public/assets/models'
FRAME_TILE = (4, 4, 1016, 650)
REAR_TILE = (4, 665, 504, 322)
SILL_TILE = (525, 665, 488, 200)
HEADER_TILE = (525, 875, 488, 110)
# Bottom-left texel coordinates. The door renderer uses the same two islands.
LEAF_FRONT = (4, 4, 504, 420)
LEAF_BACK = (516, 4, 504, 420)


def bake():
    bpy.ops.wm.open_mainfile(filepath=str(MODELS/'Reactor_Room_High.blend'))
    source = bpy.context.scene
    source.frame_set(300)
    module = bpy.data.collections['Wall_SlidingDoor_HP']
    root = module.objects['Door_Module_HP'].matrix_world.inverted()
    scene = bpy.data.scenes.new('Passage bake')
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Soft ambient')
    scene.world.color = (.25, .22, .24)
    parts = bpy.data.collections.new('Bake receivers')
    scene.collection.children.link(parts)
    leaves, wall = [], []
    for original in module.objects:
        if original.type not in ('MESH', 'LIGHT'):
            continue
        obj = original.copy()
        pose = root @ original.matrix_world
        obj.parent = None
        obj.animation_data_clear()
        parts.objects.link(obj)
        obj.matrix_world = pose
        if obj.type == 'LIGHT':
            obj.light_linking.receiver_collection = parts
        elif original.name.startswith('Door_Leaf_'):
            leaves.append(obj)
        elif original.name == 'Passage_HeaderPlate':
            header = obj
            header.hide_render = True
        elif 'flush threshold' in original.name:
            sill = obj
            sill.hide_render = True
        else:
            wall.append(obj)
    assert len(leaves) == 2 and len(wall) > 8
    depths = [(o.matrix_world @ v.co).y for o in leaves for v in o.data.vertices]
    track_center = (min(depths) + max(depths)) / 2
    for y in [-1, 1]:
        for x, z, power, color in [(-3.5, 7, 570, (1,.86,.75)), (4, 4, 350, (.78,.87,1))]:
            light = bpy.data.lights.new('Studio softbox', 'AREA')
            light.energy, light.shape, light.size, light.color = power, 'DISK', 6, color
            obj = bpy.data.objects.new(light.name, light)
            scene.collection.objects.link(obj)
            obj.location = (x, y*5, z)
            obj.rotation_euler = (Vector((0,0,2.4))-obj.location).to_track_quat('-Z','Y').to_euler()
    cam = bpy.data.objects.new('Bake projection', bpy.data.cameras.new('Bake projection'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    frame = np.full((1024,1024,3), [67,70,80], np.uint8)
    leaf = np.full((512,1024,3), [86,74,73], np.uint8)

    def capture(atlas, tile, width, height, z, back=False, overhead=False):
        x,y,w,h = tile
        scene.render.resolution_x, scene.render.resolution_y = w,h
        # The physical box and the texel rectangle can have slightly different aspect ratios.
        ratio = width*h/(height*w)
        scene.render.pixel_aspect_x = max(ratio,1.)
        scene.render.pixel_aspect_y = max(1./ratio,1.)
        cam.data.ortho_scale = width
        if overhead:
            cam.location = (0,.1285,8)
            cam.rotation_euler = (0,0,0)
        else:
            cam.location = (0, 8 if back else -8, z)
            cam.rotation_euler = (math.pi/2, 0, math.pi if back else 0)
        with tempfile.TemporaryDirectory() as tmp:
            scene.render.filepath = str(Path(tmp)/'face.png')
            bpy.ops.render.render(scene=scene.name, write_still=True)
            image = bpy.data.images.load(scene.render.filepath)
            image.colorspace_settings.name = 'Non-Color'
            rgba = np.empty(w*h*4, dtype=np.float32)
            image.pixels.foreach_get(rgba)
            rgba = rgba.reshape(h,w,4)
            rgb = np.uint8(np.clip(rgba[:,:,:3],0,1)*255+.5)
            mask = rgba[:,:,3] > .5
            assert mask.sum() > w*h*.40
            # Dilate the real edge colour into the aperture for texture filtering.
            for _ in range(5):
                old = mask.copy()
                for dy,dx in [(0,1),(0,-1),(1,0),(-1,0)]:
                    moved = np.roll(old,(dy,dx),(0,1))
                    fill = ~mask & moved
                    rgb[fill] = np.roll(rgb,(dy,dx),(0,1))[fill]
                    mask |= fill
            rgb[~mask] = [59,52,59]
            atlas[y-3:y+h+3,x-3:x+w+3] = np.pad(rgb,((3,3),(3,3),(0,0)),mode='edge')
            bpy.data.images.remove(image)

    for obj in leaves: obj.hide_render = True
    for tile, back in [(FRAME_TILE,False),(REAR_TILE,True)]:
        capture(frame,tile,8.60,5.5,2.75,back)
    for obj in wall: obj.hide_render = True
    sill.hide_render = False
    capture(frame,SILL_TILE,4.284,1.977,0,overhead=True)
    sill.hide_render = True
    header.hide_render = False
    capture(frame,HEADER_TILE,3.294,.714,4.467)
    header.hide_render = True
    for obj in leaves: obj.hide_render = False
    for tile, back in [(LEAF_FRONT,False),(LEAF_BACK,True)]:
        capture(leaf,tile,4.244,3.533,1.7805,back)
    # Orange core under the enamel. A chip keeps its original colour variant even
    # after it leaves physics and moves to the thin-instance batch.
    for variant, gain in enumerate([.93,1.,1.065]):
        for face,color in enumerate([(194,94,60),(222,117,74),(147,68,46),(181,85,55),(205,100,63)]):
            x,y=64+128*face,444+26*variant
            leaf[y-10:y+11,x-54:x+55] = np.round(np.array(color)*gain).astype(np.uint8)
    return frame,leaf,track_center


def image_material(name, rgb, path):
    h,w,_ = rgb.shape
    image = bpy.data.images.get(name) or bpy.data.images.new(name,w,h,alpha=False)
    rgba = np.ones((h,w,4), np.float32)
    rgba[:,:,:3] = rgb/255.
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(path)
    image.file_format = 'PNG'
    image.save()
    image.pack()
    image.filepath = bpy.path.relpath(str(path))
    mat = bpy.data.materials.get('Baked • '+name) or bpy.data.materials.new('Baked • '+name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = next((n for n in nodes if n.type=='TEX_IMAGE'),None) or nodes.new('ShaderNodeTexImage')
    tex.image = image
    mat.node_tree.links.new(tex.outputs['Color'],next(n for n in nodes if n.type=='OUTPUT_MATERIAL').inputs['Surface'])
    return mat


def projected(tile, x, z, back=False):
    u,v,w,h = tile
    return ((u+w*(.5+(-x if back else x)/8.60))/1024,(v+h*z/5.5)/1024)


class Proxy:
    def __init__(self):
        self.points, self.faces, self.uv = [],[],[]

    def face(self, verts, uv):
        i = len(self.points)
        self.points.extend(verts)
        self.faces.append(list(range(i,i+len(verts))))
        self.uv.extend(uv)

    def mesh(self, name, mat):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.faces)
        mesh.update()
        mesh.materials.append(mat)
        mesh.uv_layers.new(name='Baked atlas').data.foreach_set('uv',np.array(self.uv,dtype=np.float32).ravel())
        return mesh


def frame_mesh(mat):
    mesh = Proxy()
    # Follow the mitres of the sculpt in UV space. The last row fits the existing
    # 4.2 x 3.0 m rectangular collision opening, on both sides of the tunnel.
    outer = [(-4.3,0),(-4.3,3.26),(-4.3,5.5),(4.3,5.5),(4.3,3.26),(4.3,0)]
    trim = [(-2.51,0),(-2.68,3.255),(-1.98,4.105),(1.98,4.105),(2.68,3.255),(2.51,0)]
    throat = [(-2.10,0),(-2.10,3.0),(-1.72,3.344),(1.72,3.344),(2.10,3.0),(2.10,0)]
    swatch = [(.95,.97)]*4
    def path(contour,depth,inner=False):
        return [(x,depth,min(z,3.) if inner else z) for x,z in contour]
    # Seat the ends on the two column sockets (wall-local Y=0). Only the
    # moulding projects into the room. The leaves slide in the pocket behind it.
    for back,tile,direction in [(False,FRAME_TILE,-1),(True,REAR_TILE,1)]:
        rows = [path(outer,1.025 if back else .005),path(trim,1.073 if back else -.072),
                path(throat,1.10 if back else -.206,True)]
        for a,b,src_a,src_b in zip(rows,rows[1:],[outer,trim],[trim,throat]):
            for i in range(5):
                j=i+1
                verts=[a[i],a[j],b[j],b[i]]
                uv=[projected(tile,x,z,back) for x,z in (src_a[i],src_a[j],src_b[j],src_b[i])]
                mesh.face(verts[::direction],uv[::direction])
    a,b=path(throat,-.206,True),path(throat,1.10,True)
    for i in range(5): mesh.face([a[i],b[i],b[i+1],a[i+1]],swatch)
    a,b=path(outer,.005),path(outer,1.025)
    for i in range(5): mesh.face([a[i],a[i+1],b[i+1],b[i]],swatch)
    # Flush sill, visible when the two leaves open.
    u,v,w,h=SILL_TILE
    mesh.face([(-2.10,-.86,.018),(2.10,-.86,.018),(2.10,1.117,.018),(-2.10,1.117,.018)],
              [(u/1024,v/1024),((u+w)/1024,v/1024),((u+w)/1024,(v+h)/1024),(u/1024,(v+h)/1024)])
    # The enamel plaque retains its raised, clipped silhouette from oblique views.
    w,h,c=3.294,.714,.135
    border=[(-w/2+c,-h/2),(w/2-c,-h/2),(w/2,-h/2+c),(w/2,h/2-c),
            (w/2-c,h/2),(-w/2+c,h/2),(-w/2,h/2-c),(-w/2,-h/2+c)]
    rear=[(x,-.014,4.467+z) for x,z in border]
    face=[(x,-.276,4.467+z) for x,z in border]
    u,v,tw,th=HEADER_TILE
    mesh.face(face,[((u+tw*(x/w+.5))/1024,(v+th*(z/h+.5))/1024) for x,z in border])
    for i in range(len(face)):
        j=(i+1)%len(face)
        mesh.face([rear[i],rear[j],face[j],face[i]],swatch)
    return mesh.mesh('Passage • baked frame',mat)


def preview_leaf(mat, left, track_center):
    mesh = Proxy()
    # Each leaf covers half the 4.2 m opening with whole 25 cm voxels.
    half_width = math.ceil(2.10 / .25) * .25
    lo,hi = (-half_width,0) if left else (0,half_width)
    near,far=track_center-.375,track_center+.375
    for rear,tile,y in [(False,LEAF_FRONT,near),(True,LEAF_BACK,far)]:
        u,v,w,h=tile
        t0,t1=(0,.5) if left else (.5,1)
        points=[(lo,y,0),(hi,y,0),(hi,y,3),(lo,y,3)]
        uv=[((u+w*(1-t if rear else t))/1024,(v+h*z)/512) for t,z in [(t0,0),(t1,0),(t1,1),(t0,1)]]
        mesh.face(points,uv)
    for x in [lo,hi]:
        mesh.face([(x,near,0),(x,far,0),(x,far,3),(x,near,3)],[(.0625,470/512)]*4)
    for z in [0,3]:
        mesh.face([(lo,near,z),(hi,near,z),(hi,far,z),(lo,far,z)],[(.1875,470/512)]*4)
    return mesh.mesh('Passage • preview leaf',mat)


frame,leaf,track_center=bake()
bpy.ops.wm.open_mainfile(filepath=str(MODELS/'Reactor_Room_Mobile.blend'))
modules=bpy.data.collections['Room • lightweight modules']
sector=next(o for o in modules.objects if o.name.startswith('Sector 06'))
frame_mat=image_material('PassageFrame',frame,MODELS/'Reactor_Room_Textures/PassageFrame.png')
leaf_mat=image_material('PassageLeaves',leaf,PUBLIC/'PassageLeaves.png')
sector.data=frame_mesh(frame_mat)
sector.name='Sector 06 • sliding passage'
sector['authoredPortal']=True
group=bpy.data.collections.get('Wall_SlidingDoor_LP')
if not group:
    group=bpy.data.collections.new('Wall_SlidingDoor_LP')
    bpy.context.scene.collection.children.link(group)
    group.objects.link(sector)
for key in ('L','R'):
    name='Passage_PreviewLeaf_'+key
    obj=group.objects.get(name)
    mesh=preview_leaf(leaf_mat,key=='L',track_center)
    if obj: obj.data=mesh
    else:
        obj=bpy.data.objects.new(name,mesh)
        group.objects.link(obj)
    obj.parent=sector
    obj['previewOnly']=True
anchor=group.objects.get('Passage_HeaderAnchor_LP')
if not anchor:
    anchor=bpy.data.objects.new('Passage_HeaderAnchor_LP',None)
    group.objects.link(anchor)
anchor.parent=sector
anchor.location=(0,-.283,4.467)
anchor.empty_display_size=.07
track=group.objects.get('Passage_LeafTrack_LP')
if not track:
    track=bpy.data.objects.new('Passage_LeafTrack_LP',None)
    group.objects.link(track)
track.parent=sector
track.location=(0,track_center,0)
track.empty_display_size=.1
# The plaque is painted into the frame. Only the editable preview has lettering;
# the game paints the current locale on the anchor.
label=group.objects.get('Passage_HeaderPreview')
if not label:
    with bpy.data.libraries.load(str(MODELS/'Reactor_Room_High.blend')) as (_,src):
        src.curves=['Passage • editable lettering']
    label=bpy.data.objects.new('Passage_HeaderPreview',src.curves[0])
    group.objects.link(label)
label.parent=anchor
label.rotation_euler.x=math.pi/2
label['previewOnly']=True
bpy.ops.wm.save_as_mainfile(filepath=str(MODELS/'Reactor_Room_Mobile.blend'),compress=True)
