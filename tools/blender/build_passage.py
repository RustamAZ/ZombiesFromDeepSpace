"""blender -b --factory-startup --python-exit-code 1 -P tools/blender/build_passage.py"""
from pathlib import Path
from tempfile import TemporaryDirectory
import bpy
import numpy as np
from mathutils import Matrix, Vector

assert bpy.app.background
ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art/models'


def scene(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    s = bpy.context.scene
    s.name = name
    s.render.engine = 'CYCLES'
    s.cycles.samples = 12
    s.cycles.max_bounces = 3
    s.cycles.use_denoising = True
    s.render.resolution_percentage = 100
    s.render.image_settings.color_mode = 'RGB'
    s.render.dither_intensity = 0
    s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('Deck ambient')
    s.world.color = (.30, .32, .42)
    camera = bpy.data.cameras.new('Passage camera')
    s.camera = bpy.data.objects.new(camera.name, camera)
    s.collection.objects.link(s.camera)
    s.camera.location = (.38, 3.65, 1.65)
    s.camera.rotation_euler = (Vector((-.15, -1, 1.48))-s.camera.location).to_track_quat('-Z','Y').to_euler()
    camera.lens = 21
    s.render.resolution_x, s.render.resolution_y = 1200, 675
    return s


def paint(name, rgb, glow=0):
    color = tuple((v/255.)**2.2 for v in bytes.fromhex(rgb)) + (1.,)
    m = bpy.data.materials.new(name)
    m.diffuse_color = color
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = color
    bs.inputs['Roughness'].default_value = .54
    bs.inputs['Specular IOR Level'].default_value = .18
    if glow:
        bs.inputs['Emission Color'].default_value = color
        bs.inputs['Emission Strength'].default_value = glow
    return m


def axes(origin, u, v):
    u, v = Vector(u), Vector(v)
    matrix = Matrix((u, v, u.cross(v))).transposed().to_4x4()
    matrix.translation = origin
    return matrix


# Coordinates on a panel are in metres, with positive depth pointing into the tunnel.
deck = axes((0,0,0), (1,0,0), (0,1,0))
roof = axes((0,0,3), (-1,0,0), (0,1,0))
wall = axes((2.1,0,0), (0,0,1), (0,1,0))
opposite = axes((-2.1,0,0), (0,0,1), (0,-1,0))


def outline(x,y,w,h,cut):
    a,b,c,d = x-w/2,x+w/2,y-h/2,y+h/2
    r = min(cut,w*.48,h*.48)
    if not r:
        return [(a,c),(b,c),(b,d),(a,d)]
    return [(a+r,c),(b-r,c),(b,c+r),(b,d-r),(b-r,d),(a+r,d),(a,d-r),(a,c+r)]


def mesh(name, parent, verts, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    parent.objects.link(obj)
    return obj


def plate(name, material, x,y,w,h,top,cut=.04,bevel=.009,depth=.04,shape=None):
    points = shape or outline(x,y,w,h,cut)
    n = len(points)
    verts = [plane @ Vector((a,b,z)) for z in (top-depth,top) for a,b in points]
    faces = [list(reversed(range(n))),list(range(n,n*2))]
    for i in range(n):
        j = (i+1)%n
        faces.append((i,j,j+n,i+n))
    obj = mesh(name, group, verts, faces, material)
    if bevel:
        mod = obj.modifiers.new('Rolled edge', 'BEVEL')
        mod.width = min(bevel,depth*.45)
        mod.segments = 3
        mod.harden_normals = True
    return obj


def group_for(name, matrix):
    global plane, group
    plane = matrix
    group = bpy.data.collections.new(name)
    high.collection.children.link(group)
    return group


high = scene('Link • High')
high.view_settings.exposure = -1.32
navy = paint('Petrol blue','214754')
teal = paint('Turquoise enamel','338889')
edge = paint('Seafoam','63BABC')
ivory = paint('Porcelain','F1CFC0')
cream = paint('Warm white','FFE4CC')
clay = paint('Gasket','B99691')
slate = paint('Titanium','51546A')
dark = paint('Graphite','292A41')
black = paint('Recess','161B2B')
orange = paint('Saffron','FF8621')
gold = paint('Safety paint','FFBC3A')
cyan = paint('Ice strip','31E8FF',3.3)
warm = paint('Skylight','FFDF99',3.1)
amber = paint('Guide light','FFA12D',2.9)
signal = paint('Signal • peace','32FFA8',1.25)
lilac = paint('Lilac deck','847792')
border = paint('Deck shoulder','777589')


def bolts(x,y,w,h,z):
    for i in (-1,1):
        for j in (-1,1):
            plate('Fastener',slate,x+i*w/2,y+j*h/2,.045,.045,z,.014,.004,.012)


def slits(x,y,z,count):
    plate('Intake frame',slate,x,y,.245,.62,z,.056)
    for i in range(count):
        u = x+(i-(count-1)*.5)*.064
        plate('Intake',black,u,y,.036,.48,z+.006,.016,.004,.012)
        plate('Lip',navy,u-.017,y,.008,.45,z+.007,0,.001,.008)


# Three pressure panels, with a continuous light rail at hand height.
right = group_for('Starboard', wall)
plate('Pressure liner',navy,1.5,0,3.01,5.01,0,0,0,.1)
for y in (-1.68,0,1.68):
    mid = y == 0
    plate('Kick plate',dark,.09,y,.18,1.66,.018,0)
    plate('Lower fairing',teal,.46,y,.594,1.666,.044,.055,.014,.064)
    plate('Kick inset',navy,.48,y,.35,1.36,.055,.08)
    slits(.48,y,.074,3)
    for sign in (-1,1):
        plate('Skid',edge,.47,y+sign*.492,.052,.214,.062,.015)
    plate('Lower gasket',clay,.876,y,.24,1.665,.054,.03)
    plate('Trim',ivory,.87,y,.167,1.66,.063,.026)
    plate('Bumper',dark,1.067,y,.232,1.663,.075,.025,.014,.078)
    plate('Rail diffuser',teal,1.068,y,.144,1.33,.091)
    plate('Rail light',cyan,1.068,y,.066,1.18,.098)
    plate('Wall panel',ivory,1.762,y,1.148,1.666,.04,.055,.015,.057)
    plate('Wall trim',clay,1.37,y,.023,1.25,.042,.01,.003)
    bolts(1.777,y,.895,1.39,.047)
    if mid:
        plate('Hatch seam',clay,1.815,0,.69,1.063,.044,.108)
        plate('Maintenance hatch',cream,1.815,0,.65,1.024,.059,.096)
        bolts(1.815,0,.44,.792,.064)
        slits(1.82,0,.069,3)
    else:
        for i in (-1,0,1):
            v = y+i*.116
            plate('Hull stencil',clay,0,0,0,0,.043,bevel=.001,
                  shape=[(2,v-.087),(2.14,v-.005),(2.14,v+.067),(2,v-.015)])
    plate('Header band',teal,2.526,y,.362,1.66,.042,.035)
    plate('Amber piping',orange,2.375,y,.056,1.66,.054,.015)
    plate('Cable run',dark,2.853,y,.292,1.66,.082,.026,.016,.10)
    plate('Cable lid',slate,2.84,y,.158,1.30,.096)
    for sign in (-1,1):
        plate('Lock',navy,2.82,y+sign*.5,.204,.137,.106)
for y in (-.84,.84):
    plate('Rib',navy,1.5,y,3,.196,.1,.036,.018,.115)
    plate('Rib shield',ivory,1.553,y,1.84,.165,.111,.023)
    for u in (.682,2.433):
        plate('Lock ring',orange,u,y,.136,.207,.126,.024)
    plate('Beacon frame',dark,1.637,y,.762,.156,.13)
    plate('Reflector',orange,1.637,y,.69,.113,.141)
    plate('Marker',warm,1.637,y,.557,.074,.15)
    for u in (.365,2.722):
        plate('Strut',teal,u,y,.54,.236,.13,.048,.015,.064)

left = group_for('Port',opposite)
for obj in right.objects:
    twin = obj.copy()
    twin.matrix_world = opposite @ wall.inverted() @ obj.matrix_world
    left.objects.link(twin)

bottom = group_for('Deck',deck)
plate('Underfloor',dark,0,0,4.21,5.01,-.012,0,0)
for i in range(4):
    y = (i-1.5)*1.25
    for x,w in ((-1.08,.87),(0,1.264),(1.08,.87)):
        plate('Anti-slip tile',lilac,x,y,w,1.238,0,.035,.01)
        bolts(x,y,w-.14,1.1,.003)
    for s in (-1,1):
        plate('Shoulder',border,s*1.904,y,.409,1.239,0,.042)
        plate('Drain',slate,s*1.607,y,.16,1.236,-.002,.015)
        for j in range(13):
            plate('Drain slot',black,s*1.607,y+.091*(j-6),.089,.041,.002,.013,.004)
        for j in (-1,0,1):
            plate('Lane stripe',gold,s*1.313,y+j*.417,.089,.29,.003,.009,.002)
        plate('Floor lamp frame',dark,s*1.90,y,.148,.749,.009)
        plate('Floor lamp rim',orange,s*1.90,y,.091,.65,.014)
        plate('Floor lamp',amber,s*1.90,y,.056,.575,.016)
for y in (-.81,-.55,.55,.81):
    s = 1 if y>0 else -1
    shape = [(-.39,.055),(0,-.116),(.39,.055),(.39,.164),(0,0),(-.39,.164)]
    plate('Waymark',gold,0,0,0,0,.004,bevel=.002,shape=[(s*x,y+s*v) for x,v in shape])

top = group_for('Overhead',roof)
lamp_centers = (-1.68,0,1.68)
plate('Ceiling',navy,0,0,4.21,5.01,0,0,0,.1)
for y in lamp_centers:
    plate('Coffered lid',teal,0,y,2.65,1.648,.035,.134)
    plate('Light well',navy,0,y,2.29,1.132,.047,.18)
    for s in (-1,1):
        plate('Raceway',dark,s*1.536,y,.423,1.658,.046)
        for i in range(14):
            plate('Louver',slate,s*1.536,y+.098*(i-6.5),.329,.065,.064,.017)
        plate('Outer cladding',ivory,s*1.913,y,.336,1.647,.085,.051,.014,.10)
        plate('Edge stripe',orange,s*1.812,y,.033,1.55,.09)
    plate('Status case',dark,0,y,2.012,.548,.105,.119,.022,.09)
    plate('Status bezel',ivory,0,y,1.926,.457,.139,.088,.015,.074)
    plate('Status gasket',dark,0,y,1.784,.339,.213,.062,.015,.11)
for y in (-.84,.84):
    plate('Transom',navy,0,y,4.20,.19,.102,.018,.015,.115)
    plate('Transom trim',edge,0,y,2.758,.095,.113,.027)


def signal_panels(material, bevel):
    return [plate('Lens',material,x,y,w,.285,.236,.036,bevel,.038)
            for y in lamp_centers for x,w in ((0,1.24),(-.742,.142),(.742,.142))]


led = group_for('Dynamic signal',roof)
signal_panels(signal,.01)

for y in lamp_centers:
    light = bpy.data.lights.new('Soft box','AREA')
    light.energy = 60
    light.shape = 'RECTANGLE'
    light.size, light.size_y = 2.5,1.2
    light.color = (1,.86,.75)
    obj = bpy.data.objects.new(light.name,light)
    high.collection.objects.link(obj)
    obj.location = (0,y,2.66)
for y in (-2.85,2.85):
    light = bpy.data.lights.new('Entrance spill','AREA')
    light.size,light.energy = 3,145
    obj = bpy.data.objects.new(light.name,light)
    high.collection.objects.link(obj)
    obj.location = (0,y,1.44)
    obj.rotation_euler = Vector((0,-y,.4)).to_track_quat('-Z','Y').to_euler()

bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Passage_High.blend'),compress=True)

# Bake the three elevations with the rest of the tunnel still casting shadows.
# The port side shares the starboard tile. Leave the live signal out of the bake.
led.hide_render = True
atlas = np.zeros((1024,2048,4),'f')
tiles = {}
high.camera.data.type = 'ORTHO'
high.render.use_persistent_data = True
with TemporaryDirectory() as folder:
    for label,objects,basis,mid,pixels,start in [
        ('Deck',bottom,deck,0,740,10),('Wall',right,wall,1.5,528,760),('Roof',top,roof,0,740,1298)
    ]:
        for obj in high.objects:
            if obj.type=='MESH':
                obj.visible_camera = objects in obj.users_collection
        camera = basis.copy()
        camera.translation = basis @ Vector((mid,0,4))
        high.camera.matrix_world = camera
        high.camera.data.ortho_scale = 5
        high.render.resolution_x, high.render.resolution_y = pixels,880
        high.render.filepath = str(Path(folder)/(label+'.png'))
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(high.render.filepath)
        im.colorspace_settings.name = 'Non-Color'
        rgb = np.empty((880,pixels,4),'f')
        im.pixels.foreach_get(rgb.ravel())
        # Bake a short halo from the emissive strips so mobile needs no bloom pass.
        glow = np.clip((rgb[:,:,:3].max(axis=2,keepdims=True)-.96)*25,0,1)*rgb[:,:,:3]
        for radius in (1,2,4,8,16):
            for axis in (0,1):
                glow = (2*glow+np.roll(glow,radius,axis)+np.roll(glow,-radius,axis))*.25
            rgb[:,:,:3] += glow*.088
        rgb[:,:,:3] = np.minimum(rgb[:,:,:3],1)
        atlas[:,start-5:start+pixels+5] = np.pad(rgb,((72,72),(5,5),(0,0)),mode='edge')
        tiles[label] = (start+pixels/2,mid)

mobile = scene('Link • Mobile')
tex = bpy.data.images.new('Passage atlas',2048,1024,alpha=False)
tex.colorspace_settings.name = 'Non-Color'
tex.pixels.foreach_set(atlas.ravel())
tex.pack()
tex.colorspace_settings.name = 'sRGB'
bake = bpy.data.materials.new('Link • baked enamel')
bake.use_nodes = True
nodes = bake.node_tree.nodes
nodes.clear()
img = nodes.new('ShaderNodeTexImage')
img.image = tex
img.location = (-320,0)
bake.node_tree.links.new(img.outputs[0],nodes.new('ShaderNodeOutputMaterial').inputs[0])
bake.use_backface_culling = True


def surface(name,panels):
    vertices, uv, faces = [],[],[]
    for label,basis,profile,bands in panels:
        origin,mid = tiles[label]
        for j,(y,dy) in enumerate(bands):
            for i,(x,dx) in enumerate(profile):
                if i and j:
                    n,k = len(vertices),len(profile)
                    faces.append((n-k-1,n-k,n,n-1))
                # Flatten the last 38 cm to clear the sliding door pockets.
                depth = 0 if abs(y)>=2.12 else dx+dy
                vertices.append(basis@Vector((x,y,depth)))
                uv.append(((origin+(x-mid)*176)/2048,(512+y*176)/1024))
    obj = mesh(name,mobile.collection,vertices,faces,bake)
    data = obj.data
    layer = data.uv_layers.new()
    for loop in data.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]
    return obj


def combine(parts,name):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = name


ends = [(-2.5,0),(2.5,0)]
surface('PassageDeck',[('Deck',deck,[(-2.1,0),(2.1,0)],ends)])
ribs = [(-2.5,0),(-2.12,0),(-1.97,.024)]
for y in (-.84,.84):
    ribs.extend([(y-.12,.024),(y-.078,.092),(y+.078,.092),(y+.12,.024)])
ribs.extend([(1.97,.024),(2.12,0),(2.5,0)])
profile = [(0,0),(.17,.016),(.74,.016),(.98,.032),(1.17,.032),(1.21,0),
           (2.65,0),(2.75,.045),(3,.045)]
ceiling = [(-2.1,0),(-1.85,.039),(-1.72,0),(1.72,0),(1.85,.039),(2.1,0)]
shell = surface('PassageShell',[('Wall',wall,profile,ribs),('Wall',opposite,profile,ribs),
                                ('Roof',roof,ceiling,ribs)])
group,plane = mobile.collection,roof
cases = []
for y in lamp_centers:
    case = plate('Bezel',bake,0,y,1.784,.339,.213,.062,0,.197)
    # Sample the dark backing already baked into the ceiling tile.
    for loop in case.data.uv_layers.new().data:
        loop.uv = (tiles['Roof'][0]/2048,(512+y*176)/1024)
    cases.append(case)
combine([shell,*cases],'PassageShell')
combine(signal_panels(paint('Signal','36FFD0',1),0),'PassageBeacon')
bpy.ops.wm.save_as_mainfile(filepath=str(ART/'Passage_Mobile.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/models/passage.glb'),export_format='GLB',
                          export_image_format='JPEG',export_jpeg_quality=96,
                          export_cameras=False,export_lights=False,export_yup=True)
