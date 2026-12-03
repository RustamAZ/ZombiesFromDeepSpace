"""Build the review-stage Automatic Turret Mk.1 in the connected Blender scene.

Front is -Y; Z is up; dimensions are metres. This script deliberately does not
save or export: the asset requires visual approval before those steps.
"""
import bpy
import bmesh
import math
from mathutils import Vector

# Remove an earlier live-scene listener before rebuilding the rig. Otherwise
# it can react to temporary Action assignments while the scene is half built.
old_sync=bpy.app.driver_namespace.pop('turret_action_dropdown_sync',None)
if old_sync and old_sync in bpy.app.handlers.depsgraph_update_post:
    bpy.app.handlers.depsgraph_update_post.remove(old_sync)
old_timer=bpy.app.driver_namespace.pop('turret_action_dropdown_timer',None)
if old_timer and bpy.app.timers.is_registered(old_timer):
    bpy.app.timers.unregister(old_timer)


def lin(value):
    value = int(value, 16) / 255
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def material(name, hex_color, roughness, metallic=0.0, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgba = tuple(lin(hex_color[i:i+2]) for i in (1, 3, 5)) + (1,)
    mat.diffuse_color = rgba
    shader = next(node for node in mat.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if emission:
        shader.inputs['Emission Color'].default_value = rgba
        shader.inputs['Emission Strength'].default_value = emission
    return mat


def octagon(width, depth, cut):
    x, y = width / 2, depth / 2
    return [(-x+cut,-y),(x-cut,-y),(x,-y+cut),(x,y-cut),
            (x-cut,y),(-x+cut,y),(-x,y-cut),(-x,-y+cut)]


def polygon_prism(name, contour, bottom, top, mat):
    n = len(contour)
    vertices = [(x,y,bottom) for x,y in contour] + [(x,y,top) for x,y in contour]
    faces = [tuple(reversed(range(n))), tuple(range(n,n*2))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return object_mesh(name, vertices, faces, mat)


def loft_octagon(name, rings, center, mat):
    """One continuous tapered foot, rather than stacked boxes."""
    verts=[]
    for width,depth,corner,z in rings:
        verts.extend((x+center[0],y+center[1],z) for x,y in octagon(width,depth,corner))
    faces=[tuple(reversed(range(8)))]
    for ring in range(len(rings)-1):
        for i in range(8):
            j=(i+1)%8
            faces.append((ring*8+i,ring*8+j,(ring+1)*8+j,(ring+1)*8+i))
    faces.append(tuple(range((len(rings)-1)*8,len(rings)*8)))
    return object_mesh(name,verts,faces,mat)


def gear_prism(name, teeth, root_radius, tip_radius, bottom, top, mat):
    points=[]
    for tooth in range(teeth):
        start=2*math.pi*tooth/teeth
        for step,radius in ((0,root_radius),(.20,tip_radius),(.80,tip_radius)):
            angle=start+step*2*math.pi/teeth
            points.append((math.cos(angle)*radius,math.sin(angle)*radius))
    return polygon_prism(name,points,bottom,top,mat)


def object_mesh(name, vertices, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True)<0:
        bmesh.ops.reverse_faces(bm,faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return obj


def prism_side(name, contour_yz, x_inner, x_outer, mat):
    n = len(contour_yz)
    verts = [(x_inner,y,z) for y,z in contour_yz] + [(x_outer,y,z) for y,z in contour_yz]
    faces = [tuple(reversed(range(n))), tuple(range(n,n*2))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return object_mesh(name, verts, faces, mat)


def prism_front(name, contour_xz, y_front, y_back, mat):
    n=len(contour_xz)
    verts=[(x,y_front,z) for x,z in contour_xz]
    verts += [(x,y_back,z) for x,z in contour_xz]
    faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return object_mesh(name,verts,faces,mat)


def block(name, center, size, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        apply_bevel(obj, bevel)
    return obj


def apply_bevel(obj, width, angle_degrees=32):
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('Small machined edge', 'BEVEL')
    modifier.width = width
    modifier.segments = 1
    modifier.limit_method = 'ANGLE'
    modifier.angle_limit = math.radians(angle_degrees)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    for polygon in obj.data.polygons:
        polygon.use_smooth = False


def boolean(target, cutter, operation='DIFFERENCE'):
    bpy.context.view_layer.objects.active = target
    modifier = target.modifiers.new('Machined seat', 'BOOLEAN')
    modifier.operation = operation
    modifier.solver = 'EXACT'
    modifier.object = cutter
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def join(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    return obj


def mesh_origin(obj, origin, parent):
    origin = Vector(origin)
    for vertex in obj.data.vertices:
        vertex.co -= origin
    obj.data.update()
    obj.parent = parent
    obj.location = origin
    obj['rest_local_position'] = list(origin)
    return obj


def geometry_center(obj):
    minimum = [min(v.co[i] for v in obj.data.vertices) for i in range(3)]
    maximum = [max(v.co[i] for v in obj.data.vertices) for i in range(3)]
    return tuple((a+b)*0.5 for a,b in zip(minimum,maximum))


def damage_part(obj, parent):
    mesh_origin(obj, geometry_center(obj), parent)
    obj['detachable'] = True
    obj['rest_local_rotation'] = [0,0,0]
    return obj


def attach_block(obj, parent, head_position):
    """Place a cube-derived detail in head-local coordinates under its owner."""
    obj.parent=parent
    obj.location=Vector(head_position)-parent.location
    return obj


def octagonal_ring(name, outer_width, outer_height, inner_width, inner_height,
                   y_front, y_back, mat):
    outer = octagon(outer_width, outer_height, 0.048)
    inner = octagon(inner_width, inner_height, 0.027)
    def layer(contour, y):
        return [(x,y,z) for x,z in contour]
    verts = layer(outer,y_front)+layer(inner,y_front)+layer(outer,y_back)+layer(inner,y_back)
    faces = []
    for i in range(8):
        j=(i+1)%8
        faces.extend([(i,j,8+j,8+i),
                      (16+i,24+i,24+j,16+j),
                      (i,16+i,16+j,j),
                      (8+j,24+j,24+i,8+i)])
    return object_mesh(name, verts, faces, mat)


def lathe(name, rings, mat_indices, materials):
    """Eight sided stepped profile, with material assignment by step."""
    verts=[]
    for radius,z in rings:
        for i in range(8):
            angle=2*math.pi*i/8+math.pi/8
            verts.append((math.cos(angle)*radius,math.sin(angle)*radius,z))
    faces=[tuple(reversed(range(8)))]
    ids=[mat_indices[0]]
    for step in range(len(rings)-1):
        for i in range(8):
            j=(i+1)%8
            faces.append((step*8+i,step*8+j,(step+1)*8+j,(step+1)*8+i))
            ids.append(mat_indices[step])
    faces.append(tuple(range((len(rings)-1)*8,len(rings)*8)))
    ids.append(mat_indices[-1])
    obj=object_mesh(name,verts,faces,materials[0])
    for mat in materials[1:]:
        obj.data.materials.append(mat)
    for face, index in zip(obj.data.polygons,ids):
        face.material_index=index
    return obj


def empty(name, parent=None, location=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type='PLAIN_AXES'
    obj.empty_display_size=.13
    obj.parent=parent
    obj.location=location
    return obj


# The current scene contains only this review model (or Blender's startup cube).
# Rebuilding discards that preview before constructing the revised geometry.
if bpy.context.mode!='OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
# Hidden inspection parts cannot be selected by the delete operator. Remove
# all preview objects directly so a rebuild cannot leave duplicate batteries.
for old_obj in list(bpy.data.objects):
    bpy.data.objects.remove(old_obj,do_unlink=True)
for old_mesh in list(bpy.data.meshes):
    if old_mesh.users==0:bpy.data.meshes.remove(old_mesh)
for old_material in list(bpy.data.materials):
    if old_material.users==0:bpy.data.materials.remove(old_material)
for old_action in list(bpy.data.actions):
    if old_action.users==0 or (old_action.name.startswith('Turret_') and old_action.users<=1):
        bpy.data.actions.remove(old_action)
old_preview_group=bpy.context.scene.compositing_node_group
if old_preview_group and old_preview_group.name.startswith('Turret_Preview_Bloom'):
    bpy.context.scene.compositing_node_group=None
    if old_preview_group.users==0:bpy.data.node_groups.remove(old_preview_group)

teal=material('Teal #11CDBF','#11CDBF',.55,.06)
cream=material('Cream #FEEDD5','#FEEDD5',.63)
slate=material('Technical #61667B','#61667B',.6,.10)
dark=material('Dark #24313D','#24313D',.75,.04)
glow=material('Emissive Orange #F99C0C','#F99C0C',.38,.02,7.0)

root=empty('Turret_Root')
root['description']='Whole turret transform; floor centre'
root['glow_material']='Emissive Orange #F99C0C'
root['recommended_babylon_glow_intensity']=.35
root['runtime_yaw_node']='Turret_Yaw'
root['animation_node']='Turret_Animation'
yaw_pivot=empty('Turret_Yaw',root,(0,0,.25))
yaw_pivot['description']='Runtime-only yaw; never keyed by Blender animations'
animation_pivot=empty('Turret_Animation',yaw_pivot)
animation_pivot['description']='Parent of animated mount and head parts'
mount_pivot=empty('Turret_Mount_Pivot',animation_pivot)
head_pivot=empty('Turret_Head_Pivot',mount_pivot,(0,0,.83))
barrel_pivot=empty('Barrel_Pivot',head_pivot,(0,-.27,0))
muzzle=empty('Muzzle_Origin',barrel_pivot,(0,-.48,0))

# Base: a continuous chamfered platform with four unioned corner feet,
# carved edge reliefs and a real inset for the rotating pedestal.
base=polygon_prism('Turret_Base',octagon(1.10,1.10,.105),.075,.270,teal)
for sx in (-1,1):
    for sy in (-1,1):
        foot=loft_octagon('Foot union cutter',[
            (.34,.34,.047,.075),(.37,.37,.052,.112),
            (.37,.37,.052,.228),(.305,.305,.045,.287)
        ],(sx*.455,sy*.455),teal)
        boolean(base,foot,'UNION')
upper_deck=polygon_prism('Upper deck union cutter',octagon(.95,.95,.09),.255,.290,teal)
boolean(base,upper_deck,'UNION')
for sy in (-1,1):
    cutter=block('Side relief cutter',(0,sy*.575,.215),(.27,.22,.14),dark)
    boolean(base,cutter)
for sx in (-1,1):
    cutter=block('Side relief cutter',(sx*.575,0,.215),(.22,.27,.14),dark)
    boolean(base,cutter)
bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=.215,depth=.20,location=(0,0,.295))
socket=bpy.context.object
boolean(base,socket)
# The loft and octagonal outlines already provide the broad hard-surface chamfers.

base_parts=[base]
for sx in (-1,1):
    for sy in (-1,1):
        pad=polygon_prism('Dark foot pad',
            [(sx*x,sy*y) for x,y in octagon(.34,.34,.048)],0,.075,dark)
        pad.location=(sx*.455,sy*.455,0)
        bpy.context.view_layer.objects.active=pad
        bpy.ops.object.transform_apply(location=True,rotation=False,scale=False)
        base_parts.append(pad)
base=join('Turret_Base',base_parts)
base.parent=root

# Mount is one connected stepped mesh. The orange band sits inside a narrow
# turned channel rather than on the outside of a smooth cylinder.
mount=lathe('Turret_Mount',[
    (.140,.205),(.140,.27),(.140,.281),(.140,.315),
    (.158,.362),(.158,.373),(.165,.377),(.165,.390),
    (.158,.394),(.158,.405),(.180,.412),(.180,.435),
    (.105,.445),(.105,.855),(.160,.865),(.160,.920)
], [0,0,0,0,0,0,1,1,0,0,0,0,0,0,0], [slate,glow])
gear=gear_prism('Gear union cutter',8,.190,.265,.296,.361,slate)
boolean(mount,gear,'UNION')
for vertex in mount.data.vertices: vertex.co.z-=.25
mount.parent=mount_pivot
mount['rest_local_position']=[0,0,0]

# Core: a dark structural shell. Side and top panel outlines cut real shallow
# pockets; the front bore remains when the protective face is removed.
# Keep the muzzle-side reach, but stop the rear structural basket close to
# the teal shell. The full-size battery seats inside this shorter receiver.
core_outline=[(x,y-.035) for x,y in octagon(.77,.84,.04)]
core=polygon_prism('Head_Core',core_outline,-.174,.174,slate)
# Front is -Y. This block forms the square front technical receiver.
front_receiver=block('Front receiver',(0,-.424,0),(.54,.080,.33),slate,.013)
boolean(core,front_receiver,'UNION')
port=block('Barrel socket cutter',(0,-.33,0),(.288,.54,.276),dark)
boolean(core,port)
bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=.205,depth=.20,location=(0,0,-.13))
bearing_socket=bpy.context.object
boolean(core,bearing_socket)

# Both shells use the same six-point seam profile, separated by a narrow
# machining gap. This keeps the step aligned all the way to the rear cover.
side_seam=[(-.309,-.020),(-.177,-.020),(-.114,-.069),
           (.060,-.069),(.125,-.020),(.300,-.020)]
upper=[(-.309,.163),(.250,.163),(.300,.112)] + \
      [(y,z+.0015) for y,z in reversed(side_seam)]
lower=[(y,z-.0015) for y,z in side_seam] + \
      [(.300,-.153),(-.309,-.153)]
for side in (-1,1):
    for contour in (upper,lower):
        clearance=[(y*1.04,z*1.09) for y,z in contour]
        pocket=prism_side('Panel seat cutter',clearance,side*.337,side*.50,dark)
        boolean(core,pocket)
for side in (-1,1):
    guard_seat=prism_side('Front corner seat cutter',
        [(-.542,-.203),(-.308,-.203),(-.308,-.108),(-.438,-.108),
         (-.438,.108),(-.308,.108),(-.308,.203),(-.542,.203)],
        side*.340,side*.50,dark)
    boolean(core,guard_seat)
top_seat=polygon_prism('Top seat cutter',octagon(.73,.63,.035),.135,.25,dark)
boolean(core,top_seat)
rear_seat=block('Rear cover seat cutter',(0,.366,.027),(.75,.260,.380),dark)
boolean(core,rear_seat)
# The rectangular opening between the muzzle face and the roof is cut all
# the way through the structural shell. It remains visible after assembly.
roof_aperture=block('Through roof aperture cutter',(0,-.363,0),(.520,.126,.410),dark)
boolean(core,roof_aperture)
mesh_origin(core,geometry_center(core),head_pivot)

# Main side shells: two complementary shaped plates per side. They have solid
# backs, meaningful thickness and an exposed dark recess beneath them.
for side,label in ((-1,'Left'),(1,'Right')):
    for suffix,contour in (('Upper',upper),('Lower',lower)):
        panel=prism_side(f'Armor_{label}_{suffix}',contour,side*.392,side*.433,teal)
        if suffix=='Upper':
            apply_bevel(panel,.006)
            # A recessed control slot in the plate, filled by a separately
            # addressable emissive insert that follows the detachable shell.
            pocket=block('Indicator pocket cutter',(side*.441,-.262,.063),(.052,.107,.055),dark)
            boolean(panel,pocket)
        else:
            for index,cy in enumerate((.145,.217),1):
                pocket=block(f'Diagonal lamp seat cutter {index}',
                    (side*.435,cy,-.095),(.014,.021,.072),dark)
                pocket.rotation_euler.x=math.radians(-32)
                boolean(panel,pocket)
            apply_bevel(panel,.001)
            panel.data.materials.append(dark)
            for face in panel.data.polygons:
                center=face.center
                if (.427 <= side*center.x < .4329 and
                    any(abs(center.y-cy)<.028 for cy in (.145,.217)) and
                    abs(center.z+.095)<.050):
                    face.material_index=1
        damage_part(panel,head_pivot)
        if suffix=='Upper':
            insert=block(f'Indicator_{label}',(side*.431,-.262,.063),(.011,.074,.029),glow)
            attach_block(insert,panel,(side*.431,-.262,.063))
        else:
            for index,cy in enumerate((.145,.217),1):
                insert=block(f'Diagonal_Lamp_{label}_{index}',
                    (side*.430,cy,-.095),(.004,.016,.064),glow,.001)
                insert.rotation_euler.x=math.radians(-32)
                # Bake the slash angle before the non-uniform head resize.
                # Otherwise the panel's baked cut and this child mesh stretch
                # in different orders and their outlines no longer align.
                bpy.context.view_layer.objects.active=insert
                bpy.ops.object.transform_apply(location=False,rotation=True,scale=False)
                attach_block(insert,panel,(side*.430,cy,-.095))

# Two full-thickness roof plates meet at a straight seam. Their upper faces
# are coplanar, without a raised teal rim or an inset cream insert.
top=empty('Armor_Top',head_pivot)
top['detachable']=True
top['rest_local_position']=[0,0,0]
top['rest_local_rotation']=[0,0,0]
top['description']='Two adjoining, independently selectable roof plates'
teal_roof=polygon_prism('Armor_Top_Teal',
    [(-.305,-.300),(.0735,-.300),(.0735,.300),
     (-.305,.300),(-.345,.260),(-.345,-.260)],.151,.223,teal)
apply_bevel(teal_roof,.003)
mesh_origin(teal_roof,geometry_center(teal_roof),top)
cream_roof=polygon_prism('Armor_Top_Cream',
    [(.0765,-.300),(.305,-.300),(.345,-.260),
     (.345,.260),(.305,.300),(.0765,.300)],.151,.223,cream)
antenna_seat=block('Antenna seat cutter',(.133,.184,.218),(.072,.072,.100),dark)
boolean(cream_roof,antenna_seat)
apply_bevel(cream_roof,.003)
mesh_origin(cream_roof,geometry_center(cream_roof),top)

# The muzzle surround is eight selectable meshes: four teal straight edges
# under one detachable Armor_Front assembly and four cream corner caps.
front=empty('Armor_Front',head_pivot,(0,-.500,0))
front['detachable']=True
front['rest_local_position']=list(front.location)
front['rest_local_rotation']=[0,0,0]
front['description']='Four independent teal muzzle-frame bars'
front_edges={}
for edge,centre,size in (
    ('Top',(0,-.500,.165),(.600,.070,.070)),
    ('Bottom',(0,-.500,-.165),(.600,.070,.070)),
    ('Left',(-.340,-.500,0),(.080,.070,.260)),
    ('Right',(.340,-.500,0),(.080,.070,.260))):
    bar=block(f'Front_Teal_{edge}',centre,size,teal,.006)
    if edge in ('Left','Right'):
        side=-1 if edge=='Left' else 1
        indicator_seat=block(f'Front signal seat {edge}',
            (side*.390,-.500,0),(.120,.090,.130),dark)
        boolean(bar,indicator_seat)
    bar.parent=front
    bar.location=Vector(centre)-Vector((0,-.500,0))
    front_edges[edge]=bar

def attach_to_front_bar(obj,bar,head_position,bar_head_position):
    obj.parent=bar
    obj.location=Vector(head_position)-Vector(bar_head_position)
    return obj

for side,label in ((-1,'L'),(1,'R')):
    # A dark structural bridge carries both lamps between the upper and
    # lower cream caps, while joining the front frame to the head receiver.
    bridge=block(f'Front_Signal_Bridge_{label}',
        (side*.395,-.435,0),(.117,.200,.120),dark,.004)
    bar=front_edges['Left' if side<0 else 'Right']
    bar_head_position=(side*.340,-.500,0)
    attach_to_front_bar(bridge,bar,(side*.395,-.435,0),bar_head_position)
    side_light=block(f'Front_Indicator_Side_{label}',
        (side*.457,-.385,0),(.009,.100,.044),glow)
    attach_to_front_bar(side_light,bar,(side*.457,-.385,0),bar_head_position)
    face_light=block(f'Front_Indicator_Face_{label}',
        (side*.410,-.541,0),(.065,.011,.042),glow)
    attach_to_front_bar(face_light,bar,(side*.410,-.541,0),bar_head_position)

    for vertical,suffix in ((1,'Upper'),(-1,'Lower')):
        corner=[(side*x,vertical*z) for x,z in
            ((.310,.200),(.400,.200),(.450,.150),(.450,.075),
             (.385,.075),(.385,.120),(.310,.120))]
        guard=prism_front(f'Armor_FrontCorner_{label}_{suffix}',
            corner,-.540,-.315,cream)
        apply_bevel(guard,.009)
        damage_part(guard,head_pivot)
        bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=.019,depth=.008,
            location=(side*.455,-.357,vertical*.139),
            rotation=(0,math.pi/2,0))
        bolt=bpy.context.object
        bolt.name=f'Fastener_{label}_{suffix}'
        bolt.data.materials.append(dark)
        attach_block(bolt,guard,(side*.455,-.357,vertical*.139))

# Restore the battery's original dimensions. Moving it into the shorter
# basket controls the visible rear silhouette without shrinking the module.
rear=polygon_prism('Armor_Rear',octagon(.74,.24,.055),-.186,.186,slate)
for vertex in rear.data.vertices:
    vertex.co.y+=.367
    vertex.co.z+=.027
for z in (-.087,0,.087):
    vent=block('Rear vent cutter',(0,.490,z+.027),(.39,.066,.030),dark)
    boolean(rear,vent)
for side in (-1,1):
    for z in (-.084,0,.084):
        vent=block('Battery side cooling cutter',(side*.374,.376,z+.027),(.092,.169,.036),dark)
        boolean(rear,vent)
rear.data.materials.append(dark)
for face in rear.data.polygons:
    center=face.center
    if (.454<center.y<.484 and abs(center.x)<.205 and
        any(abs(center.z-(z+.027))<.019 for z in (-.087,0,.087))):
        face.material_index=1
# The octagonal outline already supplies the battery chamfers. Keeping the
# cut vent edges crisp also avoids bevel tessellation on every slot.
damage_part(rear,head_pivot)
for side in (-1,1):
    for index,z in enumerate((-.084,0,.084),1):
        # Dark recessed bottoms make the three real cooling cuts legible from
        # the side without closing their outer openings.
        recess=block(f'Battery_Vent_Recess_{side}_{index}',
            (side*.324,.376,z+.027),(.009,.153,.027),dark)
        attach_block(recess,rear,(side*.324,.376,z+.027))

# Square barrel and its dark open muzzle. The separate pivot supports recoil.
barrel=block('Turret_Barrel',(0,-.460,0),(.263,.560,.254),slate,.012)
mouth=block('Muzzle bore cutter',(0,-.650,0),(.134,.390,.128),dark)
boolean(barrel,mouth)
barrel.data.materials.append(dark)
for face in barrel.data.polygons:
    centre=barrel.matrix_world@face.center
    if abs(centre.x)<.08 and abs(centre.z)<.08 and centre.y<-.45:
        face.material_index=1
attach_block(barrel,barrel_pivot,(0,-.460,0))
barrel['recoil_axis']='local -Y'
# The broad dark shroud reaches the core's front face with a 3 mm clearance.
# Extending this cross-section further would intersect the receiver around
# the barrel socket, so its rear edge stops at Y=-0.467.
collar=octagonal_ring('Barrel_Collar',.370,.320,.300,.275,-.625,-.467,dark)
apply_bevel(collar,.006)
for vertex in collar.data.vertices:vertex.co.y+=.27
mesh_origin(collar,geometry_center(collar),barrel_pivot)
lip=octagonal_ring('Muzzle_Lip',.205,.193,.138,.130,-.755,-.742,dark)
for vertex in lip.data.vertices:vertex.co.y+=.27
mesh_origin(lip,geometry_center(lip),barrel_pivot)
midband=octagonal_ring('Barrel_MidBand',.298,.268,.252,.228,-.682,-.647,slate)
for vertex in midband.data.vertices:vertex.co.y+=.27
mesh_origin(midband,geometry_center(midband),barrel_pivot)

# Small antenna mounted toward the rear and right of the turquoise cover.
antenna=block('Antenna',(.133,.184,.353),(.069,.066,.255),slate,.009)
antenna.parent=head_pivot
antenna['detachable']=True
antenna['rest_local_position']=list(antenna.location)
antenna['rest_local_rotation']=[0,0,0]
band=block('Antenna_Beacon',(.133,.184,.355),(.072,.069,.023),glow)
attach_block(band,antenna,(.133,.184,.355))

# The first orthographic review revealed that the head was too narrow, short
# and shallow. Bake the corrected proportions into mesh coordinates and local
# positions: the exported hierarchy keeps unit scale on every object.
head_proportions=Vector((1.04,1.17,1.7))
def resize_head_descendants(parent):
    for child in parent.children:
        for axis in range(3):child.location[axis]*=head_proportions[axis]
        if child.type=='MESH':
            for vertex in child.data.vertices:
                for axis in range(3):vertex.co[axis]*=head_proportions[axis]
            child.data.update()
        resize_head_descendants(child)
resize_head_descendants(head_pivot)
# Keep the antenna's stem at the reference height while the armour grows taller.
antenna.location.z=(.223+.1275*.616)*head_proportions.z
for vertex in antenna.data.vertices:vertex.co.z*=.616
band.location.z=-.09
for vertex in band.data.vertices:vertex.co.z*=.5
for name in ('Turret_Barrel','Barrel_Collar','Muzzle_Lip','Barrel_MidBand'):
    for vertex in bpy.data.objects[name].data.vertices:vertex.co.z*=.62
for obj in bpy.data.objects:
    if obj.get('detachable'):obj['rest_local_position']=list(obj.location)

# Indicators, markings and bolts remain material-addressable, but move as part
# of their detachable owner. This avoids many tiny mesh objects and draw calls.
for name in ('Armor_Left_Upper','Armor_Right_Upper',
             'Armor_Left_Lower','Armor_Right_Lower',
             'Front_Teal_Left','Front_Teal_Right',
             'Armor_FrontCorner_L_Upper','Armor_FrontCorner_L_Lower',
             'Armor_FrontCorner_R_Upper','Armor_FrontCorner_R_Lower',
             'Armor_Rear'):
    owner=bpy.data.objects[name]
    children=[child for child in owner.children if child.type=='MESH']
    if children:join(name,[owner]+children)
join('Turret_Barrel',[bpy.data.objects[name] for name in
    ('Turret_Barrel','Barrel_Collar','Muzzle_Lip','Barrel_MidBand')])

# Recalculate and validate every mesh after applied booleans and joins.
for obj in bpy.data.objects:
    if obj.type!='MESH': continue
    for slot_index,mat in enumerate(obj.data.materials):
        if mat is None: obj.data.materials[slot_index]=dark
    obj.data.validate(verbose=False,clean_customdata=False)
    bm=bmesh.new(); bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.00001)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(obj.data); bm.free()
    obj.data.update()
    materials=list(obj.data.materials)
    face_materials=[materials[face.material_index] for face in obj.data.polygons]
    unique=[]
    for mat in face_materials:
        if mat not in unique:unique.append(mat)
    obj.data.materials.clear()
    for mat in unique:obj.data.materials.append(mat)
    for face,mat in zip(obj.data.polygons,face_materials):
        face.material_index=unique.index(mat)
    if 'rest_local_position' in obj:
        obj['rest_local_position']=list(obj.location)

# Each stage of the boost bounce gets its own transform. The base's pivot is
# outside Turret_Yaw so the fixed platform never follows runtime targeting.
def reparent_at_same_world_position(obj,new_parent):
    world=obj.matrix_world.copy()
    obj.parent=new_parent
    obj.matrix_world=world

base_boost=empty('Turret_Base_Boost_Pivot',root)
mount_boost=empty('Turret_Mount_Boost_Pivot',animation_pivot)
head_boost=empty('Turret_Head_Boost_Pivot',mount_pivot)
base_respawn=empty('Turret_Base_Respawn_Pivot',root)
mount_respawn=empty('Turret_Mount_Respawn_Pivot',animation_pivot)
bpy.context.view_layer.update()
reparent_at_same_world_position(base,base_boost)
reparent_at_same_world_position(mount_pivot,mount_boost)
reparent_at_same_world_position(head_pivot,head_boost)
reparent_at_same_world_position(base_boost,base_respawn)
reparent_at_same_world_position(mount_boost,mount_respawn)

# Attack rocks the assembled head, while Barrel_Pivot independently slides
# the muzzle back. Death has its own parent layer; it can tip the surviving
# chassis without ever touching the runtime yaw or a detached armor piece.
head_respawn=empty('Turret_Head_Respawn_Pivot',head_pivot)
head_death=empty('Turret_Head_Death_Pivot',head_respawn)
head_attack=empty('Turret_Head_Attack_Pivot',head_death)
idle_pivot=empty('Turret_Head_Idle_Pivot',head_attack)
idle_pivot['description']='Looping generator vibration of the assembled head'
bpy.context.view_layer.update()
for child in list(head_pivot.children):
    if child is head_respawn:continue
    reparent_at_same_world_position(child,idle_pivot)

idle_poses=[
    # frame, translation in metres, rotation about X/Y/Z in degrees
    (1, (0,0,0), (0,0,0)),
    (3, (.005,-.002,.003), (-.8,.7,1.6)),
    (5, (-.006,.002,0), (1.1,-.6,-1.7)),
    (7, (.004,-.001,.002), (-.5,.4,1.0)),
    (9, (-.006,.002,.001), (1.2,.5,-2.0)),
    (11, (.005,-.002,.004), (-1.1,-.7,1.5)),
    (13, (-.002,.001,0), (.4,.2,-.5)),
    (15, (.006,-.002,.003), (-.9,.8,1.8)),
    (17, (-.005,.002,0), (1.0,-.4,-1.6)),
    (19, (.004,-.001,.002), (-.6,.4,1.1)),
    (21, (-.006,.002,.001), (1.1,-.5,-1.8)),
    (23, (.004,-.001,.003), (-.7,.6,1.2)),
    (25, (0,0,0), (0,0,0)),
]
idle_shake_amplitude=.75
for cycle in range(3):
    for frame,position,rotation_degrees in idle_poses:
        if cycle and frame==1:continue
        timeline_frame=frame+24*cycle
        idle_pivot.location=[v*idle_shake_amplitude for v in position]
        idle_pivot.rotation_euler=[math.radians(a*idle_shake_amplitude) for a in rotation_degrees]
        idle_pivot.keyframe_insert(data_path='location',frame=timeline_frame,group='Idle head shake')
        idle_pivot.keyframe_insert(data_path='rotation_euler',frame=timeline_frame,group='Idle head shake')
idle_pivot.animation_data.action.name='Turret_Idle'
idle_pivot['idle_loop_frames']=24
idle_pivot['shake_amplitude']=idle_shake_amplitude
idle_pivot['rest_local_position']=[0,0,0]
idle_pivot['rest_local_rotation']=[0,0,0]

# The orange lens on the antenna is the only indicator that blinks. Scaling
# this separate lens down reveals the dark antenna beneath it; object scale
# animation also remains usable when this asset is exported to glTF later.
for frame,scale in ((1,1),(34,1),(35,.001),(38,.001),(39,1),(73,1)):
    band.scale=(scale,scale,scale)
    band.keyframe_insert(data_path='scale',frame=frame,group='Antenna beacon')
band.animation_data.action.name='Turret_Antenna_Blink'
band['blink_period_frames']=72
band['blink_off_frames']=4
beacon_action=band.animation_data.action
for layer in beacon_action.layers:
    for strip in layer.strips:
        channelbag=strip.channelbag(beacon_action.slots[0])
        if channelbag:
            for curve in channelbag.fcurves:
                for key in curve.keyframe_points:
                    key.interpolation='CONSTANT'

def key_pose(obj,frame,position,rotation_degrees=(0,0,0)):
    obj.location=position
    obj.rotation_euler=[math.radians(a) for a in rotation_degrees]
    obj.keyframe_insert(data_path='location',frame=frame)
    obj.keyframe_insert(data_path='rotation_euler',frame=frame)

def add_object_to_action(obj,action):
    slot=action.slots.new('OBJECT',obj.name)
    obj.animation_data_create()
    obj.animation_data.action=action
    obj.animation_data.action_slot=slot
    return slot

def clamp_action_handles(action):
    for layer in action.layers:
        for strip in layer.strips:
            for slot in action.slots:
                bag=strip.channelbag(slot)
                if bag:
                    for curve in bag.fcurves:
                        for key in curve.keyframe_points:
                            key.interpolation='BEZIER'
                            key.handle_left_type='AUTO_CLAMPED'
                            key.handle_right_type='AUTO_CLAMPED'

# Attack: a readable head kick around the aiming joint, followed by a much
# quicker independent backward slide and return of the muzzle assembly.
attack_head_poses=[
    (1,(0,0,0),(0,0,0)),
    (2,(.002,.004,.002),(-1.0,.2,.5)),
    (3,(.004,.012,.005),(-3.0,.6,1.4)),
    (4,(.003,.008,.004),(-1.9,-.3,-.7)),
    (6,(-.002,-.003,0),(.9,.2,.4)),
    (8,(.001,.001,.001),(-.3,-.1,-.2)),
    (10,(0,0,0),(0,0,0)),
]
for frame,position,rotation in attack_head_poses:
    key_pose(head_attack,frame,position,rotation)
attack_action=head_attack.animation_data.action
attack_action.name='Turret_Attack'
attack_head_slot=head_attack.animation_data.action_slot
barrel_rest=barrel_pivot.location.copy()
barrel_pivot['rest_local_position']=list(barrel_rest)
attack_barrel_slot=add_object_to_action(barrel_pivot,attack_action)
for frame,recoil in ((1,0),(2,.020),(3,.052),(4,.038),(6,-.006),(8,.002),(10,0)):
    key_pose(barrel_pivot,frame,(barrel_rest.x,barrel_rest.y+recoil,barrel_rest.z))
clamp_action_handles(attack_action)
attack_action.use_fake_user=True
head_attack['attack_action_slot']=attack_head_slot.identifier
barrel_pivot['attack_action_slot']=attack_barrel_slot.identifier
head_attack.animation_data.action=None
barrel_pivot.animation_data.action=None

# Boost: three rising and falling stages, like a small stack of chips. The
# head lifts first, the neck follows, and the feet make the final tiny hop.
boost_head_poses=[
    (1,0,0),(2,.008,-.25),(4,.030,.65),(6,.038,.55),
    (8,.024,-.35),(11,.005,.15),(13,0,0),(25,0,0),
]
for frame,z,roll in boost_head_poses:
    key_pose(head_boost,frame,(0,0,z),(0,roll,0))
boost_action=head_boost.animation_data.action
boost_action.name='Turret_Boost'
boost_head_slot=head_boost.animation_data.action_slot
boost_mount_slot=add_object_to_action(mount_boost,boost_action)
for frame,z in ((1,0),(4,0),(6,.007),(9,.024),(12,.017),(15,.008),(17,.006),(20,0),(25,0)):
    key_pose(mount_boost,frame,(0,0,z))
boost_base_slot=add_object_to_action(base_boost,boost_action)
for frame,z in ((1,0),(8,0),(11,.004),(14,.009),(17,.006),(20,0),(25,0)):
    key_pose(base_boost,frame,(0,0,z))
clamp_action_handles(boost_action)

# Three short blackouts follow the head, mount, and base hops. The action has
# a fourth slot for the shared orange shader, so all indicators blink together
# only while Boost is triggered. Their regular material stays lit in Idle.
boost_shader=next(node for node in glow.node_tree.nodes if node.type=='BSDF_PRINCIPLED')
orange_rgba=tuple(boost_shader.inputs['Base Color'].default_value)
dark_rgba=tuple(dark.diffuse_color)
light_slot=boost_action.slots.new('NODETREE',glow.node_tree.name)
glow.node_tree.animation_data_create()
glow.node_tree.animation_data.action=boost_action
glow.node_tree.animation_data.action_slot=light_slot
for frame,on in ((1,True),(3,True),(4,False),(5,False),(6,True),
                 (8,True),(9,False),(10,False),(11,True),
                 (13,True),(14,False),(15,False),(16,True),(25,True)):
    boost_shader.inputs['Base Color'].default_value=orange_rgba if on else dark_rgba
    boost_shader.inputs['Emission Strength'].default_value=7.0 if on else 0.0
    boost_shader.inputs['Base Color'].keyframe_insert(data_path='default_value',frame=frame)
    boost_shader.inputs['Emission Strength'].keyframe_insert(data_path='default_value',frame=frame)
for layer in boost_action.layers:
    for strip in layer.strips:
        bag=strip.channelbag(light_slot)
        if bag:
            for curve in bag.fcurves:
                for key in curve.keyframe_points:key.interpolation='CONSTANT'
glow.node_tree.animation_data.action=None
boost_shader.inputs['Base Color'].default_value=orange_rgba
boost_shader.inputs['Emission Strength'].default_value=7.0

boost_action.use_fake_user=True
for obj,slot in ((head_boost,boost_head_slot),(mount_boost,boost_mount_slot),
                 (base_boost,boost_base_slot)):
    obj['boost_action_slot']=slot.identifier
    obj.animation_data.action=None

# Death: a small rigid slump of the remaining head chassis. Gameplay first
# stops targeting and freezes Turret_Yaw at its current angle, then reparents
# each released armor assembly to the world while preserving matrix_world.
# This clip never keys armor, the base, or Turret_Yaw. The runtime also stops
# Idle, Attack, Boost, and the antenna blink when Death begins.
death_head_poses=[
    (1,(0,0,0),(0,0,0)),
    (4,(0,-.006,-.014),(4,0,-1)),
    (10,(0,-.018,-.055),(13,1.5,-3)),
    (15,(0,-.015,-.048),(10,1,-2)),
    (22,(0,-.018,-.052),(12,1.5,-2.5)),
]
for frame,position,rotation in death_head_poses:
    key_pose(head_death,frame,position,rotation)
death_action=head_death.animation_data.action
death_action.name='Turret_Death'
death_head_slot=head_death.animation_data.action_slot
clamp_action_handles(death_action)
# The surviving chassis loses power during the slump. Stop the independently
# looping antenna blink in gameplay before playing this material track.
death_light_slot=death_action.slots.new('NODETREE',glow.node_tree.name)
glow.node_tree.animation_data.action=death_action
glow.node_tree.animation_data.action_slot=death_light_slot
for frame,strength,color in ((1,7.0,orange_rgba),(5,3.5,orange_rgba),
                             (8,0.0,dark_rgba),(22,0.0,dark_rgba)):
    boost_shader.inputs['Base Color'].default_value=color
    boost_shader.inputs['Emission Strength'].default_value=strength
    boost_shader.inputs['Base Color'].keyframe_insert(data_path='default_value',frame=frame)
    boost_shader.inputs['Emission Strength'].keyframe_insert(data_path='default_value',frame=frame)
glow.node_tree.animation_data.action=None
boost_shader.inputs['Base Color'].default_value=orange_rgba
boost_shader.inputs['Emission Strength'].default_value=7.0
death_action.use_fake_user=True
head_death['death_action_slot']=death_head_slot.identifier
head_death.animation_data.action=None

# Respawn is triggered after the carried transformer box has been placed.
# Three rigid groups descend in order: platform, neck/mount, then head. The
# head offset compensates for the moving mount until its own descent begins,
# so the groups read as separate falling parts. A short local scan wakes the
# head after landing; runtime yaw remains untouched.
respawn_base_poses=[
    (1,.42),(2,.42),(4,.22),(6,0),(8,.025),(10,0),(48,0),
]
for frame,z in respawn_base_poses:
    key_pose(base_respawn,frame,(0,0,z))
respawn_action=base_respawn.animation_data.action
respawn_action.name='Turret_Respawn'
respawn_base_slot=base_respawn.animation_data.action_slot
respawn_mount_slot=add_object_to_action(mount_respawn,respawn_action)
for frame,z in ((1,.55),(5,.55),(7,.35),(10,0),(12,.025),(14,0),(48,0)):
    key_pose(mount_respawn,frame,(0,0,z))
respawn_head_slot=add_object_to_action(head_respawn,respawn_action)
respawn_head_poses=[
    # frame, vertical offset, forward nod (X), small local scan (Z)
    (1,.60,0,0),(5,.60,0,0),(7,.80,0,0),
    (10,1.15,0,0),(12,1.125,0,0),(14,1.15,3,0),
    (15,1.05,6,0),(18,.34,14,0),
    (20,-.045,18,0),  # lands inside the mount already nodding forward
    (22,.055,10,-9),  # springs out and begins shaking awake
    (25,0,4,11),(28,.015,-1,-9),
    (31,0,2,7),(35,0,0,-4),
    (39,0,0,2),(44,0,0,0),(48,0,0,0),
]
for frame,z,nod,scan in respawn_head_poses:
    key_pose(head_respawn,frame,(0,0,z),(nod,0,scan))
clamp_action_handles(respawn_action)

# All existing orange indicators remain dark while the pieces fall. They
# pulse with increasing brightness after the head lands, then stay lit.
respawn_light_slot=respawn_action.slots.new('NODETREE',glow.node_tree.name)
glow.node_tree.animation_data.action=respawn_action
glow.node_tree.animation_data.action_slot=respawn_light_slot
for frame,strength in ((1,0),(19,0),(20,1.4),(22,0),(25,2.8),
                       (27,0),(30,4.7),(32,0),(35,7.0),(37,0),
                       (40,7.0),(48,7.0)):
    boost_shader.inputs['Base Color'].default_value=(orange_rgba if strength else dark_rgba)
    boost_shader.inputs['Emission Strength'].default_value=strength
    boost_shader.inputs['Base Color'].keyframe_insert(data_path='default_value',frame=frame)
    boost_shader.inputs['Emission Strength'].keyframe_insert(data_path='default_value',frame=frame)
for layer in respawn_action.layers:
    for strip in layer.strips:
        bag=strip.channelbag(respawn_light_slot)
        if bag:
            for curve in bag.fcurves:
                for key in curve.keyframe_points:key.interpolation='CONSTANT'
glow.node_tree.animation_data.action=None
boost_shader.inputs['Base Color'].default_value=orange_rgba
boost_shader.inputs['Emission Strength'].default_value=7.0
respawn_action.use_fake_user=True
for obj,slot in ((base_respawn,respawn_base_slot),
                 (mount_respawn,respawn_mount_slot),
                 (head_respawn,respawn_head_slot)):
    obj['respawn_action_slot']=slot.identifier
    obj.animation_data.action=None
root['attack_action']=attack_action.name
root['boost_action']=boost_action.name
root['death_action']=death_action.name
root['respawn_action']=respawn_action.name
root['attack_frames']=[1,10]
root['boost_frames']=[1,25]
root['death_frames']=[1,22]
root['respawn_frames']=[1,48]
root['boost_indicator_blinks']=3

bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene.unit_settings.scale_length=1.0
bpy.context.scene.render.fps=24
bpy.context.scene.frame_start=1
bpy.context.scene.frame_end=72
bpy.context.scene.frame_set(1)
bpy.context.scene.render.resolution_x=900
bpy.context.scene.render.resolution_y=900
bpy.context.scene.render.resolution_percentage=100
bpy.context.scene.world.color=(.055,.072,.105)
bpy.context.scene.view_settings.view_transform='Standard'

# Blender needs lighting and a compositor effect to preview the soft halo.
# These presentation objects are outside Turret_Root and are not part of the
# asset. The eventual Babylon view should use a GlowLayer like VacuumView.
scene=bpy.context.scene
preview=bpy.data.collections.get('Turret_Preview_Lighting')
if preview is None:preview=bpy.data.collections.new('Turret_Preview_Lighting')
if preview.name not in scene.collection.children:scene.collection.children.link(preview)
for name,position,power,size,color in (
    ('Preview_Key',(-3.5,-4.0,5.0),260,4.0,(1.0,.92,.82)),
    ('Preview_Fill',(3.0,-1.0,2.3),130,3.3,(.70,.88,1.0)),
    ('Preview_Rim',(.5,3.2,4.5),220,3.0,(.88,1.0,1.0))):
    light_data=bpy.data.lights.new(name,'AREA')
    light_data.energy=power
    light_data.shape='DISK'
    light_data.size=size
    light_data.color=color
    light=bpy.data.objects.new(name,light_data)
    preview.objects.link(light)
    light.location=position
    light.rotation_euler=(Vector((0,0,.9))-light.location).to_track_quat('-Z','Y').to_euler()
camera_data=bpy.data.cameras.new('Turret_Preview_Camera')
camera=bpy.data.objects.new('Turret_Preview_Camera',camera_data)
preview.objects.link(camera)
camera.location=(2.5,-3.5,2.25)
camera.rotation_euler=(Vector((0,0,.85))-camera.location).to_track_quat('-Z','Y').to_euler()
camera_data.type='ORTHO'
camera_data.ortho_scale=2.35
scene.camera=camera

compositor=bpy.data.node_groups.new('Turret_Preview_Bloom','CompositorNodeTree')
layers=compositor.nodes.new('CompositorNodeRLayers')
halo=compositor.nodes.new('CompositorNodeGlare')
halo.inputs['Type'].default_value='Fog Glow'
halo.inputs['Threshold'].default_value=1.2
halo.inputs['Strength'].default_value=1.0
halo.inputs['Size'].default_value=.9
compositor.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
output=compositor.nodes.new('NodeGroupOutput')
compositor.links.new(layers.outputs['Image'],halo.inputs['Image'])
compositor.links.new(halo.outputs['Image'],output.inputs['Image'])
scene.compositing_node_group=compositor
scene.use_nodes=True

# A Blender Action belongs to a specific object/slot. Changing the Action
# dropdown while the Idle pivot is selected assigns Attack/Boost/Death to the
# wrong object, and their multi-object tracks do not play. Expose an explicit
# preview switch that wires every Action to its intended owner and resets the
# previous clip's pose before evaluating the next one.
def _set_turret_preview_clip_impl(scene, clip):
    controlled=('Turret_Base_Respawn_Pivot','Turret_Mount_Respawn_Pivot',
                'Turret_Head_Respawn_Pivot',
                'Turret_Base_Boost_Pivot','Turret_Mount_Boost_Pivot',
                'Turret_Head_Boost_Pivot','Turret_Head_Death_Pivot',
                'Turret_Head_Attack_Pivot','Turret_Head_Idle_Pivot',
                'Barrel_Pivot','Antenna_Beacon')
    for name in controlled:
        obj=bpy.data.objects[name]
        if obj.animation_data:
            obj.animation_data.action=None
        obj.rotation_euler=(0,0,0)
        if name=='Barrel_Pivot':
            obj.location=obj['rest_local_position']
        elif name=='Antenna_Beacon':
            obj.scale=(1,1,1)
        else:
            obj.location=(0,0,0)
    # Restore the rig if the Death control was accidentally unparented in the
    # viewport while trying to select another clip.
    death_node=bpy.data.objects['Turret_Head_Death_Pivot']
    if death_node.parent is not bpy.data.objects['Turret_Head_Respawn_Pivot']:
        death_node.parent=bpy.data.objects['Turret_Head_Respawn_Pivot']
        death_node.matrix_parent_inverse.identity()
        death_node.location=(0,0,0)
        death_node.rotation_euler=(0,0,0)

    shader_tree=bpy.data.materials['Emissive Orange #F99C0C'].node_tree
    if shader_tree.animation_data:
        shader_tree.animation_data.action=None
    shader=next(node for node in shader_tree.nodes if node.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value=bpy.data.materials['Emissive Orange #F99C0C'].diffuse_color
    shader.inputs['Emission Strength'].default_value=7.0

    def activate(object_name,action_name):
        obj=bpy.data.objects[object_name]
        action=bpy.data.actions[action_name]
        slot=next(s for s in action.slots
                  if s.target_id_type=='OBJECT' and s.identifier==f'OB{object_name}')
        obj.animation_data_create()
        obj.animation_data.action=action
        obj.animation_data.action_slot=slot

    def activate_material(action_name):
        action=bpy.data.actions[action_name]
        slot=next(s for s in action.slots if s.target_id_type=='NODETREE')
        shader_tree.animation_data_create()
        shader_tree.animation_data.action=action
        shader_tree.animation_data.action_slot=slot

    active_name='Turret_Head_Idle_Pivot'
    if clip=='IDLE':
        activate('Turret_Head_Idle_Pivot','Turret_Idle')
        activate('Antenna_Beacon','Turret_Antenna_Blink')
        last_frame=72
    elif clip=='ATTACK':
        activate('Turret_Head_Idle_Pivot','Turret_Idle')
        activate('Antenna_Beacon','Turret_Antenna_Blink')
        activate('Turret_Head_Attack_Pivot','Turret_Attack')
        activate('Barrel_Pivot','Turret_Attack')
        active_name='Turret_Head_Attack_Pivot'
        last_frame=10
    elif clip=='BOOST':
        activate('Turret_Head_Idle_Pivot','Turret_Idle')
        activate('Turret_Head_Boost_Pivot','Turret_Boost')
        activate('Turret_Mount_Boost_Pivot','Turret_Boost')
        activate('Turret_Base_Boost_Pivot','Turret_Boost')
        activate_material('Turret_Boost')
        active_name='Turret_Head_Boost_Pivot'
        last_frame=25
    elif clip=='DEATH':
        activate('Turret_Head_Death_Pivot','Turret_Death')
        activate_material('Turret_Death')
        active_name='Turret_Head_Death_Pivot'
        last_frame=22
    elif clip=='RESPAWN':
        activate('Turret_Base_Respawn_Pivot','Turret_Respawn')
        activate('Turret_Mount_Respawn_Pivot','Turret_Respawn')
        activate('Turret_Head_Respawn_Pivot','Turret_Respawn')
        activate_material('Turret_Respawn')
        active_name='Turret_Head_Respawn_Pivot'
        last_frame=48
    else:
        raise ValueError(f'Unknown turret preview clip: {clip}')
    scene.frame_start=1
    scene.frame_end=last_frame
    scene.frame_set(1)
    scene['turret_preview_clip']=clip
    bpy.ops.object.select_all(action='DESELECT')
    active=bpy.data.objects[active_name]
    active.select_set(True)
    bpy.context.view_layer.objects.active=active
    bpy.context.view_layer.update()


def set_turret_preview_clip(scene,clip):
    bpy.app.driver_namespace['turret_preview_switching']=True
    try:
        return _set_turret_preview_clip_impl(scene,clip)
    finally:
        bpy.app.driver_namespace['turret_preview_switching']=False


for class_name in ('VIEW3D_PT_turret_preview','TURRET_OT_preview_clip'):
    old_class=getattr(bpy.types,class_name,None)
    if old_class:
        bpy.utils.unregister_class(old_class)


class TURRET_OT_preview_clip(bpy.types.Operator):
    bl_idname='turret.preview_clip'
    bl_label='Preview Turret Animation'
    bl_options={'REGISTER'}
    clip:bpy.props.EnumProperty(items=[
        ('IDLE','Idle','Generator vibration and antenna blink'),
        ('ATTACK','Attack','Head and barrel recoil'),
        ('BOOST','Boost','Sequential bounce and indicator flashes'),
        ('DEATH','Death','Head slump and power down'),
        ('RESPAWN','Respawn','Base, mount and head descend; indicators wake'),
    ])

    def execute(self,context):
        set_turret_preview_clip(context.scene,self.clip)
        return {'FINISHED'}


class VIEW3D_PT_turret_preview(bpy.types.Panel):
    bl_label='Turret Animation Preview'
    bl_idname='VIEW3D_PT_turret_preview'
    bl_space_type='VIEW_3D'
    bl_region_type='UI'
    bl_category='Turret'

    def draw(self,context):
        layout=self.layout
        layout.label(text=f"Clip: {context.scene.get('turret_preview_clip','IDLE')}")
        for clip in ('IDLE','ATTACK','BOOST','DEATH','RESPAWN'):
            layout.operator('turret.preview_clip',text=clip.title()).clip=clip
        layout.separator()
        layout.label(text='Choose clips here, then press Space.')


bpy.utils.register_class(TURRET_OT_preview_clip)
bpy.utils.register_class(VIEW3D_PT_turret_preview)
set_turret_preview_clip(bpy.context.scene,'IDLE')

# The user also switches actions from the Action Editor dropdown. Its native
# operation assigns a multi-slot Action only to the selected object, leaving
# the head, barrel and base disconnected. Detect that selection and route it
# through the same complete preview switch on the next UI tick.
_dropdown_pending={'clip':None}
_dropdown_actions={
    'Turret_Idle':'IDLE',
    'Turret_Attack':'ATTACK',
    'Turret_Boost':'BOOST',
    'Turret_Death':'DEATH',
    'Turret_Respawn':'RESPAWN',
}

def _finish_turret_dropdown_switch():
    clip=_dropdown_pending['clip']
    _dropdown_pending['clip']=None
    if clip and bpy.data.objects.get('Turret_Root'):
        set_turret_preview_clip(bpy.context.scene,clip)
    return None

def _watch_turret_action_dropdown(scene,depsgraph):
    if (_dropdown_pending['clip'] or
        bpy.app.driver_namespace.get('turret_preview_switching') or
        not bpy.data.objects.get('Turret_Root')):
        return
    active=bpy.context.view_layer.objects.active
    if active is None or not active.name.startswith(('Turret_Head_','Turret_Base_',
                                                       'Turret_Mount_','Barrel_Pivot')):
        return
    animation=active.animation_data
    action=animation.action if animation else None
    clip=_dropdown_actions.get(action.name) if action else None
    if clip and clip!=scene.get('turret_preview_clip'):
        _dropdown_pending['clip']=clip
        if not bpy.app.timers.is_registered(_finish_turret_dropdown_switch):
            bpy.app.timers.register(_finish_turret_dropdown_switch,first_interval=.01)

bpy.app.handlers.depsgraph_update_post.append(_watch_turret_action_dropdown)
bpy.app.driver_namespace['turret_action_dropdown_sync']=_watch_turret_action_dropdown
bpy.app.driver_namespace['turret_action_dropdown_timer']=_finish_turret_dropdown_switch

for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.show_region_ui=True
        area.spaces.active.shading.type='RENDERED'
        area.spaces.active.shading.use_compositor='ALWAYS'
        area.spaces.active.overlay.show_floor=False
        area.spaces.active.overlay.show_extras=False
        area.spaces.active.region_3d.view_distance=2.2
        area.spaces.active.region_3d.view_location=(0,0,.86)
        area.spaces.active.region_3d.view_rotation=(.91,.34,.11,.23)

assert animation_pivot.parent is yaw_pivot
assert yaw_pivot.animation_data is None
assert not any('Turret_Yaw' in slot.identifier
               for action in bpy.data.actions for slot in action.slots)
assert all(obj.parent is not yaw_pivot for obj in bpy.data.objects
           if obj.get('detachable'))

print('Built',len([o for o in bpy.data.objects if o.type=='MESH']),'mesh objects; detachable:',
      [o.name for o in bpy.data.objects if o.get('detachable')],
      'animations:',idle_pivot.animation_data.action.name,beacon_action.name)
