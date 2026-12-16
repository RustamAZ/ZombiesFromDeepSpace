"""Build the mobile core from the detailed room. Run in a background Blender:
blender -b art/models/Reactor_Room_High.blend -P tools/blender/export_reactor_core.py
Only the standalone mobile blend and the game GLB are written.
"""
from pathlib import Path
from math import cos, sin, tau, pi
import json
import struct
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

assert bpy.app.background and Path(bpy.data.filepath).name == 'Reactor_Room_High.blend'
ROOT = Path(__file__).resolve().parents[2]
CORE = bpy.data.collections['Reactor_Core_HP']
scene = bpy.context.scene
start, last = CORE.objects['Core HP • Assembly']['preview_frames']
scene.frame_set(start)
graph = bpy.context.evaluated_depsgraph_get()
source = [o for o in CORE.all_objects if o.type == 'MESH']
triangles = sum(len(o.evaluated_get(graph).data.loop_triangles) for o in source)
side = 1024
atlas = np.zeros((side,side,4),dtype=np.float32)
atlas[:,:,3] = 1
align = Matrix.Rotation(-pi/4,4,'Z')  # same exit orientation as reactor-room.glb


def obj(name):
    return bpy.data.objects['Core HP • '+name]


def label(o):
    return o.name.split(' • ')[1].split('.')[0]


def color(o):
    return o.active_material.name.split(' • ')[1]


colors = {color(o): o.active_material.diffuse_color[:3] for o in source}
lights = {'Hot emitter':(.44,1,1),'Ion rails':(.018,.85,1),
          'Signal amber':(1,.38,.012),'Lamp centres':(1,.89,.23)}
# The atlas is a byte image. Convert Blender's linear material colours to
# sRGB before mixing painted panels and the display-referred lamp colours.
for name,value in colors.items():
    linear = np.asarray(value)
    colors[name] = np.where(linear < .0031308,12.92*linear,1.055*linear**(1/2.4)-.055)
colors.update(lights)
# Flat enamel and steel share one shaded ramp per material on the top strip.
for i, (name, rgb) in enumerate(colors.items()):
    shade = np.linspace(.48,1.24,96) if name not in lights else np.ones(96)
    atlas[928:,i*64:(i+1)*64,:3] = np.minimum(1,shade[:,None,None]*np.array(rgb))


def swatch(name, light):
    return ((list(colors).index(name)*64+32)/side,(936+80*max(0,min(1,light)))/side)


def blur(values, radius):
    out = values
    for axis in (0,1):
        widths = [(0,0)]*3
        widths[axis] = (radius+1,radius)
        integral = np.pad(out,widths,mode='edge').cumsum(axis=axis)
        out = (integral.take(range(2*radius+1,integral.shape[axis]),axis=axis)
               - integral.take(range(out.shape[axis]),axis=axis))/(2*radius+1)
    return out


# Project the actual bevelled source onto reusable face patches. Each ray carries
# the first visible surface, its normal, depth and emissive mask into the bake.
def patch(rect, bounds, names, view=Matrix.Identity(4), lower_only=False):
    x,y,w,h = rect
    x0,y0,x1,y1 = bounds
    verts,faces,materials = [],[],[]
    for ob in source:
        if label(ob) not in names or (lower_only and ob.matrix_world.translation.z > 2):
            continue
        ev = ob.evaluated_get(graph)
        mat = view @ ev.matrix_world
        offset = len(verts)
        verts.extend(mat @ v.co for v in ev.data.vertices)
        faces.extend(tuple(offset+i for i in p.vertices) for p in ev.data.polygons)
        materials.extend([color(ob)]*len(ev.data.polygons))
    tree = BVHTree.FromPolygons(verts,faces)
    image = np.zeros((h,w,3))
    depth = np.zeros((h,w,1))
    glow = np.zeros_like(image)
    for row in range(h):
        sy = y0+(y1-y0)*(row+.5)/h
        for col in range(w):
            sx = x0+(x1-x0)*(col+.5)/w
            point,normal,index,_ = tree.ray_cast((sx,sy,10),(0,0,-1))
            if point is None:
                continue
            key = materials[index]
            depth[row,col,0] = point.z
            value = colors[key]
            if key in lights:
                glow[row,col] = image[row,col] = value
            else:
                image[row,col] = np.array(value)*(.8+.24*normal.y-.17*normal.x+.12*normal.z+.16*row/h)
    # Local contact shadows and lamp spill stay visible on simplified graphics.
    contact = np.clip((blur(depth,7)-depth)*10,0,.37)
    spill = blur(blur(glow,6),4)*.36 + blur(blur(glow,18),13)*.32
    image = np.minimum(image*(1-contact)+spill,1)
    atlas[y-6:y+h+6,x-6:x+w+6,:3] = np.pad(image,((6,6),(6,6),(0,0)),mode='edge')

    def uv(p):
        return ((x+w*(p[0]-x0)/(x1-x0))/side,(y+h*(p[1]-y0)/(y1-y0))/side)
    return uv


