"""Run with background Blender. Bake the detailed airlock into the mobile room."""
from pathlib import Path
import math
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / 'art/models'
SIZE = 1024
pixels = np.zeros((SIZE, SIZE, 4), dtype=np.float32)
pixels[:, :, 3] = 1
bpy.ops.wm.open_mainfile(filepath=str(MODELS / 'Reactor_Room_High.blend'))
wall = bpy.data.collections['Wall_TrashAirlock_HP']
housing = wall.objects['Airlock_Housing_HP']
button = wall.objects['Airlock_EjectButton_HP']
inner = wall.objects['Airlock_InnerDoor_HP']
outer = wall.objects['Airlock_OuterDoor_HP']
cx, cz = -.47, 1.94
controls = {name: tuple(wall.objects[name].location) for name in
            ('Airlock_InnerInteract', 'Airlock_LoadTarget', 'Airlock_EjectOrigin', 'Airlock_EjectButton_HP')}
travel = float(inner['travel_m'])
assert travel == outer['travel_m']


def capture(parts, tile, centre, right, up, normal, width, height, distance):
    """Orthographic material + contact shadow bake, with two texels of padding."""
    points, polygons, shades = [], [], []
    key = Vector((-.36, -.69, .85)).normalized()
    dg = bpy.context.evaluated_depsgraph_get()
    for obj, matrix in parts:
        ev = obj.evaluated_get(dg)
        mesh = ev.to_mesh()
        offset = len(points)
        points.extend(matrix @ v.co for v in mesh.vertices)
        tones = []
        for mat in mesh.materials:
            if mat.name == 'Airlock • ready lens':
                # Its live lens covers this recess. Keep the backing dark even at oblique angles.
                tones.append((np.array([.030, .052, .039]), np.zeros(3)))
                continue
            shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            tones.append((np.array(shader.inputs['Base Color'].default_value[:3]),
                          np.array(shader.inputs['Emission Color'].default_value[:3]) *
                          min(shader.inputs['Emission Strength'].default_value, 2) * .5))
        for p in mesh.polygons:
            polygons.append([offset + i for i in p.vertices])
            color, emission = tones[p.material_index]
            n = (matrix.to_3x3() @ p.normal).normalized()
            shade = color * (.76 + .47 * max(0, n.dot(key))) + emission
            shades.append((shade, shade*.80))
        ev.to_mesh_clear()
    tree = BVHTree.FromPolygons(points, polygons)
    centre, right, up, normal = map(Vector, (centre, right, up, normal))
    x, y, w, h = tile
    for j in range(-2, h+2):
        start = centre + normal*distance + up*((min(max(j,0),h-1)+.5)/h-.5)*height
        for i in range(-2,w+2):
            pos = start + right*((min(max(i,0),w-1)+.5)/w-.5)*width
            hit, _, face, _ = tree.ray_cast(pos, -normal, distance+.9)
            if face is None:
                continue
            shadow = tree.ray_cast(hit+key*.002,key,.26)[0] is not None
            pixels[y+j,x+i,:3] = shades[face][int(shadow)]
    # Extend island colours past clipped corners and into the frame/door seam.
    patch=pixels[y-2:y+h+2,x-2:x+w+2,:3]
    valid=np.any(patch!=0,axis=2)
    for _ in range(5):
        old=valid.copy()
        for shift in [(0,1),(0,-1),(1,0),(-1,0)]:
            fill=~valid & np.roll(old,shift,(0,1))
            patch[fill]=np.roll(patch,shift,(0,1))[fill]
            valid |= fill
    def uv(p):
        delta=Vector(p)-centre
        return ((x+w*(.5+delta.dot(right)/width))/SIZE,(y+h*(.5+delta.dot(up)/height))/SIZE)
    return uv


I=Matrix.Identity(4)
heading=[wall.objects[name] for name in ('Airlock_Header_Main','Airlock_Header_Sub')]
# The Blender preview keeps its raised lettering. Only the button caption is baked.
heading_preview=[(o.data.name,o.matrix_basis.copy()) for o in heading]
caption=wall.objects['Airlock_ButtonCaption']
front=capture([(housing,I),(caption,caption.matrix_basis.copy())],
              (3,3,1018,650),(0,0,2.75),(1,0,0),(0,0,1),(0,-1,0),8.60,5.5,1)
switch=capture([(button,I)],(3,660,122,122),(0,0,0),(1,0,0),(0,0,1),(0,-1,0),.84,.84,.5)
chamber=[(wall.objects['Airlock_OutboardChamber_HP'],I)]
floor=capture(chamber,(131,660,288,185),(cx,1.4,.365),(1,0,0),(0,1,0),(0,0,1),4.48,3.04,1.2)
side=capture(chamber,(425,660,206,210),(cx-2.24,1.4,1.95),(0,1,0),(0,0,1),(1,0,0),3.04,3.17,1.2)
ceiling=capture(chamber,(637,660,288,185),(cx,1.4,3.535),(1,0,0),(0,1,0),(0,0,-1),4.48,3.04,1.2)
def other_side(p):
    return side((2*cx-p[0],p[1],p[2]))


