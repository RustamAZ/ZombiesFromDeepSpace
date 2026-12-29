"""Run in background Blender with factory startup. Front faces -Y, units are metres."""
from pathlib import Path
import math
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root=Path(__file__).resolve().parents[2]
if not bpy.app.background:
    raise RuntimeError("Run as a standalone background build")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
bpy.context.preferences.filepaths.save_version=0
palette={}
cream='F5D6BC'
edge='A57973'
ink='202436'
steel='505369'
shadow='343348'
teal='21606A'
aqua='54FFF2'
amber='FF9228'
gold='FFDA63'
red='EF4542'

def paint(hexcode):
    if hexcode not in palette:
        m=bpy.data.materials.new('NAV • '+hexcode)
        m.use_nodes=True
        bsdf=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        col=tuple((int(hexcode[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
        m.diffuse_color=col
        bsdf.inputs['Base Color'].default_value=col
        bsdf.inputs['Roughness'].default_value=.38
        if hexcode in (aqua,gold):
            bsdf.inputs['Emission Color'].default_value=col
            bsdf.inputs['Emission Strength'].default_value=2
        palette[hexcode]=m
    return palette[hexcode]

def finish(obj,name,col,bevel):
    obj.name=name
    obj.data.materials.append(paint(col))
    if bevel:
        mod=obj.modifiers.new('Machined edges','BEVEL')
        mod.width=bevel
        mod.segments=1
    return obj

def box(name,x,d,h,w,t,a,col,cut=0,bevel=.012,tilt=0):
    # Work in the front elevation. Positive depth extends towards the operator.
    u,v=w/2,a/2
    pts=[(-u,-v),(u,-v),(u,v),(-u,v)] if not cut else [
        (-u+cut,-v),(u-cut,-v),(u,-v+cut),(u,v-cut),(u-cut,v),(-u+cut,v),(-u,v-cut),(-u,-v+cut)]
    n=len(pts)
    verts=[(i,y,j) for y in (-t/2,t/2) for i,j in pts]
    faces=[tuple(range(n)),tuple(reversed(range(n,n*2)))]
    for k in range(n):
        j=(k+1)%n
        faces.append((j,k,k+n,j+n))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.location=(x,-d,h)
    obj.rotation_euler.x=tilt
    return finish(obj,name,col,bevel)

def orb(name,x,d,h,r,col,scale=(1,1,1)):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=r,location=(x,-d,h))
    obj=bpy.context.object
    obj.scale=scale
    return finish(obj,name,col,0)

def pipe(name,a,b,r,col):
    start,end=Vector((a[0],-a[1],a[2])),Vector((b[0],-b[1],b[2]))
    bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=r,depth=(end-start).length,location=(start+end)/2)
    obj=bpy.context.object
    obj.rotation_euler=(end-start).to_track_quat('Z','Y').to_euler()
    return finish(obj,name,col,.005)

box('Backplane',0,.17,1.77,5.66,.34,3.54,shadow,.20,.045)
box('Cable well',0,.34,1.87,4.92,.1,2.77,'473F50',.13)
box('Lower sill',0,.43,.365,5.42,.84,.73,edge,.10,.035)
box('Toe rail',0,.87,.185,5.1,.07,.17,amber,.035)
box('Worktop',0,.60,.735,5.38,.69,.14,cream,.055)
box('Header',0,.40,3.315,5.68,.78,.45,cream,.13,.025)
box('High viz',0,.808,3.43,5.21,.05,.19,amber)
box('Beacon guard',0,.83,3.34,1.64,.32,.44,steel,.10,.026)
box('Reflector',0,1.0,3.34,1.39,.05,.255,'C0581A',.054)
box('Beacon',0,1.035,3.34,1.27,.048,.155,gold,.04)
for s in (-1,1):
    x=2.57*s
    box('Side channel',x,.48,1.81,.45,.47,3.11,cream,.07)
    box('Outer spine',s*2.83,.38,1.8,.22,.46,3.05,steel,.06)
    box('Orange spar',x,.67,1.8,.20,.19,3.3,amber,.06)
    box('Side light socket',x,.79,1.87,.26,.09,.91,ink,.08)
    box('Side light',x,.845,1.87,.14,.05,.73,aqua,.052)
    for z in (.36,3.29):
        box('Corner buffer',x,.74,z,.51,.5,.56,steel,.08,.037)
        for dx in (-.11,.11):
            box('Bolt',x+dx,1,z-.115,.065,.028,.065,shadow,.016,.004)
    box('Vent panel',1.64*s,.88,.38,1.04,.17,.64,cream,.065)
    box('Exhaust',1.64*s,.98,.36,.78,.09,.39,ink,.04)
    for i in range(3):
        box('Louvre',1.64*s,1.03,.236+i*.117,.67,.06,.053,steel,tilt=-.22)
    for z in (1.43,2.7):
        box('Connector',s*1.73,.49,z,.29,.26,.32,cream,.065,.025)
        box('Lock',s*1.73,.63,z,.095,.03,.095,edge,.03)
    for i in range(3):
        box('Activity',s*(1.97+i*.116),.425,1.79,.075,.09,.13,aqua if i<2 else gold,.014)
    box('Speaker',s*2.12,.43,2.68,.38,.16,.41,steel,.055)
    for i in range(3):
        box('Slot',s*2.12,.52,2.58+.095*i,.27,.03,.048,ink,.015,.003)

box('Monitor housing',0,.42,2.035,3.58,.29,1.97,steel,.13,.024)
box('Rubber gasket',0,.565,2.035,3.38,.105,1.80,ink,.075)
box('Phosphor rim',0,.621,2.035,3.21,.025,1.65,aqua,.043,.005)
box('Glass',0,.64,2.035,3.158,.02,1.598,'062035',.026,.003)
box('Panel tab',0,.616,3.004,1.15,.22,.138,amber,.052)
box('Panel status',0,.73,3.00,.79,.024,.044,gold,.014,.004)
for i in range(2):
    x=-2.25+i*.12
    pipe('Harness',(x,.44,3.11),(x,.44,2.29-i*.17),.042,'C75034')
    pipe('Harness',(x,.44,2.29-i*.17),(-1.77,.44,2.29-i*.17),.042,'C75034')
for x,z,angle in [(-2.04,2.27,-.11),(2.09,2.22,.13)]:
    note=box('Memo',x,.545,z,.278,.025,.32,gold,bevel=.003)
    note.rotation_euler.y=angle
    box('Clip',x,.562,z+.144,.065,.03,.11,edge)
    for j in range(3):
        box('Ink',x,.57,z+.039-j*.052,.14 if j<2 else .077,.012,.02,'C37A28',bevel=0)
box('Keyboard support',0,.73,.886,2.57,.72,.26,steel,.087)
box('Suspension',0,.928,.624,1.92,.17,.41,shadow,.06)
box('Suspension trim',0,1.02,.64,1.47,.05,.22,steel,.035)
box('Status strip',0,1.055,.65,.82,.035,.057,aqua,.016,.004)
box('Keyboard deck',0,1.016,1.04,2.83,.88,.26,cream,.083,.027,.24)
box('Wrist rest',0,1.463,.928,1.75,.084,.173,edge,.035,.01,.24)
box('Wrist pad',0,1.511,.928,1.63,.036,.122,steel,.026,.008,.24)
box('Keybed',-.23,1.04,1.174,1.78,.74,.042,ink,.018,.006,.24)
for row in range(4):
    for i in range(9):
        col=(teal,aqua,amber,gold)[row] if i in (0,8) else (steel,teal,cream,amber)[row]
        box('Key',- .994+.19*i,.79+.16*row,1.275-.039*row,.159,.138,.074,col,0,.009,.24)
box('Stick base',.987,1.04,1.185,.41,.42,.092,shadow,.044,.008,.24)
pipe('Stick',(.99,1.04,1.18),(.99,1.11,1.445),.041,ink)
orb('Joystick',.99,1.11,1.48,.112,red)
for i in range(3):
    box('Switch',-1.26,.9+i*.15,1.255-i*.036,.145,.122,.075,red if not i else steel,.015,.008,.24)
# Mug with a tiny ringed planet, and a potted succulent.
pipe('Mug',(-2.08,.753,.81),(-2.08,.753,1.18),.158,cream)
pipe('Coffee',(-2.08,.753,1.18),(-2.08,.753,1.191),.131,'573033')
box('Handle',-2.27,.76,.999,.17,.073,.22,cream,.044)
box('Handle recess',-2.282,.8,.999,.081,.014,.137,edge,.028)
orb('Planet',-2.08,.906,.996,.087,'7647A1',(1,.23,1))
ring=box('Orbit',-2.08,.935,.996,.235,.025,.022,'ED8AC5',bevel=.004)
ring.rotation_euler.y=-.43
box('Pot',2.08,.72,.953,.343,.34,.30,cream,.042)
box('Pot rim',2.08,.72,1.098,.394,.387,.093,cream,.024)
for i in range(-2,3):
    end=(2.08+i*.11,.72+.102*math.sin(2*i),1.53-.095*abs(i))
    pipe('Stem',(2.08,.72,1.092),end,.027,'619539')
    leaf=orb('Leaf',*end,.112,'A1C63D' if i%2 else '72AB39',(.83,.82,1.28))
    leaf.rotation_euler.y=i*.43

# Match the 3.66 x .84 m shop headers. The face is blank for live localization.
header_z=4.45
plate='2B3C51'
box('Header mount',0,.085,header_z,3.66,.19,.84,'726D81',.15,.016)
box('Header illuminated edge',0,.185,header_z,3.51,.028,.75,amber,.12,0)
box('Header enamel',0,.20,header_z,3.43,.018,.67,plate,.096,0)
for x in (-1.53,1.53):
    box('Header marker',x,.221,header_z,.1,.024,.31,amber,.044,0)
    box('Header light',x,.238,header_z,.069,.012,.254,gold,.033,0)
box('Terminal emblem',-1.02,.222,header_z+.029,.46,.025,.278,gold,.039,0)
box('Terminal display',-1.02,.24,header_z+.029,.378,.014,.195,plate,.018,0)
for side in (-1,1):
    stroke=box('Prompt',-1.12,.253,header_z+.029+side*.025,.077,.014,.033,gold,bevel=0)
    stroke.rotation_euler.y=side*.67
box('Cursor',-.985,.253,header_z-.011,.104,.014,.03,gold,bevel=0)
box('Terminal stand',-1.02,.222,header_z-.134,.093,.025,.055,gold,bevel=0)
box('Terminal foot',-1.02,.222,header_z-.168,.282,.025,.04,gold,.018,0)

# Export a single opaque vertex-coloured hull. The live glass is drawn in game.
deps=bpy.context.evaluated_depsgraph_get()
verts,faces,colors,normals=[],[],[],[]
for obj in list(scene.objects):
    source=obj.evaluated_get(deps)
    mesh=source.data
    offset=len(verts)
    verts.extend(source.matrix_world@v.co for v in mesh.vertices)
    rgb=mesh.materials[0].diffuse_color[:3]
    for f in mesh.polygons:
        n=(source.matrix_world.to_3x3().inverted().transposed()@f.normal).normalized()
        normals.append(n)
        colors.append(rgb)
        faces.append(tuple(offset+v for v in f.vertices))
mesh=bpy.data.meshes.new('Console baked colours')
mesh.from_pydata(verts,[],faces)
attr=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
# Short ambient occlusion rays baked into the corners, no game lights needed.
tree=BVHTree.FromPolygons(verts,faces)
directions=[Vector((math.cos(i*2.4)*math.sqrt(1-z*z), math.sin(i*2.4)*math.sqrt(1-z*z),z))
            for i in range(24) for z in [(i+.5)/12-1]]
for f,c,n in zip(mesh.polygons,colors,normals):
    light=.72+.27*n.z-.21*n.y-.08*n.x
    for i in f.loop_indices:
        p=verts[mesh.loops[i].vertex_index].lerp(f.center,.04)+n*.003
        shade=0
        for d in directions:
            if d.dot(n)<=0:continue
            hit=tree.ray_cast(p,d,.25)[3]
            if hit is not None:shade+=1-hit/.25
        value=light*max(.47,1-shade*.057)
        attr.data[i].color=tuple(min(1,v*value) for v in c)+(1,)
mesh.materials.append(paint('FFFFFF'))
console=bpy.data.objects.new('NavigationConsole',mesh)
scene.collection.objects.link(console)
bpy.ops.object.select_all(action='DESELECT')
console.select_set(True)
anchor=bpy.data.objects.new('Navigation_HeaderAnchor',None)
scene.collection.objects.link(anchor)
anchor.location=(.24,-.263,header_z)
anchor.empty_display_size=.09
anchor.select_set(True)
bpy.context.view_layer.objects.active=console
bpy.ops.export_scene.gltf(filepath=str(root/'public/assets/models/navigation.glb'),export_format='GLB',
    use_selection=True,export_vertex_color='ACTIVE',export_normals=False,export_cameras=False,export_animations=False)
bpy.data.objects.remove(console,do_unlink=True)
# Preview lettering belongs to the editable scene only.
font_path=Path('C:/Windows/Fonts/arialbd.ttf')
font=bpy.data.fonts.load(str(font_path)) if font_path.exists() else None
for text,size,h in [('БОРТОВОЙ',.31,.136),('КОМПЬЮТЕР',.225,-.155)]:
    glyph=bpy.data.curves.new(text,'FONT')
    glyph.body=text
    if font:
        glyph.font=font
    glyph.size=size
    glyph.align_x=glyph.align_y='CENTER'
    glyph.materials.append(paint('FFF1DF'))
    label=bpy.data.objects.new(text,glyph)
    scene.collection.objects.link(label)
    label.parent=anchor
    label.rotation_euler.x=math.pi/2
    label.location.z=h

# Pack a sample of the actual in-game texture in the editable file only.
glass=bpy.data.meshes.new('Current orbit')
glass.from_pydata([(x,-.657,2.035+z) for x,z in [(-1.56,-.78),(1.56,-.78),(1.56,.78),(-1.56,.78)]],[],[(0,1,2,3)])
uv=glass.uv_layers.new()
for i,xy in enumerate([(0,0),(1,0),(1,1),(0,1)]):
    uv.data[i].uv=xy
screen=bpy.data.objects.new('Navigation display',glass)
scene.collection.objects.link(screen)
display=paint('FFFFFF').copy()
display.name='Current orbit • gameplay sample'
glass.materials.append(display)
pic=display.node_tree.nodes.new('ShaderNodeTexImage')
pic.image=bpy.data.images.load(str(root/'art/models/Navigation_Screen.png'))
pic.image.pack()
bsdf=next(n for n in display.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
pic.location=(bsdf.location.x-350,bsdf.location.y)
for slot in ['Base Color','Emission Color']:
    display.node_tree.links.new(pic.outputs['Color'],bsdf.inputs[slot])
bsdf.inputs['Emission Strength'].default_value=.8
display.node_tree.nodes.active=pic
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type=='VIEW_3D':
        v=area.spaces.active
        v.shading.color_type='TEXTURE'
        v.overlay.show_overlays=False
        v.region_3d.view_rotation=Vector((0,1,-.16)).to_track_quat('-Z','Y')
        v.region_3d.view_distance=8.5
        v.region_3d.view_location=(0,0,1.8)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'art/models/Navigation_Console.blend'),compress=True)
