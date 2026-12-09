"""Build the ammo wall and carryable from Reactor_Room_High into the open mobile .blend.

Run once per revision from Blender in background, then run export_reactor_room.py.
"""
import math
import runpy
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
mobile = ROOT / 'art/models/Reactor_Room_Mobile.blend'
assert Path(bpy.data.filepath) == mobile
scene = bpy.context.scene
geo = bpy.data.collections['Room • lightweight modules']
sector = next(o for o in geo.objects if o.name.startswith('Sector 05'))
wall_pose = sector.matrix_world.copy()
plain_sector = sector if sector.name.endswith('bulkhead') else None
template = next(o for o in geo.objects if o.name.startswith('Sector 03'))
replaced_data = set()
replaced_actions = set()
for name in ['Wall_AmmoShop_LP', 'Ammo_Crate_Mk1_LP']:
    old = bpy.data.collections.get(name)
    if old:
        for ob in list(old.objects):
            if ob.data:
                replaced_data.add(ob.data)
            if ob.animation_data and ob.animation_data.action:
                replaced_actions.add(ob.animation_data.action)
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.collections.remove(old)
replaced_materials = {mat for data in replaced_data for mat in data.materials if mat}
bpy.data.batch_remove([data for data in replaced_data | replaced_actions if not data.users])
bpy.data.batch_remove([mat for mat in replaced_materials if not mat.users])
old_atlas = bpy.data.images.get('AmmoProps')
if old_atlas and not old_atlas.users:
    bpy.data.images.remove(old_atlas)
ids_before_import = set(bpy.data.user_map())
with bpy.data.libraries.load(str(mobile.with_name('Reactor_Room_High.blend'))) as (_, dest):
    dest.collections = ['Wall_AmmoShop_HP', 'Ammo_Crate_Mk1_HP']
imported = set(bpy.data.user_map()) - ids_before_import
wall, crate = dest.collections
body = crate.objects['AmmoCrate_Carrier']
rounds = sorted(body.children, key=lambda o: o.name)
high = wall.objects
atlas = np.zeros((512, 512, 4), dtype=np.float32)
atlas[:, :, 3] = 1


def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    c.asset_mark()
    return c


def object_in(group, name, mesh, parent=None):
    ob = bpy.data.objects.new(name, mesh)
    group.objects.link(ob)
    ob.parent = parent
    return ob


def projection(objects, direction, center, span, tile):
    """Ortho-bake high-poly material, local shadow and diffuse light to one atlas tile."""
    verts, faces, colors, emissions = [], [], [], []
    for ob, matrix in objects:
        mesh = ob.data
        first = len(verts)
        verts.extend(matrix @ v.co for v in mesh.vertices)
        tones = []
        for mat in mesh.materials:
            bs = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if mat.use_nodes else None
            tone = bs.inputs['Base Color'].default_value if bs else mat.diffuse_color
            emission = np.zeros(3)
            if bs:
                power = bs.inputs['Emission Strength'].default_value
                emission = np.array(bs.inputs['Emission Color'].default_value[:3])*min(power,2)*.45
            tones.append((np.array(tone[:3]), emission))
        for p in mesh.polygons:
            faces.append([first + i for i in p.vertices])
            color, emission = tones[p.material_index]
            colors.append(color)
            emissions.append(emission)
    tree = BVHTree.FromPolygons(verts, faces)
    n = Vector(direction)
    up = Vector((0, 0, 1) if abs(n.z) < .5 else (0, 1, 0))
    right = up.cross(n)
    center = Vector(center)
    x, y, w, h = tile
    sx, sy = span
    light = Vector((-.45, -.65, 1)).normalized()
    for j in range(-2, h + 2):
        for i in range(-2, w + 2):
            u, v = (min(w-1,max(0,i))+.5)/w, (min(h-1,max(0,j))+.5)/h
            origin = center + right*((u-.5)*sx) + up*((v-.5)*sy) + n*12
            pos, normal, idx, _ = tree.ray_cast(origin, -n, 24)
            if idx is None:
                continue
            shadow = tree.ray_cast(pos + light*.0005, light, .36)[0] is not None
            value = .61 + max(0, normal.dot(light)) * (.25 if shadow else .66)
            atlas[y+j,x+i,:3] = np.minimum(1, colors[idx]*value + emissions[idx])
    # Extend silhouette colours into the gutter for bevels and mipmaps.
    patch = atlas[y-2:y+h+2,x-2:x+w+2,:3]
    valid = np.any(patch != 0,axis=2)
    for _ in range(6):
        old = valid.copy()
        for dx,dy in [(1,0),(-1,0),(0,1),(0,-1)]:
            extra = ~valid & np.roll(old,(dy,dx),axis=(0,1))
            patch[extra] = np.roll(patch,(dy,dx),axis=(0,1))[extra]
            valid |= extra

    def uv(point):
        d = Vector(point)-center
        return ((x+w*(.5+d.dot(right)/sx))/512,(y+h*(.5+d.dot(up)/sy))/512)
    return uv


