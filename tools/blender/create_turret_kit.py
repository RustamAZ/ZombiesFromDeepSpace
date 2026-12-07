"""Build the editable Mk.1 package. The game mesh is exported from Reactor_Room_Mobile.blend."""
import math
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
SIZE = .75
PALETTE = {
    'Shell': ('F4D8C4', 0), 'Cream': ('FFE8D1', 0), 'Teal': ('168C92', 0),
    'Cap': ('25A8A6', 0), 'Seal': ('223949', 0), 'Slate': ('536079', 0),
    'Glass': ('103B4C', 0), 'Orange': ('FF941C', 0), 'Amber': ('FFDD69', 1),
    'Cyan': ('5CF4FC', 1), 'Steel': ('8892A1', 0)
}

def linear(value):
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4

def rgb(key):
    return tuple(linear(int(PALETTE[key][0][i:i+2],16)/255) for i in (0,2,4)) + (1.,)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
asset = bpy.data.collections.new('Turret_Kit_Mk1')
scene.collection.children.link(asset)
materials = {}
for key, (_, emission) in PALETTE.items():
    m = bpy.data.materials.new('Kit Mk.1 • ' + key)
    m.diffuse_color = rgb(key)
    shader = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED') if m.node_tree else None
    if shader is None:
        m.use_nodes=True
        shader=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = rgb(key)
    shader.inputs['Roughness'].default_value = .65
    shader.inputs['Emission Color'].default_value = rgb(key)
    shader.inputs['Emission Strength'].default_value = emission
    materials[key]=m

def solid(name, vertices, faces, color, bevel=0):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(c*SIZE for c in v) for v in vertices], [], faces)
    mesh.update()
    obj=bpy.data.objects.new(name, mesh)
    asset.objects.link(obj);mesh.materials.append(materials[color])
    if bevel:
        mod=obj.modifiers.new('Machined edges','BEVEL')
        mod.width=bevel*SIZE;mod.segments=1
        mod=obj.modifiers.new('Face normals','WEIGHTED_NORMAL')
        mod.keep_sharp=True;mod.weight=50
    return obj

def box(name,center,dimensions,color,bevel=.01):
    x,y,z=center; w,d,h=[v/2 for v in dimensions]
    limits=[(x-w,y-d),(x+w,y-d),(x+w,y+d),(x-w,y+d)]
    vs=[(a,b,c) for c in (z-h,z+h) for a,b in limits]
    return solid(name,vs,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)],color,bevel)

def octagon(x,z,w,h,cut):
    a=x-w/2;b=x+w/2;c=z-h/2;d=z+h/2
    return [(a+cut,c),(b-cut,c),(b,c+cut),(b,d-cut),(b-cut,d),(a+cut,d),(a,d-cut),(a,c+cut)]

# u,v lie in the detail face; positive depth is outward.
def xyz(side,u,v,depth):
    return {'front':(u,-depth,v),'right':(depth,u,v),'left':(-depth,-u,v),
            'back':(-u,depth,v),'top':(u,v,depth)}[side]