front = Matrix.Rotation(-pi/2,4,'X')
crystal = obj('Crystal')
cube_uv = patch((8,8,432,432),(-.56,-.56,.56,.56),
    {'Faceted heart','Edge light','Facet','Inner gradient','Energy cell','Flux mark','Facet rivet','Corner lock'},
    front @ crystal.matrix_world.inverted())
coil_uv = patch((456,8,432,432),(-.985,-.985,.985,.985),
    {'Emitter disc','Field coil','Projector','Coil ticks','Flux trace'},lower_only=True)
floor_uv = patch((8,456,560,352),(-1.16,-2.8,1.16,-1.36),
    {'Walkway','Dock seal','Deck guide','Index marks','Service seam','Intake ribs'})


def face_patch(rect,base,*parts):
    o = obj(base)
    x,_,z = o.dimensions/2
    return patch(rect,(-x,-z,x,z),{base,*parts},front @ o.matrix_world.inverted())


panels = {
    'Lamp bezel':face_patch((584,456,304,120),'Lamp bezel','Amber lens','Warm strip','Recessed stud'),
    'Shield skin':face_patch((584,592,224,200),'Shield skin','Shield well','Air vane'),
    'Coupler pod':face_patch((824,592,184,124),'Coupler pod','Pod inset','Pod light'),
    'Crown':face_patch((584,808,262,110),'Crown','Crown inset','Status lamp','Crown bolt'),
    'Lock shoe':face_patch((864,736,144,182),'Lock shoe','Latch','Latch stud'),
    'Corner armour':face_patch((904,8,102,246),'Corner armour','Cap stripe'),
    'Vertical frame':face_patch((904,270,32,300),'Vertical frame','Vertical tracer'),
    'Plinth inset':face_patch((8,824,512,90),'Plinth inset','Intake fin'),
}
class Batch:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.coords = []

    def face(self,points,uv):
        n = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(n,n+len(points))))
        self.coords.extend(uv)

    def mesh(self,name,material):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.vertices,[],self.faces)
        data.update()
        data.materials.append(material)
        layer = data.uv_layers.new()
        layer.data.foreach_set('uv',np.asarray(self.coords,dtype=np.float32).reshape(-1))
        ob = bpy.data.objects.new(name,data)
        bpy.context.scene.collection.objects.link(ob)
        return ob


housing,heart,window = Batch(),Batch(),Batch()


def ring(n,r,z):
    return [Vector((r*cos((i+.5)*tau/n),r*sin((i+.5)*tau/n),z)) for i in range(n)]


def bridge(bottom,top,material,batch=housing):
    for i in range(len(top)):
        points = (bottom[i-1],bottom[i],top[i],top[i-1])
        normal = (points[1]-points[0]).cross(points[2]-points[0]).normalized()
        light = .51+.24*normal.z-.13*normal.x-.06*normal.y
        if material=='Ceramic shells':
            light += .12
        if material=='Carbon seals':
            light -= .16
        batch.face(points,[swatch(material,light+v) for v in (-.115,-.115,.115,.115)])