def swatch(i, rgb):
    x,y=18+28*i,926
    rgb=np.array(rgb)/255
    pixels[y-8:y+9,x-8:x+9,:3]=np.where(rgb<.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    return lambda p: (x/SIZE,y/SIZE)


graphite,ceramic,metal,teal,cyan,rubber,signal,corner=[swatch(i,c) for i,c in enumerate([
    (53,56,74),(222,192,180),(103,115,135),(61,123,134),(61,223,246),(69,82,103),(170,59,50),(91,123,138)])]


def outline(x,z,w,h,c):
    l,r=x-w/2,x+w/2;b,t=z-h/2,z+h/2
    return [(l+c,b),(r-c,b),(r,b+c),(r,t-c),(r-c,t),(l+c,t),(l,t-c),(l,b+c)]


def loop(outline,y):
    return [(x,y,z) for x,z in outline]


class Proxy:
    def __init__(self):
        self.v=[];self.f=[];self.uv=[]
    def face(self, points, mapping):
        start=len(self.v);self.v.extend(points);self.f.append(tuple(range(start,start+len(points))))
        self.uv.extend(mapping(p) for p in points)
    def bridge(self,a,b,mapping):
        for i in range(len(a)):
            j=(i+1)%len(a)
            self.face([a[i],a[j],b[j],b[i]],mapping[i] if isinstance(mapping,list) else mapping)
    def disk(self,contour,y,back,mapping,edge):
        a,b=loop(contour,y),loop(contour,back)
        self.face(a,mapping);self.bridge(a,b,edge);self.face(b[::-1],edge)
    def mesh(self,name,mat):
        data=bpy.data.meshes.new(name);data.from_pydata(self.v,[],self.f);data.update()
        data.materials.append(mat)
        uv=data.uv_layers.new(name='Atlas')
        uv.data.foreach_set('uv',np.asarray(self.uv,dtype=np.float32).ravel())
        return data


def opening(w,h,c,y):
    return loop(outline(cx,cz,w,h,c),y)


shell=Proxy()
perimeter=loop(outline(0,2.75,8.60,5.5,.05),-.13)
outer_trim=opening(5.17,3.76,.52,-.18)
arch=opening(4.70,3.37,.42,-.398)
throat=opening(4.46,3.14,.32,-.398)
shell.bridge(perimeter,outer_trim,front);shell.bridge(outer_trim,arch,front);shell.bridge(arch,throat,front)
rear=loop(outline(0,2.75,8.60,5.5,.05),.52)
shell.bridge(rear,perimeter,metal)
shell.bridge(rear,opening(4.58,3.28,.36,.52),teal)
shell.bridge(throat,opening(4.48,3.17,.33,-.15),rubber)
for contour,y,edge in [(outline(cx,4.40,4.05,1.05,.20),-.38,metal),
                       (outline(2.79,1.613,1.32,2.493,.17),-.34,teal)]:
    shell.disk(contour,y,-.124,front,edge)
start=opening(4.48,3.17,.33,-.15)
end=opening(4.48,3.17,.33,2.88)
shell.bridge(start,end,[floor,corner,other_side,teal,ceiling,teal,side,corner])
outside=opening(4.75,3.42,.38,2.89)
shell.bridge(outside,opening(4.75,3.42,.38,.30),metal)
shell.bridge(outside,end,metal)
shell.bridge(end,opening(4.46,3.14,.32,2.73),cyan)

leaf=Proxy()
edge=opening(4.48,3.16,.35,0); lip=opening(4.35,3.03,.29,-.034)
window=opening(4.28,2.96,.255,-.034)
leaf.bridge(edge,lip,metal);leaf.bridge(lip,window,cyan)
leaf.bridge(edge,opening(4.48,3.16,.35,.056),rubber)
# Keep the four small glass markings visible from the room when the doors are closed.
glazing_ink=swatch(8,(150,195,205))
for face in inner.data.polygons:
    if inner.data.materials[face.material_index].name=='Airlock • glazing marks' and face.normal.y<-.93:
        leaf.face([tuple(inner.data.vertices[i].co) for i in face.vertices],glazing_ink)
pane=Proxy();pane.face(window,cyan)
button_lp=Proxy()
button_lp.disk(outline(0,0,.84,.84,.23),-.165,-.035,switch,signal)
ready_lp=Proxy()
ready_lp.face(loop(outline(0,0,.279,.21,.03),0),cyan)

bpy.ops.wm.open_mainfile(filepath=str(MODELS/'Reactor_Room_Mobile.blend'))
scene=bpy.context.scene
modules=bpy.data.collections['Room • lightweight modules']
sector=next(o for o in modules.objects if o.name.startswith('Sector 07'))
wall_pose=sector.matrix_world.copy()
group=bpy.data.collections.get('Wall_TrashAirlock_LP')
if group:
    for obj in list(group.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
else:
    group=bpy.data.collections.new('Wall_TrashAirlock_LP');scene.collection.children.link(group)
    group.asset_mark()
    bpy.data.objects.remove(sector,do_unlink=True)

atlas=bpy.data.images.get('TrashAirlock') or bpy.data.images.new('TrashAirlock',SIZE,SIZE,alpha=False)
rgb=np.clip(pixels[:,:,:3],0,1)
pixels[:,:,:3]=np.where(rgb<=.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
atlas.pixels.foreach_set(pixels.ravel())
atlas.filepath_raw=str(MODELS/'Reactor_Room_Textures/TrashAirlock.png')
atlas.file_format='PNG';atlas.save();atlas.pack();atlas.filepath='//Reactor_Room_Textures/TrashAirlock.png'
def material(name):
    mat=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes=True;mat.use_backface_culling=False
    return mat
paint=material('Baked • TrashAirlock')
nodes=paint.node_tree.nodes
texture=next((n for n in nodes if n.type=='TEX_IMAGE'),None) or nodes.new('ShaderNodeTexImage')
texture.image=atlas
paint.node_tree.links.new(texture.outputs['Color'],next(n for n in nodes if n.type=='OUTPUT_MATERIAL').inputs['Surface'])
glass=material('Airlock • mobile pressure glass')
bs=next(n for n in glass.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
bs.inputs['Base Color'].default_value=(.18,.65,.76,1)
bs.inputs['Roughness'].default_value=.65;bs.inputs['Alpha'].default_value=.085
glass.surface_render_method='BLENDED'
def node(name,data,parent=None,loc=(0,0,0)):
    o=bpy.data.objects.new(name,data);group.objects.link(o);o.parent=parent;o.location=loc
    return o
root=node('Sector 07 • trash airlock',shell.mesh('Airlock • baked housing',paint))
modules.objects.link(root);root.matrix_world=wall_pose
node('Airlock_HeaderAnchor_LP',None,root,(-.19,-.392,4.39))
with bpy.data.libraries.load(str(MODELS/'Reactor_Room_High.blend')) as (_, preview):
    preview.meshes=[name for name,_ in heading_preview]
for data,(_,pose) in zip(preview.meshes,heading_preview):
    lettering=node('Airlock_HeaderPreview',data,root)
    lettering.matrix_basis=pose
    lettering['previewOnly']=True
frame_mesh=leaf.mesh('Airlock • sliding seal',paint)
exterior_glass=bpy.data.materials['Reactor • exterior glazing']
for label,y,pane_material in [('Inner',-.004,glass),('Outer',2.80,exterior_glass)]:
    o=node('Airlock_'+label+'Door_LP',frame_mesh,root,(0,y,0))
    o['travelMeters']=travel
    node('Airlock_'+label+'Glass_LP',pane.mesh('Airlock • '+label+' sheet',pane_material),o,(0,.044,0))
node('Airlock_Button_LP',button_lp.mesh('Airlock • button face',paint),root,controls['Airlock_EjectButton_HP'])
green=material('Airlock • mobile ready lens')
bg=next(n for n in green.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
bg.inputs['Base Color'].default_value=(.15,1,.12,1)
bg.inputs['Emission Color'].default_value=(.15,1,.12,1)
bg.inputs['Emission Strength'].default_value=.65
node('Airlock_Ready_LP',ready_lp.mesh('Airlock • ready signal',green),root,(3.035,-.351,2.43))
for name,loc in controls.items():
    if name!='Airlock_EjectButton_HP':node(name+'_LP',None,root,loc)

# The lamp removed in sector 07 was painted into the deck atlas. Redirect just
# its footprint on the rail to adjacent enamel, retaining the other seven lamps.
deck=next(o for o in modules.objects if o.name.startswith('Deck'))
if not deck.data.get('airlock_beacon_removed'):
    bm=bmesh.new();bm.from_mesh(deck.data)
    for y in (-1.55,1.55):
        faces=[f for f in bm.faces if all(10.28<v.co.x<10.98 for v in f.verts) and min(v.co.y for v in f.verts)<y<max(v.co.y for v in f.verts)]
        geom={item for f in faces for item in (*f.verts,*f.edges,f)}
        bmesh.ops.bisect_plane(bm,geom=list(geom),plane_co=(0,y,0),plane_no=(0,1,0),dist=.00001)
    uv=bm.loops.layers.uv.active
    patch=next(f for f in bm.faces if abs(f.calc_center_median().x-10.63)<.002 and all(abs(v.co.y)<1.56 for v in f.verts))
    for l in patch.loops:l[uv].uv.y=.61+(l[uv].uv.y-.5)*.05
    bm.to_mesh(deck.data);bm.free()
    deck.data['airlock_beacon_removed']=True
camera_name='Interior • trash airlock (mobile)'
camera=bpy.data.objects.get(camera_name)
if camera is None:
    camera=bpy.data.objects.new(camera_name,bpy.data.cameras.new(camera_name))
    bpy.data.collections['Interior views'].objects.link(camera)
camera.location=wall_pose@Vector((.75,-5.85,2.62))
camera.rotation_euler=(wall_pose@Vector((.05,0,2.53))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=20
scene.camera=camera
bpy.ops.wm.save_as_mainfile(filepath=str(MODELS/'Reactor_Room_Mobile.blend'),compress=True)
