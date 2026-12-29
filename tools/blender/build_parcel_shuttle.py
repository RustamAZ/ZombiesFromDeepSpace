"""High-detail parcel shuttle and a docking take in Reactor_Room_High.blend.

Run via Blender on the high reactor scene. --preview renders stills without saving.
The visitor's origin is the centre of its door sill, +Y points into the cabin.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BASE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BASE / 'tools/blender'))
from ammo_storage_mesh import Panels, clipped, xy, section as yz, transverse as xz

scene = bpy.context.scene
slot = bpy.data.objects['Sector 01 • cargo airlock']
socket = bpy.data.objects['Cargo_Dock']
dock = slot.matrix_world @ socket.matrix_local.translation
assert (dock - Vector((0, 14.36, 0))).length < .001
args = sys.argv[sys.argv.index('--')+1:] if bpy.app.background and '--' in sys.argv else []
prefix = 'Courier • '
for c in list(bpy.data.collections):
    if c.get('courier_generated'):
        for obj in list(c.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.collections.remove(c)
for m in list(scene.timeline_markers):
    if m.name.startswith(prefix):
        scene.timeline_markers.remove(m)


def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    c['courier_generated'] = True
    return c


ship = collection('06_Parcel_Shuttle_HP')
review = collection('Preview • delivery docking')
def empty(name, parent=None, pos=(0,0,0)):
    obj = bpy.data.objects.new(name, None)
    ship.objects.link(obj)
    obj.parent = parent
    obj.location = pos
    obj.empty_display_size = .13
    return obj


root = empty('Parcel_Shuttle_HP')
empty('Shuttle_Dock', root)
empty('Shuttle_Cargo', root, (0, 3.2, .039))
empty('Shuttle_Passenger', root, (1.39, 3.7, .021))
empty('Shuttle_Threshold', root, (0, .85, .021))


def paint(name, hexcode, metal=.16, emission=0):
    name = prefix+name
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    col = tuple((n/255)**2.2 for n in bytes.fromhex(hexcode)) + (1,)
    m.diffuse_color = col
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key, val in {'Base Color':col, 'Roughness':.36, 'Metallic':metal,
                     'Emission Color':col, 'Emission Strength':emission}.items():
        bs.inputs[key].default_value = val
    return m


sun = paint('saffron lacquer','FFBC14')
light = paint('lemon highlights','FFDD42')
ochre = paint('ochre skirt','D8730B')
ivory = paint('almond enamel','FFE7C7')
steel = paint('nickel','8794A5',.55)
navy = paint('navy ceramic','273348')
slate = paint('deck','536078')
ink = paint('rubber','121B2A')
marine = paint('marine enamel','146D79')
glass = paint('cockpit blue','074266',.36,.18)
glint = paint('canopy reflection','1C83A2',.26,.32)
cyan = paint('ion plasma','34E5FF',.06,3.8)
white = paint('headlights','C0FFFF',.08,5)
warm = paint('work lights','FFAF32',.04,3.5)
red = paint('port lights','FF4930',.09,2.4)


class Part(Panels):
    def __init__(self, label, bevel=.025):
        super().__init__(prefix+label,bevel)

    def box(self, plane, x, z, w, h, start, end, mat, cut=0):
        self.panel(plane,x-w/2,x+w/2,z-h/2,z+h/2,start,end,mat,cut)

    def tube(self, plane, x, z, r, a, b, mat, n=16):
        self.prism(plane,[(x+r*math.cos(i*math.tau/n),z+r*math.sin(i*math.tau/n))
                          for i in range(n)],a,b,mat)

    def loops(self, loops, mat, ring=False):
        if mat not in self.slots:
            self.slots.append(mat)
        n, start = len(loops[0]), len(self.vertices)
        for loop in loops:
            self.vertices.extend(loop)
        if not ring:
            self.faces.extend([tuple(range(start,start+n)),tuple(range(len(self.vertices)-n,len(self.vertices)))])
            self.colors.extend([self.slots.index(mat)]*2)
        for j in range(len(loops) if ring else len(loops)-1):
            a = start + j*n
            b = start + ((j+1)%len(loops))*n
            for i in range(n):
                k = (i+1)%n
                self.faces.append((a+i,a+k,b+k,b+i))
                self.colors.append(self.slots.index(mat))

    def trim(self, plane, x, z, w, h, cut, t, a, b, mat):
        self.loops([[plane(u,v,d) for u,v in clipped(x-w/2+s,x+w/2-s,z-h/2+s,z+h/2-s,cut-s*.55)]
                    for d,s in ((a,0),(a,t),(b,t),(b,0))],mat,True)

    def hull(self, profiles, mat):
        self.loops([[(x,y,z) for y,z in clipped(lo,5.6-lo,bot,top,cut)]
                    for x,lo,bot,top,cut in profiles],mat)

    def mount(self, parent=root):
        obj = self.finish(ship)
        obj.parent = parent
        return obj


def parcel(part, x, z, r, y, side=-1):
    for pts,mat in [([(-.94,.5),(0,1.02),(.94,.5),(0,.03)],light),
                    ([(-.96,.36),(-.07,-.09),(-.07,-1.05),(-.96,-.54)],ivory),
                    ([(.96,.36),(.07,-.09),(.07,-1.05),(.96,-.54)],sun)]:
        part.prism(xz,[(x+u*r,z+v*r) for u,v in pts],y,y+side*.032,mat)


# The short sloped nose and split wraparound canopy sit outside the hold.
nose = Part('01 | flight deck',.059)
nose.hull([(-7.23,1.47,.56,1.47,.25),(-6.48,.93,.04,1.89,.44),
           (-4.2,.39,-.23,2.02,.52),(-3.04,.39,-.23,2.04,.53)],sun)
nose.hull([(-6.88,1.28,.39,.68,.11),(-6.27,1.02,-.17,.54,.22),
           (-4.16,.5,-.35,.43,.27),(-3.05,.5,-.35,.43,.27)],navy)
nose.hull([(-6.59,1.196,1.58,1.92,.109),(-4.83,.59,1.82,3.55,.29),
           (-3.81,.59,1.82,3.55,.29)],ink)
nose.hull([(-6.55,1.147,1.76,1.94,.067),(-4.81,.55,1.934,3.49,.253),
           (-4.35,.55,1.934,3.49,.253)],glass)
nose.hull([(-4.99,.64,3.32,3.57,.087),(-4.56,.48,3.29,3.78,.16),
           (-3.15,.42,3.29,3.78,.16)],light)
nose.hull([(-4.4,.455,1.78,3.52,.26),(-4.03,.39,1.71,3.61,.33),
           (-3.1,.39,1.71,3.61,.33)],sun)
nose.hull([(-7.4,1.44,.58,1.39,.237),(-7.18,1.39,.54,1.46,.24)],navy)
nose.mount()
n = Part('01 | canopy bars and running lights',.016)
n.prism(yz,[(2.68,1.885),(2.92,1.885),(2.92,2.06),(2.68,2.06)],-6.64,-6.49,navy)
n.prism(xz,[(-6.7,1.89),(-6.55,1.83),(-4.76,3.465),(-4.9,3.57)],2.725,2.875,navy)
for k in (-1,1):
    y = 2.8+k*.859
    n.box(yz,y,1.025,.727,.404,-7.42,-7.51,steel,.10)
    n.box(yz,y,1.025,.62,.304,-7.51,-7.535,ink,.065)
    n.box(yz,y,1.025,.481,.21,-7.534,-7.56,white,.049)
    # Highlight stripes follow the windshield rake.
    for dx,w in ((0,.19),(.31,.061)):
        n.prism(xz,[(-6.07+dx,2.357+dx*.891),(-6.07+dx+w,2.357+(dx+w)*.891),
                    (-6.07+dx+w,2.37+(dx+w)*.891),(-6.07+dx,2.37+dx*.891)],
                    2.8+k*.19,2.8+k*1.467,glint)
    side = lambda d: 2.8+k*(d-.092)
    n.box(xz,-3.762,2.72,.929,1.014,side(2.4),side(2.49),navy,.134)
    for j in range(3):
        n.box(xz,-3.762,2.49+j*.23,.66,.109,side(2.49),side(2.51),steel,.031)

for j in range(5):
    n.box(yz,2.4+j*.2,1.01,.087,.374,-7.406,-7.443,ink,.026)
# Outboard runners with a double painted band.
for k in (-1,1):
    y = 2.8+k*1.35
    n.box(xy,-5.476,y,1.923,.462,-.293,-.108,ink,.117)
    n.tube(xy,-5.966,y,.254,-.348,-.201,steel)
    n.tube(xy,-5.966,y,.178,-.364,-.347,cyan)
    def cheek(u,v,d):
        return u, 2.8+k*(1.87+(u+6.48)*.54/2.28+d), v
    for x,w in ((-6.279,.13),(-6.035,.194)):
        n.box(cheek,x,1.003,w,.881,-.073,.022,ivory,.027)
    n.box(cheek,-4.961,1.046,1.636,.662,-.093,.079,ochre,.123)
    n.box(cheek,-4.961,1.046,1.515,.527,.068,.106,navy,.093)
    for j in range(3):
        n.box(cheek,-5.398+j*.401,1.046,.23,.232,.093,.132,cyan,.047)
n.mount()

# Central pressure hull. No solid boxes across the walking volume.
body = Part('02 | shell',.04)
body.box(xy,0,2.89,6.42,5.42,-.49,-.061,navy,.41)
body.box(xy,0,2.88,6.51,5.38,3.55,4.118,sun,.385)
body.box(xy,0,2.84,5.71,4.55,4.095,4.21,light,.36)
body.box(xy,0,2.84,4.81,3.81,4.2,4.274,ochre,.29)
body.box(xy,0,2.84,4.53,3.56,4.257,4.33,sun,.26)
body.box(xz,0,1.76,6.19,3.84,5.21,5.59,sun,.12)
for k in (-1,1):
    body.box(yz,2.97,1.76,4.78,3.87,k*2.822,k*3.189,ochre,.15)
    body.box(xz,k*2.711,1.77,1.465,3.83,.53,.769,navy)
    body.box(xz,k*3.05,1.75,2.16,3.85,.115,.195,sun,.08)
    body.box(xz,k*2.914,1.76,1.025,4.222,.088,.178,ochre,.137)
    body.box(xz,k*2.914,1.76,.963,3.955,.055,.091,sun,.138)
    body.box(xz,k*2.914,1.735,.58,2.16,.028,.061,navy,.097)
    for z in (1.1,1.72,2.34):
        body.box(xz,k*2.914,z,.345,.33,.017,.041,warm,.043)
    body.box(xy,k*2.716,2.81,.484,5.466,4.08,4.172,ivory,.062)
    body.box(xz,k*2.726,1.75,.41,4.39,5.492,5.646,ivory,.057)
    for j in range(4):
        body.box(xy,k*1.543,2.17+j*.433,.969,.209,4.298,4.38,navy,.075)
body.box(xz,0,3.754,4.765,.476,.152,.7,sun,.062)
body.box(xz,0,-.213,4.765,.423,.172,.72,navy)
body.box(xz,0,1.8,3.372,2.741,5.56,5.657,navy,.31)
parcel(body,0,1.8,.956,5.657,1)
body.mount()
port = Part('02 | docking collar',.016)
port.trim(xz,0,1.75,4.8,4.15,.51,.284,.039,.192,navy)
port.trim(xz,0,1.75,4.68,3.953,.49,.213,0,.041,ink)
port.trim(xz,0,1.75,4.455,3.762,.45,.042,.001,.005,cyan)
port.box(xz,0,3.94,1.676,.399,.115,.033,navy,.106)
port.box(xz,0,3.941,1.42,.185,.032,.011,warm,.08)
port.box(xy,0,.49,4.305,.98,-.085,.018,steel)
for k in (-1,1):
    port.box(xz,k*2.026,1.75,.087,3.5,.131,.197,ink)
    port.box(xz,k*2.038,1.76,.138,3.584,.049,.186,steel,.058)
    port.box(xz,k*2.035,1.755,.098,2.49,.033,.052,cyan,.043)
    port.box(xz,k*2.014,1.75,.084,3.5,.644,.82,ivory)
    for z in (.516,2.983):
        port.box(xz,k*2.254,z,.24,.355,.009,.071,steel,.045)
        port.tube(xz,k*2.254,z,.07,.004,.014,ink,6)
port.mount()

def key(obj,frame,prop,value,index=-1):
    if index<0:
        setattr(obj,prop,value)
    else:
        getattr(obj,prop)[index]=value
    obj.keyframe_insert(data_path=prop, index=index, frame=frame)


leaves = []
for k,tag in ((-1,'L'),(1,'R')):
    door = Part('03 | transfer door '+tag,.011)
    door.box(xz,k*1.013,1.762,2.022,3.448,.285,.363,navy,.016)
    door.box(xz,k*1.026,1.814,1.939,3.161,.26,.286,sun,.109)
    door.box(xz,k*1.026,1.822,1.83,2.642,.254,.268,ochre,.129)
    door.box(xz,k*1.026,1.822,1.738,2.563,.238,.256,light,.115)
    door.box(xz,k*1.022,1.818,1.191,1.154,.213,.241,navy,.208)
    for z in (.85,2.8):
        door.box(xz,k*1.022,z,1.14,.083,.216,.247,ochre,.038)
    for i in range(2):
        x=k*(.613+i*.396)
        door.prism(xz,[(x,1.461),(x+k*.206,1.461),(x+k*.546,1.818),
                       (x+k*.206,2.175),(x,2.175),(x+k*.312,1.818)],.207,.216,cyan)
    for i in range(5):
        x=k*(.07+i*.38)
        door.prism(xz,[(x,.062),(x+k*.203,.062),(x+k*.31,.225),(x+k*.107,.225)],.259,.286,sun)
    ob=door.mount()
    ob['destructible']=False
    leaves.append(ob)
    for f,amount in ((811,0),(837,1),(945,1),(967,0)):
        key(ob,f,'location',k*amount*2.045,0)

# Two nacelles, directional thrusters and a short swept vertical stabilizer.
aft=Part('04 | tail and keel',.039)
aft.hull([(3.12,.434,-.213,3.812,.451),(3.68,.37,-.169,3.766,.442),
          (4.72,.87,.199,3.198,.476)],navy)
aft.prism(xz,[(2.13,3.85),(2.81,4.627),(4.83,5.02),(4.108,3.19),(3.052,3.2)],2.58,3.02,sun)
aft.prism(xz,[(4.424,4.84),(4.81,4.921),(4.22,3.39),(3.93,3.5)],2.557,3.043,navy)
aft.box(xy,4.325,2.8,2.45,4.481,3.282,3.535,ochre,.181)
aft.box(xy,1.75,4.28,.564,.488,4.236,4.431,navy,.102)
aft.tube(xy,1.75,4.28,.06,4.41,5.133,steel,10)
aft.tube(xy,1.75,4.28,.098,5.075,5.248,red,10)
aft.mount()
for k,tag in ((-1,'port'),(1,'starboard')):
    pod=Part('04 | '+tag+' drive',.024)
    y = 2.8+k*1.503
    for a,b,r,mat in [(3.72,4.26,1.194,steel),(4.17,5.79,1.287,sun),
                      (4.34,4.631,1.319,ivory),(5.574,5.806,1.314,ochre),
                      (5.806,6.08,1.16,navy),(6.07,6.248,1.12,steel),
                      (6.241,6.416,1.064,ink),(6.407,6.552,.976,cyan),
                      (6.551,6.584,.824,white)]:
        pod.tube(yz,y,1.728,r,a,b,mat)
    for j in range(4):
        pod.box(xz,4.836+.174*j,1.735,.095,.768,y+k*1.221,y+k*1.311,navy,.032)
    pod.box(xz,3.817,1.823,.652,2.49,y+k*.997,y+k*1.218,light,.153)
    pod.box(xz,3.815,1.835,.385,1.39,y+k*1.191,y+k*1.258,ink,.089)
    pod.box(xz,3.815,1.835,.155,1.19,y+k*1.256,y+k*1.284,cyan,.053)
    pod.tube(xy,3.967,y,.534,-.598,.51,navy)
    pod.tube(xy,3.967,y,.437,-.642,-.565,cyan)
    pod.mount().location.x=.66

# Pressure cabin with wall recesses, service strips and a flat collection pad.
cabin=Part('05 | cargo hold lining',.018)
cabin.box(xy,0,2.933,5.706,4.759,-.149,.003,ink)
cabin.box(xy,0,2.927,5.745,4.804,3.431,3.569,navy)
for j in range(4):
    for i in range(5):
        cabin.box(xy,(i-2)*1.116,1.194+j*1.135,1.103,1.12,-.033,.02,slate,.028)
for k in (-1,1):
    cabin.box(yz,2.931,1.76,4.676,3.632,k*2.732,k*2.85,marine)
    cabin.box(yz,2.954,.196,4.659,.365,k*2.588,k*2.756,navy)
    for j in range(3):
        y=1.506+j*1.447
        cabin.box(yz,y,1.86,1.393,2.911,k*2.684,k*2.74,ivory,.097)
        cabin.box(yz,y,2.68,.93,.295,k*2.658,k*2.691,slate,.087)
        cabin.box(yz,y,2.68,.796,.132,k*2.645,k*2.666,cyan,.056)
        cabin.box(yz,y,.182,.867,.064,k*2.571,k*2.6,cyan,.029)
    cabin.prism(yz,[(.669,3.22),(.921,3.401),(5.166,3.401),(5.166,3.034),(.669,3.034)],
                k*2.322,k*2.789,navy)
    cabin.box(xy,k*2.113,2.981,.391,4.39,3.288,3.466,steel,.091)
    cabin.box(xy,k*2.113,2.981,.191,4.193,3.252,3.291,cyan,.069)
    for j in range(3):
        cabin.box(xy,k*1.657,1.126+j*.581,.065,.445,.019,.027,warm,.024)
for y in (1.365,2.821,4.277):
    cabin.box(xy,0,y,2.719,.721,3.291,3.45,slate,.11)
    cabin.box(xy,0,y,2.438,.512,3.252,3.302,ink,.122)
    cabin.box(xy,0,y,2.196,.363,3.235,3.256,ivory,.091)
    cabin.box(xy,0,y,1.969,.226,3.216,3.24,white,.069)
cabin.mount()
wall=Part('05 | cabin lockers',.019)
wall.box(xz,0,1.71,5.607,3.54,5.124,5.238,marine)
wall.box(xz,0,1.712,2.716,3.407,5.027,5.176,navy,.142)
wall.box(xz,0,1.741,2.517,3.045,4.968,5.041,ivory,.186)
wall.box(xz,0,1.246,2.525,.21,4.951,4.974,sun)
wall.box(xz,0,2.051,1.596,1.29,4.91,4.98,steel,.138)
wall.box(xz,0,2.051,1.49,1.172,4.893,4.923,ink,.134)
parcel(wall,0,2.054,.458,4.891)
wall.box(xz,0,2.994,1.627,.233,4.843,4.973,navy,.073)
wall.box(xz,0,2.994,1.384,.119,4.827,4.855,warm,.047)
for j in range(3):
    wall.box(xz,0,.574+j*.146,1.339,.068,4.941,4.969,slate,.03)
for k in (-1,1):
    x=k*1.988
    wall.box(xz,x,1.671,1.258,3.396,4.866,5.142,navy,.085)
    for z,h in ((.644,.979),(2.164,1.977)):
        wall.box(xz,x,z,1.12,h,4.798,4.876,sun,.075)
        wall.box(xz,x,z,1.016,h-.121,4.77,4.806,light,.061)
        wall.box(xz,x-k*.325,z,.181,.482,4.73,4.79,navy,.063)
        wall.box(xz,x-k*.325,z,.061,.291,4.698,4.739,steel,.026)
        for j in range(3):
            wall.box(xz,x+k*.119,z+h/2-.209-j*.095,.504,.05,4.756,4.777,ochre,.017)
    wall.box(xz,k*1.339,1.894,.144,2.474,4.693,4.923,marine,.059)
    wall.box(xz,k*1.339,1.891,.065,2.161,4.676,4.71,cyan,.026)
wall.mount()

pad=Part('06 | freight pad',.004)
pad.box(xy,0,3.2,2.44,2.16,.019,.03,ink,.348)
pad.box(xy,0,3.2,2.31,2.03,.03,.039,steel,.31)
pad.trim(xy,0,3.2,2.27,1.997,.288,.069,.039,.043,sun)
for k in (-1,1):
    for j in (-1,1):
        pad.box(xy,k*.894,3.2+j*.697,.187,.178,.038,.045,ink,.043)
        pad.tube(xy,k*.894,3.2+j*.697,.05,.045,.047,cyan,8)
    pad.box(xy,k*.363,3.2,.51,.063,.039,.042,ivory,.018)
pad.box(xy,0,3.2,.063,1.174,.039,.042,ivory,.018)
pad.mount()

fixtures=Part('07 | jump seat and safety rails',.026)
fixtures.box(yz,3.141,1.291,1.643,2.286,2.49,2.695,navy,.168)
fixtures.box(yz,3.141,1.377,1.299,1.214,2.32,2.512,marine,.105)
fixtures.box(yz,3.141,2.113,.796,.348,2.29,2.527,ochre,.082)
fixtures.box(xy,2.247,3.141,.895,1.424,.438,.625,ink,.075)
fixtures.box(xy,2.247,3.141,.911,1.359,.612,.807,marine,.111)
for k in (-1,1):
    y=3.141+k*.756
    fixtures.box(xy,2.247,y,.789,.148,.488,.948,navy,.042)
    fixtures.box(xy,2.247,y,.797,.163,.935,1.062,sun,.056)
    fixtures.tube(xy,2.439,3.141+k*.899,.051,.985,2.28,sun)
    for z in (1,2.266):
        fixtures.tube(yz,3.141+k*.899,z,.079,2.376,2.715,steel)
    fixtures.box(yz,3.141+k*.361,1.412,.123,1.246,2.285,2.349,navy,.04)
fixtures.mount()

# Fixed transit supplies at the side. The centre pad stays available for quest props.
for i,(y,z) in enumerate(((3.937,.021),(2.65,.021),(3.937,.973))):
    crate = Part('07 | strapped supply '+str(i+1),.012)
    x=-2.055
    crate.box(xy,x,y,1.156,1.125,z,z+.896,navy,.102)
    crate.box(xy,x,y,1.18,1.156,z+.087,z+.736,marine if i!=1 else ochre,.096)
    crate.box(xy,x,y,1.21,1.192,z+.754,z+.933,ivory,.118)
    for k in (-1,1):
        crate.box(xy,x+k*.359,y,.124,1.213,z,z+.951,slate,.016)
    crate.box(xz,x,z+.451,.478,.217,y-.622,y-.56,ink,.047)
    crate.box(xz,x,z+.451,.353,.108,y-.643,y-.622,steel,.031)
    crate.box(yz,y,z+.442,.655,.244,x+.579,x+.612,navy,.04)
    crate.box(yz,y,z+.442,.477,.076,x+.611,x+.62,cyan,.023)
    crate.mount()

# Dock in two stages. The final movement is perpendicular to the mating flange.
for f,offset in ((660,(23,20,3)),(708,(6,10,1.5)),
                 (751,(0,5,0)),(787,(0,0,0)),(991,(0,0,0)),
                 (1033,(0,7,0)),(1074,(-19,18,3)),(1102,(-46,34,6))):
    key(root,f,'location',dock+Vector(offset))
# Keep the original demonstration of the lift intact.
for name in ('Cargo_Lift_Window','Cargo_Lift_Upper'):
    obj=bpy.data.objects[name]
    for f,amount in ((804,0),(834,1),(950,1),(980,0)):
        key(obj,f,'location',amount*obj['travel_m'],2)

def aim(obj, point):
    obj.rotation_euler = (Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()


def area(name, pos, point, rgb, energy, size, parent=root):
    data=bpy.data.lights.new(prefix+name,'AREA')
    data.color,data.energy,data.shape,data.size=rgb,energy,'DISK',size
    obj=bpy.data.objects.new(prefix+name,data)
    (ship if parent else review).objects.link(obj)
    obj.parent=parent
    obj.location=pos
    aim(obj,point)


area('hold lighting',(0,2.8,3.141),(0,3.3,0),(1,.87,.693),135,3.2)
area('boarding lights',(0,1.01,2.814),(0,4.71,1.59),(.57,.84,1),80,2.6)
area('solar key',(-6,-5,10),(0,2,1),(1,.898,.73),1120,7)
area('sky bounce',(-9,6,5),(0,3,1),(.48,.74,1),980,6)
area('edge light',(4,8,7),(0,2,1),(.54,.89,1),1410,5)
area('earthshine',(3,-2,1),(1,3,1),(.7,.82,1),245,5)

# Removable exterior cladding on the ship-side sleeve, outside the transfer path.
bridge = Part('sleeve | exterior ribbing',.016)
for y in (12.27,13.153,14.039):
    bridge.box(xy,0,y,4.52,.149,3.66,3.762,steel,.028)
    for k in (-1,1):
        bridge.box(yz,y,1.74,.146,3.893,k*2.215,k*2.272,steel,.046)
for k in (-1,1):
    bridge.box(yz,13.164,1.738,2.044,.334,k*2.24,k*2.292,marine,.08)
    for y in (12.693,13.617):
        bridge.box(yz,y,1.74,.743,.113,k*2.29,k*2.309,cyan,.043)
bridge.finish(review)

# The old flat star card was in the middle of the visitor's hold.
stars = bpy.data.objects['Cargo • preview stars']
backdrop = bpy.data.objects['Airlock preview • space beyond chamber']
for prop in ('hide_render','hide_viewport'):
    key(backdrop,654,prop,False)
    key(backdrop,655,prop,True)
stars.scale=(4,4,4)
stars.location=(0,0,-5.1)
sky = Part('distant stars',0)
rng=random.Random(2431)
spark=bpy.data.materials['Cargo • starlight']
for _ in range(2150):
    a,b=rng.uniform(-math.pi,math.pi),rng.uniform(-1.51,1.51)
    x,y,z=58*math.cos(a)*math.cos(b),32+58*math.sin(a)*math.cos(b),58*math.sin(b)
    r=rng.uniform(.012,.053)
    sky.prism(xy,[(x-r,y),(x,y-r),(x+r,y),(x,y+r)],z-r,z+r,spark)
sky.finish(review)['previewOnly']=True


def camera(name,lens,shots):
    data=bpy.data.cameras.new(prefix+name)
    data.lens=lens
    obj=bpy.data.objects.new(data.name,data)
    review.objects.link(obj)
    for f,pos,look in shots:
        obj.location=pos
        aim(obj,look)
        obj.keyframe_insert(data_path='location',frame=f)
        obj.keyframe_insert(data_path='rotation_euler',frame=f)
    return obj


approach=camera('arrival',31,[
    (660,(12.7,20.84,8.52),(23,37,4.98)),
    (708,(-4.3,11.98,7.53),(6,27.1,3.4)),
    (751,(-14.6,11.86,8.18),(-.67,21.6,1.48)),
    (794,(-16.38,11.95,9.45),(-1.26,16.773,1.53))])
interior=bpy.data.objects['Interior • cargo hatch']
walk=camera('boarding',20,[
    (841,(1.45,5.17,2.36),(0,11,2.31)),
    (886,(.04,12.41,1.81),(0,18.48,1.626)),
    (915,(0,14.02,1.94),(0,18.48,1.441)),
    (941,(0,14.02,1.94),(0,18.48,1.441))])
exit_cam=camera('departure',30,[
    (984,(16.1,-2.14,7.26),(.88,2.52,1.28)),
    (1033,(13.1,-8.32,7.38),(.51,2.65,1.55)),
    (1074,(12,-9.42,5),(.34,2.64,1.68)),
    (1102,(36,-22,4),(2,2.64,1.6))])
exit_cam.parent=root
for f,label,cam in [(660,'Подлёт',approach),(751,'Выравнивание',None),(787,'Стыковка',None),
                    (795,'Шлюз',interior),(804,'Открытие',None),(841,'Переход',walk),
                    (915,'Отсек',None),(942,'Закрытие',interior),(984,'Отстыковка',exit_cam)]:
    mark=scene.timeline_markers.new(prefix+label,frame=f)
    if cam:
        mark.camera=cam
scene.frame_end=1102
scene.frame_preview_end=1102
scene.frame_preview_start=660
scene.use_preview_range=True
scene.frame_set(660)
scene.camera=approach
for a in bpy.context.window.screen.areas:
    if a.type=='VIEW_3D':
        space=a.spaces.active
        space.camera=approach
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=12
        space.region_3d.view_camera_offset=(0,0)
        space.overlay.show_overlays=False
        a.tag_redraw()

def check():
    scene.frame_set(787)
    graph=bpy.context.evaluated_depsgraph_get()
    static=[]
    moving=[]
    for ob in ship.objects:
        if ob.type != 'MESH':
            continue
        ev=ob.evaluated_get(graph)
        pts=[ev.matrix_world @ v.co for v in ev.data.vertices]
        faces=[p.vertices[:] for p in ev.data.polygons]
        if ob in leaves:
            moving.append((ob,pts,faces))
        else:
            static.append((ob.name,BVHTree.FromPolygons(pts,faces)))
        assert all(v.y>=dock.y-.0001 or (abs(v.x)>2.4 and v.y>=dock.y-.05) for v in pts),ob.name
    assert len(moving)==2
    for f in (*range(811,838),*range(945,968)):
        scene.frame_set(f)
        assert (root.location-dock).length<.0001
        for ob,pts,faces in moving:
            vs=[v+ob.location for v in pts]
            mesh=BVHTree.FromPolygons(vs,faces)
            for name,other in static:
                assert not mesh.overlap(other),(f,ob.name,name)
            if f==837:
                assert min(abs(v.x) for v in vs)>2
    for f in range(660,1103):
        scene.frame_set(f)
        assert root.location.y>=dock.y-.0001
        if bpy.data.objects['Cargo_Lift_Window'].location.z>.001:
            assert (root.location-dock).length<.0001
    print('Checked shuttle alignment and door clearances')
    scene.frame_set(660)


if '--check' in args:
    check()
if '--preview' in args:
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=8
    scene.cycles.use_denoising=True
    scene.render.resolution_percentage=80
    scene.render.image_settings.file_format='PNG'
    for f in [int(a) for a in args if a.isdigit()]:
        scene.frame_set(f)
        scene.render.filepath=str(BASE/f'docs/previews/shuttle-{f}.png')
        bpy.ops.render.render(write_still=True)