# Only the exposed surfaces of the stepped shell are needed. Match the top
# and bottom radii to the two sockets rather than scaling the room around it.
def profile(n,base,*levels):
    a = ring(n,*base)
    for name,r,z in levels:
        b = ring(n,r,z)
        bridge(a,b,name)
        a = b


dark,blue,steel,teal = 'Carbon seals','Midnight enamel','Brushed alloy','Lagoon'
white,cyan,orange = 'Ceramic shells','Ion rails','Apricot'
profile(8,(3.015,-.22),(dark,3.015,.016))
for i in range(8):
    arc = Matrix.Rotation(i*pi/4,4,'Z')
    pts = [Vector((r*sin(a),-r*cos(a),.016)) for r,a in
           [(3.015,-pi/8),(3.015,pi/8),(1.6,pi/8),(1.6,-pi/8)]]
    housing.face([arc@p for p in pts],[floor_uv(p) for p in pts])

profile(8,(1.8,.01),(dark,1.8,.166),(teal,1.739,.39),(orange,1.72,.46),
        (blue,1.33,.945),(blue,1.11,.945))
profile(24,(1.19,.899),(dark,1.441,.899),(dark,1.441,.977),(white,1.412,1.1),
        (teal,1.135,1.26),(dark,1.14,1.31),(cyan,1.104,1.378),(steel,1.116,1.413),(dark,.91,1.43))
profile(24,(.91,3.268),(steel,1.116,3.268),(steel,1.116,3.32),
        (cyan,1.127,3.414),(dark,1.155,3.465),(teal,1.397,3.734),(white,1.449,3.875),
        (dark,1.444,3.964),(blue,1.53,4.047),(orange,1.621,4.14),(blue,2.2,4.65),
        (dark,2.26,4.682),(cyan,2.314,4.798),(blue,2.335,4.859),(steel,2.425,4.86),
        (steel,2.48,4.996),(dark,2.615,5.46),(teal,2.771,5.699),
        (white,2.915,5.823),(dark,3.09,6.03),(dark,3.09,6.09))
cap = ring(24,3.09,6.09)
housing.face(cap,[swatch(dark,.6)]*len(cap))
bridge(ring(32,1.012,1.4),ring(32,1.012,3.3),dark,window)
for z in (1.43,3.268):
    pts = ring(24,.963,z)
    if z>2:
        pts.reverse()
    housing.face(pts,[coil_uv(p) for p in pts])

# Preserve the silhouette of the raised covers. Their vents, screws and
# luminous inserts have already been projected onto the front face.
for ob in source:
    key = label(ob)
    if key not in panels and key not in ('Lower fairing','Angled shield','Ceiling link'):
        continue
    for polygon in ob.data.polygons:
        # Back faces of the chamber posts are visible through the glass.
        if polygon.normal.y > .99 and key not in ('Vertical frame','Lock shoe'):
            continue
        pts = [ob.data.vertices[i].co for i in polygon.vertices]
        if key in panels and polygon.normal.y < -.99:
            uv = [panels[key]((v.x,v.z)) for v in pts]
        else:
            normal = ob.matrix_world.to_3x3()@polygon.normal
            light = .53+.26*normal.z-.13*normal.x
            uv = [swatch(color(ob),light+.22*v.z) for v in pts]
        housing.face([ob.matrix_world@p for p in pts],uv)

# A single moving mesh. The slight tilt is baked into the faces and only
# the vertical motion and rotation around the shaft axis remain animated.
for i in range(6):
    orient = Matrix.Rotation(i*pi/2,4,'Z') if i<4 else Matrix.Rotation(pi/2 if i==4 else -pi/2,4,'X')
    transform = crystal.matrix_local @ orient
    points = [Vector((x,-.56,z)) for x,z in [(-.56,-.56),(.56,-.56),(.56,.56),(-.56,.56)]]
    heart.face([transform@p for p in points],[cube_uv((v.x,v.z)) for v in points])
