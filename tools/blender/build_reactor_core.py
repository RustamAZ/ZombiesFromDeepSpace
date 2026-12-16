"""Rebuild the editable reactor in Reactor_Room_High.blend (Blender 5.3).

Run with blender -b art/models/Reactor_Room_High.blend -P tools/blender/build_reactor_core.py
Use -- --preview for a test render without writing the blend, or -- --save to update it.
"""
import math
import sys
from pathlib import Path
from math import cos, sin, pi, tau
import bpy
import bmesh
from mathutils import Vector

scene = bpy.context.scene
room = bpy.data.collections['02_HighPoly_Room']
root = Path(bpy.data.filepath).resolve().parents[2]
assert Path(bpy.data.filepath).name == 'Reactor_Room_High.blend'
assert scene.name == 'Scene' and bpy.context.view_layer.name == 'Room HP'
# The editable shop source at (0,0,0) belongs only on the separate modules layer.
sources = scene.view_layers['Room HP'].layer_collection.children['01_HighPoly_Assets']
sources.children['Wall_TurretShop_HP'].exclude = True
name = 'Reactor_Core_HP'
first, period = 356, 192
mid = (1.38 + 5.5 * .61) / 2

def clear_collection(c):
    for sub in list(c.children):
        clear_collection(sub)
    for ob in list(c.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.collections.remove(c)

if room.children.get(name):
    for marker in list(scene.timeline_markers):
        if marker.name.startswith('Core HP •'):
            scene.timeline_markers.remove(marker)
    clear_collection(room.children[name])
    for library in (bpy.data.meshes, bpy.data.cameras, bpy.data.lights, bpy.data.materials, bpy.data.actions):
        for block in list(library):
            if block.name.startswith('Core HP •') and not block.users:
                library.remove(block)

def collection(label, parent=room):
    c = bpy.data.collections.new(label)
    parent.children.link(c)
    return c

assembly = collection(name)
deck = collection('01 • Deck coupling', assembly)
cage = collection('02 • Containment', assembly)
rotor = collection('03 • Floating cube', assembly)
vault = collection('04 • Vault coupling', assembly)
optics = collection('05 • Core lights and views', assembly)

def rgb(hexcode):
    def linear(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(linear(int(hexcode[i:i+2],16) / 255) for i in (0,2,4)) + (1,)

def paint(label, color, metal=0, rough=.35, glow=0, alpha=1):
    m = bpy.data.materials.new('Core HP • ' + label)
    if not m.node_tree:
        m.use_nodes = True
    m.diffuse_color = (*rgb(color)[:3], alpha)
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for k,v in [('Base Color',rgb(color)), ('Metallic',metal), ('Roughness',rough),
                ('Emission Color',rgb(color)), ('Emission Strength',glow), ('Alpha',alpha)]:
        p.inputs[k].default_value = v
    if alpha != 1:
        m.surface_render_method = 'BLENDED'
        m.use_transparency_overlap = False
        m.use_backface_culling = True
    return m

dark = paint('Carbon seals','172734',.24,.38)
blue = paint('Midnight enamel','344559',.23,.32)
steel = paint('Brushed alloy','8498AB',.56,.31)
silver = paint('Rim lights','CDDBDD',.5,.23)
white = paint('Ceramic shells','FFE4CE',.12,.29)
teal = paint('Lagoon','23838D',.26,.28)
orange = paint('Apricot','FF811D',.2,.3)
gold = paint('Signal amber','FF9415',.08,.24,2.5)
warm = paint('Lamp centres','FFDF64',0,.22,4)
cyan = paint('Ion rails','11D9FF',.05,.23,2.5)
ice = paint('Hot emitter','72F9FF',.05,.18,4.2)
glass = paint('Containment glass','50D9FF',.12,.12,.32,.115)
crystal = paint('Crystal facets','008FAE',.38,.22,.33)
inlay = paint('Polar insets','004D74',.37,.2,.26)
aqua = paint('Cyan conductor','00CFE9',.23,.26,.6)

def link(c, label, data=None, parent=None, pos=(0,0,0)):
    o = bpy.data.objects.new('Core HP • ' + label, data)
    c.objects.link(o)
    o.parent = parent
    o.location = pos
    if data is None:
        o.empty_display_size = .22
    return o

base = link(assembly, 'Assembly')
base['game_base_width_m'] = 3.6
base['floor_socket_z_m'] = -.22
base['ceiling_datum_m'] = 5.5
base['preview_frames'] = [first, first+period-1]
groups = {c:link(c,c.name, parent=base) for c in (deck,cage,vault,rotor,optics)}
cache = {}

def mesh(c, label, mat, verts, faces, bevel=0, pos=(0,0,0), rot=(0,0,0), parent=None):
    # Repeated fasteners and ribs share editable geometry.
    key = mat.name,tuple(verts),tuple(faces)
    if key not in cache:
        data = bpy.data.meshes.new('Core HP • ' + label)
        data.from_pydata(verts,[],faces)
        data.materials.append(mat)
        data.update()
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
        cache[key] = data
    o = link(c, label, cache[key], parent or groups[c], pos)
    o.rotation_euler = rot
    if bevel:
        b = o.modifiers.new('Machined edges','BEVEL')
        b.width = bevel
        b.segments = 3
        b.harden_normals = True
        o.modifiers.new('Panel normals','WEIGHTED_NORMAL').keep_sharp = True
    return o

def band(c,label,mat,z,h,r,rt=None,n=48,bevel=.012,inner=None,parent=None):
    # Octagons align to the existing deck socket. Radius is measured at corners.
    if rt is None:
        rt = r
    rows = [(r,-h/2),(rt,h/2)]
    if inner:
        rows += [(inner,h/2),(inner,-h/2)]
    angles = [(i+.5)*tau/n for i in range(n)]
    v = [(rad*cos(a),rad*sin(a),height) for rad,height in rows for a in angles]
    f = []
    for j in range(len(rows) if inner else 1):
        a,b = j*n,(j+1)%len(rows)*n
        f += [(a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n)]
    if not inner:
        f += [tuple(reversed(range(n))),tuple(range(n,n*2))]
    return mesh(c,label,mat,v,f,bevel,(0,0,z),parent=parent)

def panel(c,label,mat,a,r,z,w,d,h,cut=.04,bev=.008,x=0,pitch=0,parent=None):
    # Chamfered front on the local -Y face. Positive pitch flares outward at the top.
    t,l = w/2,h/2
    k = min(cut,t*.8,l*.8)
    shape = [(-t+k,-l),(t-k,-l),(t,-l+k),(t,l-k),(t-k,l),(-t+k,l),(-t,l-k),(-t,-l+k)]
    if not cut:
        shape = [(-t,-l),(t,-l),(t,l),(-t,l)]
    count = len(shape)
    v = [(xx,yy,zz) for yy in (-d/2,d/2) for xx,zz in shape]
    f = [tuple(range(count)),tuple(range(count,count*2))]
    f += [(i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count)]
    pos = (r*sin(a)+x*cos(a),-r*cos(a)+x*sin(a),z)
    return mesh(c,label,mat,v,f,bev,pos,(pitch,0,a),parent)

def arcs(c,label,mat,z,r,width,count,fraction,offset=0,parent=None):
    v,f = [],[]
    for i in range(count):
        for j in range(13):
            a = offset + (i+(j/12-.5)*fraction)*tau/count
            k = len(v)
            v.extend((rr*cos(a),rr*sin(a),zz) for rr,zz in
                     [(r-width,z-.008),(r,z-.008),(r,z+.008),(r-width,z+.008)])
            if j:
                f.extend((k-4+l,k-4+(l+1)%4,k+(l+1)%4,k+l) for l in range(4))
            if j in (0,12):
                f.append(tuple(range(k,k+4)))
    mesh(c,label,mat,v,f,.003,parent=parent)

# A nearly flush bridge over the existing blind receiver. No raised wall in the walkable ring.
band(deck,'Receiver plug',dark,-.118,.204,3.015,n=8)
band(deck,'Walkway',blue,-.014,.06,3.015,n=8,inner=1.69)
band(deck,'Dock seal',steel,.017,.024,3.01,n=8,inner=2.91,bevel=.006)
arcs(deck,'Deck guide',cyan,.019,2.61,.043,8,.73)
arcs(deck,'Index marks',orange,.019,2.61,.085,8,.16,pi/8)
arcs(deck,'Service seam',dark,.019,2.13,.14,8,.94)
arcs(deck,'Intake ribs',steel,.025,2.11,.10,80,.34)
band(deck,'Skirt',dark,.143,.286,1.8,n=8,bevel=.034)
band(deck,'Lower shell',teal,.29,.26,1.795,1.735,n=8,bevel=.032)
band(deck,'Safety band',orange,.422,.075,1.745,1.715,n=8)
band(deck,'Conical housing',blue,.69,.52,1.695,1.33,n=8)
band(deck,'Collector rim',dark,.943,.088,1.442,n=24)
band(deck,'Porcelain collar',white,1.037,.136,1.428,1.366,n=24,bevel=.023)
band(deck,'Collector',teal,1.179,.164,1.353,1.135,n=32)
band(deck,'Seal',dark,1.28,.074,1.14)
band(deck,'Lower light guide',cyan,1.34,.067,1.098)
band(deck,'Chamber sill',steel,1.389,.042,1.116)
for i in range(8):
    a = i*pi/4
    panel(deck,'Plinth inset',dark,a,1.647,.225,.77,.053,.133)
    for x in (-.24,-.12,0,.12,.24):
        panel(deck,'Intake fin',steel,a,1.677,.225,.05,.024,.088,.012,.004,x)
    panel(deck,'Lower fairing',white,a,1.415,.68,1.03,.15,.55,.102,.018,pitch=-.57)
    panel(deck,'Lamp bezel',blue,a,1.57,.672,.845,.21,.33,.083,.018)
    panel(deck,'Amber lens',gold,a,1.685,.672,.579,.05,.159,.05)
    panel(deck,'Warm strip',warm,a,1.712,.676,.494,.015,.087,.032,.004)
    for side in (-1,1):
        panel(deck,'Recessed stud',steel,a,1.679,.672,.062,.025,.062,.019,.004,side*.357)
    panel(deck,'Corner armour',teal,a+pi/8,1.49,.674,.232,.145,.558,.052,.014,pitch=-.598)
    panel(deck,'Cap stripe',orange,a+pi/8,1.566,.67,.098,.022,.28,.022,.005,pitch=-.598)

# Four slim posts keep a clear view of the cube from the entrance and the shops.
window = band(cage,'Containment window',glass,2.351,1.895,1.012,n=96,bevel=0)
# Solid mode ignores surface alpha. Leave the crystal visible while modelling.
window.display_type = 'WIRE'
nodes = glass.node_tree.nodes
edge = nodes.new('ShaderNodeLayerWeight')
edge.location = (-640,80)
opacity = nodes.new('ShaderNodeMapRange')
opacity.location = (-430,80)
opacity.inputs['To Min'].default_value = .07
opacity.inputs['To Max'].default_value = .52
p = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
glass.node_tree.links.new(edge.outputs['Facing'],opacity.inputs['Value'])
glass.node_tree.links.new(opacity.outputs['Result'],p.inputs['Alpha'])
for i in range(4):
    a = i*pi/2
    panel(cage,'Vertical frame',blue,a,1.026,2.35,.143,.135,1.94,.035,.01)
    panel(cage,'Vertical tracer',cyan,a,1.099,2.35,.039,.018,1.42,.012,.003)
    for z in (1.535,3.165):
        panel(cage,'Lock shoe',teal,a,1.039,z,.229,.189,.29,.038,.016)
        panel(cage,'Latch',white,a,1.141,z,.139,.043,.157,.028,.007)
        panel(cage,'Latch stud',steel,a,1.166,z,.068,.018,.068,.021,.004)
    for z in (1.73,2.97):
        for j in range(3):
            panel(cage,'Glass graduation',aqua,a+.21+j*.055,1.014,z,.028,.009,.085 if j==0 else .045,.006,.002)

for z,sign in ((1.404,1),(3.294,-1)):
    band(cage,'Emitter disc',dark,z,.052,.96)
    band(cage,'Field coil',aqua,z+.034*sign,.046,.74,inner=.38)
    band(cage,'Projector',ice,z+.059*sign,.041,.33,bevel=.008)
    arcs(cage,'Coil ticks',ice,z+.061*sign,.69,.19,24,.76)
    for j in range(2):
        arcs(cage,'Flux trace',cyan,z+sign*(.078+.029*j),.49-j*.094,.023,3,.74,.38*j)

# The stationary mounting, glass and the independently animated, removable cube.
pivot = link(rotor,'Suspension',parent=groups[rotor],pos=(0,0,mid))
cube = link(rotor,'Crystal',parent=pivot)
cube.rotation_euler = (math.radians(8),math.radians(-13),math.radians(10))
panel(rotor,'Faceted heart',crystal,0,0,0,1.112,1.112,1.112,0,.082,parent=cube)
for j in range(6):
    face = link(rotor,'Face '+str(j+1),parent=cube)
    if j<4:
        face.rotation_euler.z = j*pi/2
    else:
        face.rotation_euler.x = pi/2 if j==4 else -pi/2
    panel(rotor,'Edge light',ice,0,.546,0,.976,.028,.976,.126,.008,parent=face)
    panel(rotor,'Facet',crystal,0,.562,0,.902,.026,.902,.114,.007,parent=face)
    panel(rotor,'Inner gradient',inlay,0,.576,0,.699,.017,.699,.141,.005,parent=face)
    # Concentric diamonds and four index lights on each of the six facets.
    for size,mat,depth in ((.432,cyan,.588),(.364,crystal,.599),(.229,ice,.61)):
        p = panel(rotor,'Energy cell',mat,0,depth,0,size,.016,size,.03,.004,parent=face)
        p.rotation_euler.y = pi/4
    for k in range(4):
        index = link(rotor,'Face markings',parent=face)
        index.rotation_euler.y = k*pi/2
        panel(rotor,'Flux mark',cyan,0,.581,.401,.162,.013,.027,.008,.003,parent=index)
        panel(rotor,'Facet rivet',silver,0,.58,.326,.062,.015,.062,.017,.003,.326,parent=index)
for x in (-.511,.511):
    for y in (-.511,.511):
        for z in (-.511,.511):
            cap = panel(rotor,'Corner lock',teal,0,0,0,.126,.126,.126,0,.021,parent=cube)
            cap.location = (x,y,z)

# Smooth cyclic motion independent of the existing door and delivery clips.
for i in range(9):
    frame = first+i*period//8
    pivot.rotation_euler.z = .14+tau*i/8
    pivot.location.z = mid+.034*sin(pi*i/2)
    pivot.keyframe_insert('rotation_euler',index=2,frame=frame)
    pivot.keyframe_insert('location',index=2,frame=frame)
action = pivot.animation_data.action
action.name = 'Core HP • levitation'
for layer in action.layers:
    for strip in layer.strips:
        for bag in strip.channelbags:
            for fc in bag.fcurves:
                if fc.data_path == 'rotation_euler':
                    for key in fc.keyframe_points:
                        key.interpolation = 'LINEAR'
                fc.modifiers.new('CYCLES')

# Flared upper coupling, recessed radial heat sinks and an octagonal vault plug.
band(vault,'Upper sill',steel,3.294,.047,1.116)
band(vault,'Upper light guide',cyan,3.365,.098,1.103,1.127)
band(vault,'Upper seal',dark,3.438,.06,1.155)
band(vault,'Upper mantle',teal,3.598,.27,1.145,1.397,n=32)
band(vault,'Upper collar',white,3.799,.157,1.412,1.449,n=24,bevel=.024)
band(vault,'Expansion joint',dark,3.91,.119,1.444,n=24)
band(vault,'Ribbed funnel',blue,4.449,1.017,1.401,2.357,n=32)
band(vault,'Funnel orange band',orange,4.094,.093,1.53,1.621,n=32)
band(vault,'Funnel ring',dark,4.748,.21,2.209,2.287)
band(vault,'Circular lamp',cyan,4.74,.116,2.265,2.314)
band(vault,'Rim',steel,4.927,.138,2.425,2.48)
band(vault,'Ceiling drum',dark,5.24,.553,2.451,2.615,n=24)
band(vault,'Ceiling cowl',teal,5.566,.269,2.63,2.771,n=24)
band(vault,'Ceiling flange',white,5.745,.165,2.799,2.915,n=24,bevel=.021)
band(vault,'Vault plug',dark,5.954,.306,3.04,n=8)
for i in range(8):
    a = i*pi/4
    panel(vault,'Coupler pod',blue,a,1.27,3.615,.483,.255,.327,.055,.013)
    panel(vault,'Pod inset',dark,a,1.41,3.615,.374,.043,.229,.036)
    for j in (-1,0,1):
        panel(vault,'Pod light',cyan,a,1.435,3.615+j*.058,.267,.015,.026,.009,.003)
    panel(vault,'Angled shield',teal,a,1.812,4.365,.891,.155,.827,.103,.015,pitch=.748)
    panel(vault,'Shield skin',white,a,1.891,4.302,.749,.101,.666,.085,.014,pitch=.748)
    panel(vault,'Shield well',blue,a,1.934,4.259,.505,.034,.318,.041,.006,pitch=.748)
    for j in (-1,0,1):
        panel(vault,'Air vane',steel,a,1.955+j*.054,4.249+j*.058,.39,.033,.036,.01,.004,pitch=.748)
    panel(vault,'Crown',blue,a,2.516,5.211,1.13,.205,.48,.08,.019)
    panel(vault,'Crown inset',dark,a,2.62,5.212,.852,.046,.255,.062)
    panel(vault,'Status lamp',gold,a,2.65,5.212,.635,.019,.106,.039,.005)
    for side in (-1,1):
        panel(vault,'Crown bolt',silver,a,2.617,5.207,.079,.023,.079,.022,.005,.483*side)
    panel(vault,'Ceiling link',orange,a+pi/8,2.55,5.248,.352,.199,.567,.055,.015,pitch=.243)

# Replace the blue lighting placeholder with emitters outside the opaque crystal.
placeholder = bpy.data.objects.get('Room • central blue core stand-in')
if placeholder:
    bpy.data.objects.remove(placeholder,do_unlink=True)
for i in range(4):
    a = (i+.5)*pi/2
    light = bpy.data.lights.new('Core HP • ion bounce','POINT')
    light.color = rgb('47DFFF')[:3]
    # These broad fill lights only simulate reflected cyan light.
    light.use_shadow = False
    light.energy = 34
    light.shadow_soft_size = .53
    link(optics,'Ion bounce',light,groups[optics],(1.32*cos(a),1.32*sin(a),2.2))

def camera(label,pos,aim,lens):
    data = bpy.data.cameras.new('Core HP • '+label)
    data.lens = lens
    cam = link(optics,label,data,groups[optics],pos)
    cam.rotation_euler = (Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return cam

main = camera('Chamber',(6.26,-6.77,2.45),(0,0,3.04),21.6)
close = camera('Crystal detail',(3.08,-3.42,2.16),(0,0,2.354),38)
marker = scene.timeline_markers.new('Core HP • levitation',frame=first)
marker.camera = main
scene.frame_end = first+period-1
scene.frame_preview_start = first
scene.frame_preview_end = scene.frame_end
scene.use_preview_range = True
scene.frame_set(first)
scene.camera = main
# Leave space in the existing 512 MB Eevee atlas for the close-up camera.
scene.eevee.shadow_resolution_scale = min(scene.eevee.shadow_resolution_scale, .65)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.overlay.show_overlays = False
        space.shading.type = 'SOLID'
        space.shading.color_type = 'MATERIAL'
        space.region_3d.view_location = (0,0,2.85)
        space.region_3d.view_distance = 8.56
        space.region_3d.view_rotation = main.rotation_euler.to_quaternion()
        space.region_3d.view_perspective = 'CAMERA'
        space.region_3d.view_camera_zoom = 9
        space.region_3d.view_camera_offset = (0,0)

bpy.context.view_layer.update()
# Rotation about world Z preserves radius. Check the full vertical travel at the two extrema.
dg = bpy.context.evaluated_depsgraph_get()
verts = []
for ob in rotor.all_objects:
    if ob.type == 'MESH':
        evaluated = ob.evaluated_get(dg)
        verts.extend(evaluated.matrix_world @ v.co for v in evaluated.data.vertices)
radial = cos(pi/96)*1.012 - max(v.xy.length for v in verts)
vertical = min(min(v.z for v in verts)-1.519,3.179-max(v.z for v in verts))-.034
print('Clearance (m): radial',round(radial,4),'vertical',round(vertical,4))
assert radial > .02 and vertical > .002, 'Crystal intersects the containment system'
assert len([i for i in dg.object_instances if i.object.name=='Shop_Housing']) == 1
print('CORE',len(assembly.all_objects),'parts;',len(cache),'meshes')
if '--save' in sys.argv:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath,compress=True)
if '--preview' in sys.argv:
    scene.eevee.taa_render_samples = 32 if '--final' in sys.argv else 6
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = 1600 if '--final' in sys.argv else 900
    scene.render.resolution_y = 1000 if '--final' in sys.argv else 560
    scene.render.image_settings.file_format = 'PNG'
    for cam, suffix in [(main,'room'),(close,'detail')]:
        marker.camera = cam
        scene.camera = cam
        scene.render.filepath = str(root / ('docs/previews/reactor-core-' + suffix + '.png'))
        bpy.ops.render.render(write_still=True)