I = Matrix.Identity(4)
sign = projection([(high['AmmoShop_Housing'],I),(high['AmmoShop_SignAndDisplayShelf'],I)],
                  (0,-1,0),(-1.22,-.77,3.32),(2.91,.78),(3,3,291,78))
button = projection([(high['AmmoShop_PurchaseButton'],I)],(0,-1,0),(0,0,0),(.99,1.045),(300,3,116,124))
blade = projection([(high['AmmoShop_DeliveryHatch'],I)],(0,-1,0),(0,0,-.63),(1.398,1.263),(3,88,146,132))
width,depth,base_h = [max(v.co[k] for v in body.data.vertices)-min(v.co[k] for v in body.data.vertices) for k in range(3)]
dirs = [(0,-1,0),(0,1,0),(1,0,0),(-1,0,0),(0,0,1),(0,0,-1)]
tiles = [(3,229,184,67),(195,229,184,67),(3,301,117,65),(128,301,117,65),
         (153,93,140,93),(302,134,135,88)]
body_uv = [projection([(body,I)], d, (0,.0015,base_h/2),
                      (width if d[0]==0 else depth, depth if d[2] else base_h), tile)
           for d,tile in zip(dirs, tiles)]


class Proxy:
    def __init__(self):
        self.v=[]; self.f=[]; self.uv=[]

    def face(self, points, uv):
        start=len(self.v)
        self.v.extend(points)
        self.f.append(tuple(range(start,start+len(points))))
        self.uv.extend(uv(p) for p in points)

    def bake(self, name):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f); mesh.update()
        # Blender joins UV channels by name. The display shares the hull's channel.
        layer=mesh.uv_layers.new(name=template.data.uv_layers.active.name)
        layer.data.foreach_set('uv',np.array(self.uv,dtype='f').ravel())
        mesh.materials.append(paint)
        return mesh


def swatch(column, rgb):
    x=5+column*12
    color=np.array(rgb)/255
    atlas[489:501,x:x+12,:3]=np.where(color<.04045,color/12.92,((color+.055)/1.055)**2.4)
    return lambda p: ((x+6)/512,495/512)


slate=swatch(0,(65,76,94)); teal=swatch(1,(52,111,123))
cream=swatch(2,(204,173,157)); amber=swatch(3,(225,138,50)); glow=swatch(4,(115,242,251))


def outline(w,h,c):
    a,b=w/2,h/2
    return [(-a+c,-b),(a-c,-b),(a,-b+c),(a,b-c),(a-c,b),(-a+c,b),(-a,b-c),(-a,-b+c)]


def ringbox(proxy, front, back, frontuv, sideuv):
    proxy.face(front,frontuv)
    for i in range(len(front)):
        j=(i+1)%len(front)
        proxy.face([front[j],front[i],back[i],back[j]],sideuv)
    proxy.face(back[::-1],sideuv)


def plate(w,h,c,yfront,yback,z,uv,side):
    p=Proxy()
    ringbox(p,*[[(x,y,z+v) for x,v in outline(w,h,c)] for y in [yfront,yback]],uv,side)
    return p


# A painted cylindrical unwrap for the rounds, sampled directly from the authored profile.
# The same UVs and mesh are reused by all instances, including the static exhibit.
shell=rounds[0]
m=shell.data
heights=sorted({round(v.co.z,6) for v in m.vertices})
profile=[]
for z in heights:
    profile.append(max(math.hypot(v.co.x,v.co.y) for v in m.vertices if abs(v.co.z-z)<.00001))
segments=[]
for a,b in zip(heights,heights[1:]):
    middle=(a+b)/2
    face=next(p for p in m.polygons if abs(p.center.z-middle)<.00002)
    material=m.materials[face.material_index]
    bs=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    segments.append(np.array(bs.inputs['Base Color'].default_value[:3]))
sx,sy,sw,sh=252,306,248,154
for j in range(-2,sh+2):
    z=heights[-1]*min(1,max(0,(j+.5)/sh))
    k=min(len(segments)-1,max(0,int(np.searchsorted(heights,z))-1))
    slope=(profile[k+1]-profile[k])/(heights[k+1]-heights[k])
    for i in range(-2,sw+2):
        a=2*math.pi*(i+.5)/sw
        normal=Vector((math.cos(a),math.sin(a),-slope)).normalized()
        shade=.67+.56*max(0,normal.dot(Vector((-.40,-.60,.69))))
        atlas[sy+j,sx+i,:3]=np.minimum(1,segments[k]*shade)