for ob in source:
    if label(ob)=='Corner lock':
        transform = obj('Suspension').matrix_world.inverted() @ ob.matrix_world
        for p in ob.data.polygons:
            if (transform.to_3x3()@p.normal).dot(transform.translation)<0:
                continue
            pts = [transform @ ob.data.vertices[i].co for i in p.vertices]
            heart.face(pts,[swatch(teal,.52+.29*v.z) for v in pts])

# Sample the original cyclic action including the seam key, independent of the
# frame where the artist last saved the room. Keep the high-poly file untouched.
motion = []
fps = scene.render.fps
for frame in range(start,last+2,4):
    scene.frame_set(frame)
    pivot = obj('Suspension')
    motion.append((frame-start,pivot.location.z,pivot.rotation_euler.z))
assert motion[-1][0] == last-start+1

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = fps
scene.frame_start = 0
scene.frame_end = motion[-1][0]-1
image = bpy.data.images.new('Reactor • baked panels',width=side,height=side,alpha=False)
image.pixels.foreach_set(atlas.ravel())
image.update()
with tempfile.TemporaryDirectory() as directory:
    image.filepath_raw = str(Path(directory)/'reactor.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
image.filepath_raw = '//reactor.png'

paint = bpy.data.materials.new('Core • self lit atlas')
if not paint.node_tree:
    paint.use_nodes = True
nodes = paint.node_tree.nodes
output = next(n for n in nodes if n.type=='OUTPUT_MATERIAL')
texture = nodes.new('ShaderNodeTexImage')
texture.image = image
paint.use_backface_culling = True
paint.node_tree.links.new(texture.outputs['Color'],output.inputs['Surface'])
glass = bpy.data.materials.new('Core • glass')
if not glass.node_tree:
    glass.use_nodes = True
glass.diffuse_color = (.07,.74,1,.12)
glass.surface_render_method = 'BLENDED'
glass.use_backface_culling = True
p = next(n for n in glass.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
p.inputs['Base Color'].default_value = (.07,.74,1,1)
p.inputs['Roughness'].default_value = .18
p.inputs['Alpha'].default_value = .12

body = housing.mesh('ReactorHousing',paint)
pane = window.mesh('ReactorGlass',glass)
block = heart.mesh('ReactorCrystal',paint)
body.matrix_world = pane.matrix_world = align
for frame,z,angle in motion:
    block.location.z = z
    block.rotation_euler.z = angle-pi/4
    block.keyframe_insert('location',index=2,frame=frame)
    block.keyframe_insert('rotation_euler',index=2,frame=frame)
block.animation_data.action.name = 'ReactorIdle'
scene.frame_set(0)
bpy.context.view_layer.objects.active = block
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space = area.spaces.active
        space.shading.color_type = 'TEXTURE'
        space.overlay.show_overlays = False
        space.region_3d.view_distance = 10
        space.region_3d.view_location = (0,0,3)
        space.region_3d.view_rotation = Vector((0,10,-1)).to_track_quat('-Z','Y')
pane.display_type = 'WIRE'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/models/Reactor_Core_Mobile.blend'),compress=True)

target = ROOT/'public/assets/models/reactor-core.glb'
scene.frame_end = motion[-1][0]
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_animations=True,
    export_frame_range=True,export_frame_step=4,export_normals=False,export_yup=True)
data = target.read_bytes()
doc = json.loads(data[20:20+struct.unpack_from('<I',data,12)[0]])
total = sum(doc['accessors'][p['indices']]['count']//3 for m in doc['meshes'] for p in m['primitives'])
print('Reactor core:',triangles,'->',total,'triangles,',len(data),'bytes')
print([m['name'] for m in doc['meshes']], [a['name'] for a in doc['animations']])
assert len(doc['meshes']) == 3 and len(doc['animations']) == 1 and len(doc['images']) == 1
assert all(len(m['primitives'])==1 for m in doc['meshes'])