def plate(name,shape,depth,thickness,color,side='front',bevel=.002):
    n=len(shape)
    vs=[xyz(side,u,v,t) for t in (depth-thickness,depth) for u,v in shape]
    fs=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    fs += [(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    return solid(name,vs,fs,color,bevel)

def frame(name,outer,inner,base,top,color,side='front',bevel=.003):
    n=len(outer);vs=[xyz(side,u,v,t) for loop,t in ((outer,base),(outer,top),(inner,top),(inner,base)) for u,v in loop]
    fs=[]
    for k in range(4):
        q=(k+1)%4
        for i in range(n):
            j=(i+1)%n;fs.append((k*n+i,k*n+j,q*n+j,q*n+i))
    return solid(name,vs,fs,color,bevel)

def badge(name,x,z,w,h,depth,color,side='front',cut=.012,t=.007):
    return plate(name,octagon(x,z,w,h,min(cut,w*.23,h*.23)),depth,t,color,side)

def disc(name,x,z,r,depth,color,side='front'):
    return plate(name,[(x+r*math.cos(i*math.tau/12),z+r*math.sin(i*math.tau/12)) for i in range(12)],depth,.005,color,side,.0008)

box('Pressure case',(0,0,-.043),(.934,.926,.795),'Shell',.060)
box('Lower rub rail',(0,0,-.410),(.934,.928,.095),'Slate',.026)
box('Lid gasket',(0,0,.304),(.940,.936,.035),'Seal',.014)
box('Lid',(0,0,.373),(.949,.944,.115),'Cream',.036)
for sx in (-1,1):
    for sy in (-1,1):
        for sz in (-1,1):
            box('Corner guard',(.388*sx,.388*sy,.375*sz),(.211,.209,.222),'Teal',.044)
            disc('Captive stud',sx*.402,sz*.374,.019,.495,'Seal','front' if sy<0 else 'back')
            disc('Stud face',sx*.402,sz*.374,.012,.497,'Cap','front' if sy<0 else 'back')
outer=octagon(0,.004,.637,.452,.072); inner=octagon(0,.004,.529,.351,.052)
frame('Instrument hood',outer,inner,.456,.484,'Cream')
frame('Gasket',inner,octagon(0,.004,.496,.322,.044),.462,.482,'Slate')
plate('Dark display',octagon(0,.004,.515,.335,.047),.474,.017,'Glass')
for sx in (-1,1):
    for sz in (-1,1):
        x=sx*.194; z=.004+sz*.116
        poly=[(x,z-sz*.040),(x,z-sz*.010),(x-sx*.013,z+sz*.004),(x-sx*.049,z+sz*.004),
              (x-sx*.049,z+sz*.014),(x-sx*.009,z+sz*.014),(x+sx*.012,z-sz*.006),(x+sx*.012,z-sz*.040)]
        if sx*sz>0:poly.reverse()
        plate('Display reticle',poly,.476,.002,'Cyan',bevel=0)
badge('Gun housing',-.01,.034,.159,.071,.477,'Cyan',cut=.011)
badge('Muzzle',.100,.040,.052,.040,.477,'Cyan',cut=.006)
disc('Pivot bezel',-.015,.035,.022,.480,'Glass')
disc('Pivot pin',-.015,.035,.011,.482,'Cyan')
plate('Pedestal neck',[(-.038,-.034),(.014,-.034),(.014,-.008),(-.023,-.008)],.477,.003,'Cyan')
plate('Turret footing',[(-.106,-.079),(.067,-.079),(.051,-.047),(-.086,-.047)],.477,.003,'Cyan')
for x in (-.375,.375):
    badge('Lamp well',x,0,.074,.228,.474,'Orange',cut=.026,t=.019)
    badge('Amber lamp',x,0,.046,.177,.479,'Amber',cut=.018)
badge('Bottom vent rim',0,-.289,.381,.093,.475,'Steel')
badge('Vent shadow',0,-.289,.344,.061,.480,'Seal')
badge('Vent bridge',0,-.289,.310,.010,.482,'Slate',cut=.002,t=.002)
badge('Toe lamp',0,-.414,.301,.030,.473,'Cyan',cut=.009,t=.011)
for side in ('right','left'):
    badge('Inset side band',0,.002,.784,.122,.471,'Teal',side,t=.012)
    for i in (-1,0,1):
        a=i*.079-.04
        poly=[(a-.035,-.035),(a-.001,-.035),(a+.048,.038),(a+.013,.038)]
        plate('Status slash',poly,.474,.003,'Cyan',side,.001)
    badge('Service plate',.065,.215,.30,.110,.469,'Cream',side,cut=.022)
    for x in (-.054,.184):disc('Fastener',x,.218,.008,.474,'Slate',side)
    for z in (-.18,-.239,-.298):
        badge('Cooling slot',.05,z,.322,.030,.473,'Seal',side,cut=.012)
frame('Lift grip',octagon(0,.045,.448,.239,.043),octagon(0,.045,.301,.112,.023),.424,.449,'Shell','top')
plate('Inset grip',octagon(0,.045,.309,.119,.022),.432,.005,'Slate','top')
box('Latch spine',(0,-.384,.436),(.259,.207,.045),'Orange',.015)
badge('Clasp shadow',0,.346,.273,.142,.484,'Seal',t=.024)
badge('Clasp',0,.354,.254,.137,.496,'Orange',cut=.033,t=.033)
plate('Release arrow',[(-.055,.380),(0,.324),(.055,.380)],.499,.003,'Amber',bevel=.001)
frame('Rear hatch frame',octagon(0,-.02,.654,.412,.043),octagon(0,-.02,.605,.365,.034),.457,.471,'Slate','back')
badge('Rear hatch',0,-.02,.603,.362,.472,'Shell','back',cut=.033,t=.013)
for x in (-.257,.257):
    for z in (-.15,.109):
        disc('Hatch screw',x,z,.011,.476,'Slate','back')
for x in (-.25,.25):badge('Hinge knuckle',x,.301,.128,.055,.480,'Teal','back')
asset.asset_mark()
asset.asset_data.description='Portable 0.75 m turret construction kit. The display faces local -Y.'

# Give the editable source an initial three-quarter inspection view.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.region_3d.view_rotation=Vector((.75,-1.55,.74)).to_track_quat('Z','Y')
            space.region_3d.view_distance=1.94;space.region_3d.view_location=(0,0,0)
            space.shading.color_type='MATERIAL';space.overlay.show_overlays=False
scene.unit_settings.system='METRIC'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/models/Turret_Kit_Mk1.blend'),compress=True)