image=bpy.data.images.new('AmmoProps',width=512,height=512,alpha=False)
rgb=atlas[:,:,:3]
atlas[:,:,:3]=np.where(rgb<.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
image.pixels.foreach_set(atlas.ravel())
image.filepath_raw=str(mobile.parent/'Reactor_Room_Textures/AmmoProps.png')
image.file_format='PNG';image.save();image.pack();image.filepath='//Reactor_Room_Textures/AmmoProps.png'
paint=bpy.data.materials.new('Baked • AmmoProps');paint.use_nodes=True
tex=paint.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
output=next(n for n in paint.node_tree.nodes if n.type=='OUTPUT_MATERIAL')
paint.node_tree.links.new(tex.outputs['Color'],output.inputs['Surface'])
paint.use_backface_culling=False

kit=collection('Ammo_Crate_Mk1_LP')
wall_lp=collection('Wall_AmmoShop_LP')
p=Proxy()
# Take silhouette islands from the HP carrier. The engraved markings, feet details
# and top recesses are already present in the six projections.
def case_box(cx,cy,z,w,d,h,c,bev):
    loops=[[(cx+x,cy+y,z+dz) for x,y in outline(w-2*b,d-2*b,c)] for dz,b in [(0,bev),(bev,0),(h-bev,0),(h,bev)]]
    p.face(loops[0][::-1],body_uv[5])
    for low,highring in zip(loops,loops[1:]):
        for i in range(8):
            j=(i+1)%8
            face=[low[i],low[j],highring[j],highring[i]]
            n=(Vector(face[1])-Vector(face[0])).cross(Vector(face[2])-Vector(face[0]))
            index=max(range(6),key=lambda k:n.dot(Vector(dirs[k])))
            p.face(face,body_uv[index])
    p.face(loops[-1],body_uv[4])
scale=width/.626
case_box(0,0,.030*scale,.62*scale,.39*scale,.168*scale,.041*scale,.012*scale)
for x in [-.246,.246]:
    for y in [-.14,.14]:
        case_box(x*scale,y*scale,0,.133*scale,.101*scale,.081*scale,.021*scale,.008*scale)
carrier=object_in(kit,'AmmoCrate_Carrier_LP',p.bake('Ammunition tray'))
p=Proxy()
levels=[0,3,6,9,12,14,16,len(heights)-1]
n=12
def row(idx):
    return [(profile[idx]*math.cos(2*math.pi*i/n),profile[idx]*math.sin(2*math.pi*i/n),heights[idx]) for i in range(n)]
for a,b in zip(levels,levels[1:]):
    lower,upper=row(a),row(b)
    for i in range(n):
        j=(i+1)%n
        uv=[((sx+sw*u/n)/512,(sy+sh*heights[k]/heights[-1])/512) for u,k in [(i,a),(i+1,a),(i+1,b),(i,b)]]
        p.face([lower[i],lower[j],upper[j],upper[i]],lambda point,it=iter(uv):next(it))
p.face(row(levels[-1]),amber);p.face(row(0)[::-1],slate)
roundmesh=p.bake('Ammo round')
shells=[]
for i,src in enumerate(rounds,1):
    ob=object_in(kit,f'AmmoCrate_Round_{i}_LP',roundmesh,carrier)
    ob.location=src.location
    action=src['carry_action']
    channels=action.layers[0].strips[0].channelbag(action.slots[0]).fcurves
    # All three tracks share one exact 1.25-second export range. Sample the
    # authored curves including their different offsets and cycle modifiers.
    for frame in range(1,32):
        for fc in channels:
            ob.rotation_euler[fc.array_index]=fc.evaluate(frame)
        ob.keyframe_insert(data_path='rotation_euler',frame=frame)
    shells.append(ob)

# Reuse the already baked hull and trim, with the turret lift socket removed.
housing=object_in(wall_lp,'AmmoShopHousing',template.data.copy())
housing.data.materials.append(paint)
bm=bmesh.new();bm.from_mesh(housing.data)
uv=bm.loops.layers.uv.active
pending=set(bm.verts)
removed=replaced=0
while pending:
    start=pending.pop();group=[start]
    for v in group:
        for edge in v.link_edges:
            neighbor=edge.other_vert(v)
            if neighbor in pending:
                pending.remove(neighbor);group.append(neighbor)
    low,hi=(Vector([f(v.co[k] for v in group) for k in range(3)]) for f in [min,max])
    if abs(low.x+2.312)<.02 and abs(hi.x+.128)<.02 and hi.z<1.3:
        bmesh.ops.delete(bm,geom=group,context='VERTS');removed+=1
    elif abs(low.y+.774)<.001 and abs(hi.y+.774)<.001 and hi.x-low.x>2.8 and low.z>2.9:
        for f in {f for v in group for f in v.link_faces}:
            f.material_index=1
            for loop in f.loops:loop[uv].uv=sign(loop.vert.co)
        replaced+=1
assert (removed,replaced)==(1,1),(removed,replaced)
bm.to_mesh(housing.data);bm.free();housing.data.update()

def moving(name,geometry,src):
    ob=object_in(wall_lp,name,geometry.bake(name),housing)
    ob.location=src.location
    anim=ob.animation_data_create()
    anim.action=src.animation_data.action.copy()
    anim.action_slot=anim.action.slots[0]
    return ob

moving('AmmoShop_Button_LP',plate(.99,1.045,.235,-.166,.045,0,button,amber),high['AmmoShop_PurchaseButton'])
moving('AmmoShop_Hatch_LP',plate(1.398,1.263,.125,-.041,.061,-.63,blade,slate),high['AmmoShop_DeliveryHatch'])
price_src=bpy.data.objects['Shop_PriceFace_LP']
face=object_in(wall_lp,'AmmoShop_PriceFace_LP',price_src.data,housing)
face.matrix_basis=price_src.matrix_basis
face['preview_affordable']=True
for suffix in ['PricePreview','FundsIndicator']:
    source=bpy.data.objects['Shop_'+suffix+'_LP']
    preview=object_in(wall_lp,'AmmoShop_'+suffix+'_LP',source.data.copy(),face)
    preview.matrix_basis=source.matrix_basis
    if suffix=='PricePreview':
        preview.data.body=str(high['AmmoShop_PriceFace']['preview_price'])
    else:
        lens=preview.data.materials[1].copy()
        preview.data.materials[1]=lens
        for owner in [lens,lens.node_tree]:
            for curve in owner.animation_data.drivers:
                curve.driver.variables[0].targets[0].id=face
out=object_in(wall_lp,'AmmoShop_CrateOutlet_LP',None,housing)
out.location=high['AmmoShop_CrateOutlet'].location
out['releaseSeconds']=(high['AmmoShop_CrateOutlet']['release_frame']-60)/24
display=high['AmmoShop_ShowcaseSample']
parts=[housing]
def static_piece(mesh,transform):
    ob=object_in(wall_lp,'AmmoShop exhibit part',mesh)
    ob.matrix_world=transform
    parts.append(ob)
for ob in [carrier,*shells]:
    static_piece(ob.data,display.matrix_basis@(ob.matrix_basis if ob!=carrier else I))
p=Proxy()
top=[(x-1.22,y+.25,1.247) for x,y in outline(2.35,1.48,.11)]
bottom=[(x,y,z-.255) for x,y,z in top]
ringbox(p,top,bottom,teal,slate)
static_piece(p.bake('Exhibit shelf'),I)
bpy.ops.object.select_all(action='DESELECT')
for ob in parts:ob.select_set(True)
bpy.context.view_layer.objects.active=housing
bpy.ops.object.join()
housing.matrix_world=wall_pose
housing.name='Sector 05 • ammo shop'
geo.objects.link(housing)
install_header = runpy.run_path(str(Path(__file__).with_name('shop_header.py')))['install_header']
install_header(wall,wall_lp,housing,'AmmoShop')
if plain_sector:
    bpy.data.objects.remove(plain_sector,do_unlink=True)
carrier.matrix_world=wall_pose@Matrix.Translation((3.05,-1.38,.003))
kit.instance_offset=carrier.location
camera_name='Interior • ammo shop (mobile)'
cam=bpy.data.objects.get(camera_name)
if cam is None:
    cam=object_in(bpy.data.collections['Interior views'],camera_name,bpy.data.cameras.new(camera_name))
cam.location=wall_pose@Vector((.48,-5.6,2.68))
cam.rotation_euler=(wall_pose@Vector((0,0,2.55))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=20
scene.camera=cam
scene.frame_set(60)
# The low-poly objects own their geometry, materials and animation. Drop only the
# temporary high-poly imports, preserving other Blender data in the mobile file.
bpy.data.batch_remove(imported)
bpy.ops.wm.save_as_mainfile(filepath=str(mobile),compress=True)
