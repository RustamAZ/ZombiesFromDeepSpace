"""Build the modular high-detail dropship in a fresh background Blender process."""
import math
import random
import sys
from itertools import product
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'art/models/Enemy_Dropship_High.blend'
PREVIEWS = ROOT / 'docs/previews'
JOINT = 5.65
OPENING = 4.2
HEIGHT = 3.0
DEPTH = .75
DECK = .58
TRACK = -2.74
TAU = 2 * math.pi


def material(name, hex_color, metal=0., emission=0., painted=False):
    m = bpy.data.materials.new(name)
    col = tuple(int(hex_color[i:i+2], 16) / 255 for i in (0, 2, 4))
    rgb = tuple(((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in col)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bs.inputs['Base Color'].default_value = (*rgb, 1)
    bs.inputs['Roughness'].default_value = .60 if painted else .46
    bs.inputs['Metallic'].default_value = metal
    if emission:
        bs.inputs['Emission Color'].default_value = (*rgb, 1)
        bs.inputs['Emission Strength'].default_value = emission
    if painted:
        nodes, links = m.node_tree.nodes, m.node_tree.links
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 2.8
        noise.inputs['Detail'].default_value = 2.0
        coord = nodes.new('ShaderNodeTexCoord')
        links.new(coord.outputs['Object'], noise.inputs['Vector'])
        ramp = nodes.new('ShaderNodeValToRGB')
        for e, fac in zip(ramp.color_ramp.elements, (.78, 1.11)):
            e.color = (*(min(1, c*fac) for c in rgb), 1)
        links.new(noise.outputs['Fac'], ramp.inputs[0])
        links.new(ramp.outputs['Color'], bs.inputs['Base Color'])
    return m


class Part:
    """Editable subassembly, collected into one mesh with named material slots."""
    def __init__(self, name):
        self.name = name
        self.vertices, self.faces, self.paints = [], [], []

    def solid(self, loops, paint):
        start, n = len(self.vertices), len(loops[0])
        for loop in loops:
            assert len(loop) == n
            self.vertices.extend(loop)
        last = start + (len(loops)-1)*n
        faces = [tuple(range(start+n-1, start-1, -1)), tuple(range(last, last+n))]
        for row in range(len(loops)-1):
            a = start + row*n
            for i in range(n):
                j = (i+1) % n
                faces.append((a+i, a+j, a+n+j, a+n+i))
        self.faces.extend(faces)
        self.paints.extend([paint]*len(faces))

    def side(self, polygon, y0, y1, paint):
        self.solid([[(x,y,z) for x,z in polygon] for y in (y0,y1)], paint)

    def roof(self, polygon, z0, z1, paint):
        self.solid([[(x,y,z) for x,y in polygon] for z in (z0,z1)], paint)

    def plate(self, x, z, w, h, y, out, paint, cut=.1):
        self.side(rect(x,z,w,h,cut), y, y+out, paint)

    def box(self, x, y, z, w, d, h, paint, cut=.08):
        self.roof(rect(x,y,w,d,cut), z-h/2, z+h/2, paint)

    def hull(self, profiles, paint):
        self.solid([[(x,y,z) for y,z in rect(0,(top+low)/2,2*w,top-low,c)]
                    for x,w,low,top,c in profiles], paint)

    def tube(self, a, b, radius, paint, sides=12, r2=None):
        a,b = Vector(a),Vector(b)
        direction = (b-a).normalized()
        u = direction.cross(Vector((0,0,1)) if abs(direction.z)<.85 else Vector((0,1,0))).normalized()
        v = direction.cross(u)
        self.solid([[p+r*(math.cos(TAU*i/sides)*u+math.sin(TAU*i/sides)*v) for i in range(sides)]
                    for p,r in ((a,radius),(b,radius if r2 is None else r2))],paint)

    def beam(self, a, b, width, depth, paint):
        a,b = Vector(a),Vector(b)
        side = (b-a).normalized().cross(Vector((0,1,0))).normalized()*width/2
        thick = Vector((0,depth/2,0))
        self.solid([[p+s*side+t*thick for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
                    for p in (a,b)],paint)

    def finish(self, collection, bevel=.035):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        names = list(dict.fromkeys(self.paints))
        for name in names:
            mesh.materials.append(M[name])
        mesh.polygons.foreach_set('material_index',[names.index(n) for n in self.paints])
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(self.name,mesh)
        collection.objects.link(obj)
        if bevel:
            edge = obj.modifiers.new('Machined edge', 'BEVEL')
            edge.width, edge.segments = bevel, 2
            edge.harden_normals = True
            obj.modifiers.new('Panel normals','WEIGHTED_NORMAL')
        return obj


def rect(x,z,w,h,c):
    c = min(c,w*.42,h*.42)
    a,b,l,r = x-w/2,x+w/2,z-h/2,z+h/2
    return [(a+c,l),(b-c,l),(b,l+c),(b,r-c),(b-c,r),(a+c,r),(a,r-c),(a,l+c)]


def socket(collection, name, xyz):
    o = bpy.data.objects.new(name,None)
    collection.objects.link(o)
    o.location = xyz
    o.empty_display_type, o.empty_display_size = 'ARROWS', .38
    return o


def vent(part, x,z,w,h,y,sign,count=3):
    part.plate(x,z,w,h,y,sign*.12,'rim')
    part.plate(x,z,w-.16,h-.13,y+sign*.12,sign*.035,'black',.06)
    for i in range(count):
        zz = z-h*.34+(i+.5)*h*.68/count
        part.plate(x,zz,w-.27,h*.26/count,y+sign*.16,sign*.075,'steel',.025)


def bolt(part, x,z,y,sign):
    part.tube((x,y,z),(x,y+sign*.038,z),.073,'steel',8)
    part.tube((x,y+sign*.039,z),(x,y+sign*.043,z),.030,'black',6)


def stripes(part,x,z,y,sign,n=3,sz=.22,paint='ochre'):
    for i in range(n):
        xx=x+(i-(n-1)/2)*sz*1.35
        part.side([(xx-sz*.65,z-sz*.52),(xx,z-sz*.52),(xx+sz*.65,z+sz*.52),(xx,z+sz*.52)],
                  y,y+sign*.018,paint)


def stamp(part,x,z,y,sign,r):
    # Three open lobes round a central dot make the quarantine insignia.
    for blade in range(3):
        ang=TAU*blade/3+math.pi/2
        cx,cz=x+r*.44*math.cos(ang),z+r*.44*math.sin(ang)
        for i in range(13):
            a=ang+.33+i*(TAU-.66)/13
            b=ang+.33+(i+1)*(TAU-.66)/13
            poly=[(cx+rr*math.cos(t),cz+rr*math.sin(t)) for t,rr in
                  [(a,r*.53),(b,r*.53),(b,r*.33),(a,r*.33)]]
            part.side(poly,y,y+sign*.012,'stencil')
    part.tube((x,y,z),(x,y+sign*.02,z),r*.16,'stencil')


def kite_bow(hull,plate,face,fit):
    # A low needle tip, a long raked canopy and two delta chines.
    stations=[(-9.92,.23,1.26,1.60,.08),(-7.85,1.03,1.02,2.18,.25),
              (-3.12,2.12,.67,4.73,.45),(-1.60,2.58,.46,5.10,.48),(-1.04,2.78,.37,5.04,.48)]
    hull.hull(stations,'joint')
    for (a,b),paint in zip(zip(stations,stations[1:]),('steel','moss','olive','sage')):
        skin=[]
        for t in (.014,.988):
            x,w,z,top,cut=[a[i]+t*(b[i]-a[i]) for i in range(5)]
            skin.append((x,w+.035,z-.025,top+.04,cut))
        hull.hull(skin,paint)
    a,b=stations[1:3]
    def canopy(t0,t1,f0,f1,lift,paint):
        # The inset panes follow both the taper and the rake of this single flat facet.
        poly=rect((t0+t1)/2,(f0+f1)/2,t1-t0,f1-f0,.047)
        def corner(t,f,h):
            x,w,_,z,c=[v+t*(k-v) for v,k in zip(a,b)]
            return (x,(w-c-.055)*f,z+h)
        face.solid([[corner(t,f,h) for t,f in poly] for h in (lift,lift+.046)],paint)
    canopy(.035,.968,-1,1,.056,'black')
    for s in (-1,1):
        f0,f1=sorted((s*.064,s*.94))
        canopy(.065,.932,f0,f1,.105,'canopy')
        f0,f1=sorted((s*.68,s*.79))
        canopy(.15,.88,f0,f1,.153,'lemon')
        def chine(outline,lower,upper,paint):
            plate.roof([(x,s*y) for x,y in outline],lower,upper,paint)
        wing=[(-8.44,.69),(-7.05,1.45),(-2.08,3.56),(-1.20,3.58),
              (-1.42,2.05),(-3.58,1.23),(-7.63,.62)]
        chine(wing,1.10,1.44,'rim')
        chine([(-8.27,.72),(-7.01,1.39),(-2.12,3.46),(-1.36,3.47),(-1.59,2.09),(-4.03,1.29)],
              1.43,1.61,'olive')
        chine([(-7.31,1.10),(-2.23,3.26),(-1.73,3.28),(-2.53,2.86)],1.61,1.65,'stencil')
        # The removable cheek plates lie directly on the tapered hull.
        def cheek_y(x):
            return 1.03+(x+7.85)*(2.12-1.03)/4.73
        outline=[(-6.94,1.70),(-5.27,2.65),(-3.55,3.48),(-3.34,3.22),(-3.58,2.32),(-5.46,1.67)]
        plate.solid([[(x,s*(cheek_y(x)+d),z) for x,z in outline] for d in (.032,.098)],'forest')
        ink=Part('Wing emblem')
        stamp(ink,-4.39,2.52,0,s,.35)
        offset=len(fit.vertices)
        fit.vertices.extend((x,s*(cheek_y(x)+.101)+y,z) for x,y,z in ink.vertices)
        fit.faces.extend(tuple(offset+i for i in poly) for poly in ink.faces)
        fit.paints.extend(ink.paints)
    face.box(-1.89,0,5.09,1.05,1.50,.24,'rim',.18)
    for yy in (-.42,0,.42):
        fit.box(-1.88,yy,5.215,.64,.13,.048,'steel',.037)


def mastiff_bow(hull,plate,face,fit):
    # Compact high cab over a full-width bumper and a vertical bank of radiator slats.
    hull.hull([(-5.65,2.56,.74,4.72,.40),(-5.23,2.98,.43,5.24,.54),
               (-3.93,3.07,.36,5.32,.54),(-1.66,2.94,.36,5.04,.46),(-1.04,2.78,.37,5.04,.48)],'moss')
    def front(part,sections,paint):
        part.solid([[(x,y,z) for y,z in rect(0,cz,w,h,c)] for x,cz,w,h,c in sections],paint)
    front(plate,[(-6.70,1.12,6.02,1.02,.26),(-6.45,1.15,6.65,1.55,.35),
                 (-5.59,1.21,6.66,1.60,.38),(-5.18,1.28,5.93,1.41,.31)],'rim')
    front(plate,[(-6.74,1.12,5.90,.71,.21),(-6.66,1.12,6.01,.83,.23)],'steel')
    for s in (-1,1):
        # Recessed recovery eyes and paired fasteners break up the broad bumper face.
        yy=s*2.20
        for x,w,h,mat in [(-6.755,.75,.42,'joint'),(-6.84,.53,.31,'ochre'),(-6.855,.31,.13,'black')]:
            fit.solid([[(d,y,z) for y,z in rect(yy,1.11,w,h,.058)] for d in (x,x+.095)],mat)
        for y in (s*1.68,s*2.69):
            fit.tube((-6.735,y,1.14),(-6.775,y,1.14),.076,'rim',8)
    front(face,[(-5.70,2.79,4.61,2.26,.28),(-5.55,2.79,4.82,2.37,.31)],'black')
    for i in range(5):
        y=(i-2)*.83
        blade=[(-5.60,1.73),(-6.08,1.80),(-6.24,2.11),(-6.15,3.50),(-5.90,3.79),(-5.58,3.74)]
        face.side(blade,y-.18,y+.18,'steel')
    front(face,[(-6.14,4.29,5.54,1.03,.24),(-5.62,4.37,5.72,1.16,.28)],'joint')
    for s in (-1,1):
        yy=s*1.30
        face.solid([[(x,y,z) for y,z in rect(yy,4.32,2.27,.33,.11)] for x in (-6.18,-6.13)],'canopy')
        face.solid([[(x,y,z) for y,z in rect(yy,4.36,1.93,.072,.028)] for x in (-6.195,-6.175)],'lemon')
        shoulder=[(-6.14,1.78),(-6.20,3.45),(-5.74,4.05),(-4.89,4.04),(-4.22,3.31),(-4.17,1.80)]
        plate.side(shoulder,s*2.36,s*2.98,'olive')
        plate.plate(-4.04,2.93,2.03,1.92,s*2.95,s*.25,'sage',.26)
        vent(fit,-3.99,3.02,1.46,.86,s*3.20,s,4)
        stripes(fit,-4.0,2.31,s*3.20,s,4,.20)
        for x in (-4.81,-3.25):
            bolt(fit,x,3.66,s*3.20,s)
        plate.side([(-5.82,.73),(-4.71,.56),(-2.0,.64),(-1.74,1.14),(-2.21,1.53),(-5.86,1.54)],
                   s*2.72,s*3.18,'rim')
        for x in (-4.95,-4.44,-3.92):
            fit.plate(x,1.15,.26,.42,s*3.18,s*.048,'ochre',.045)
        plate.side([(-4.66,4.57),(-4.82,5.13),(-4.12,5.80),(-2.14,5.80),(-1.72,5.25),(-1.80,4.72)],
                   s*1.69,s*2.55,'olive')
    front(plate,[(-6.34,4.87,5.93,.49,.14),(-5.85,5.0,6.22,.67,.21),
                 (-4.82,5.07,5.96,.70,.23)],'olive')
    for yy in (-1.06,1.06):
        face.box(-3.26,yy,5.55,2.15,1.04,.71,'forest',.19)
        fit.box(-3.25,yy,5.94,1.76,.80,.11,'steel',.11)
        for x in (-3.76,-3.37,-2.98):
            fit.box(x,yy,6.003,.15,.53,.045,'black',.027)


def mole_bow(hull,plate,face,fit):
    # Twin low runners leave an open fork underneath the elevated survey optic.
    hull.hull([(-4.16,1.41,1.51,3.56,.44),(-3.34,2.05,.87,4.38,.53),
               (-1.88,2.67,.46,4.91,.52),(-1.04,2.78,.37,5.04,.48)],'forest')
    for s in (-1,1):
        runner=[(-8.72,1.96,.70,.59,1.42),(-8.30,2.05,1.14,.45,1.78),(-5.34,2.17,1.40,.36,2.02),
                (-3.07,2.02,1.67,.34,2.42),(-1.46,1.93,1.52,.39,2.77)]
        def shoe(stations,paint):
            plate.solid([[(x,y,z) for y,z in rect(s*cy,(lo+hi)/2,w,hi-lo,.19)]
                         for x,cy,w,lo,hi in stations],paint)
        shoe(runner,'joint')
        for i,(a,b) in enumerate(zip(runner,runner[1:])):
            stations=[]
            for t in (.028,.968):
                x,y,w,lo,hi=[v+(k-v)*t for v,k in zip(a,b)]
                stations.append((x,y,w+.073,lo+.18,hi+.045))
            shoe(stations,('steel','olive','moss','sage')[i])
        plate.box(-6.92,s*2.1,1.87,1.73,.57,.12,'rim')
        for xx in (-7.47,-7.06,-6.65):
            fit.box(xx,s*2.1,1.94,.18,.38,.043,'ochre',.022)
        # Angular yoke ties each pivot to a runner and the shoulder.
        bracket=[(-6.57,3.56),(-6.25,4.40),(-5.45,4.62),(-4.88,4.10),
                 (-3.18,2.31),(-2.45,2.14),(-2.70,1.53),(-3.71,1.76),(-5.59,3.23)]
        plate.side(bracket,s*1.48,s*1.99,'olive')
        for y,r,mat in [(1.57,.78,'rim'),(1.95,.66,'steel'),(2.08,.46,'joint'),(2.18,.30,'ochre')]:
            fit.tube((-5.77,s*y,3.96),(-5.77,s*(y+.15),3.96),r,mat,12)
        fit.tube((-5.77,s*2.32,3.96),(-5.77,s*2.37,3.96),.14,'steel',6)
        vent(fit,-2.13,3.29,1.01,.61,s*2.53,s,3)
    z=4.03
    ball=[(-7.15,1.05),(-6.92,1.43),(-6.39,1.69),(-5.61,1.75),
          (-4.90,1.60),(-4.36,1.13),(-4.16,.53)]
    face.solid([circle_x(x,0,z,r,16) for x,r in ball],'moss')
    for x,r in [(-6.44,1.70),(-5.55,1.76)]:
        face.tube((x,0,z),(x+.12,0,z),r,'rim',16)
    face.tube((-6.94,0,z),(-7.25,0,z),1.40,'rim',16,1.28)
    face.tube((-7.24,0,z),(-7.30,0,z),1.25,'ochre',16)
    face.tube((-7.30,0,z),(-7.38,0,z),1.12,'black',16,1.08)
    face.solid([circle_x(x,0,z,r,20) for x,r in [(-7.37,1.01),(-7.49,.93),(-7.53,.86)]],'amber')
    face.tube((-7.52,0,z),(-7.59,0,z),.85,'rim',20,.77)
    face.tube((-7.58,0,z),(-7.65,0,z),.74,'ochre',20,.67)
    face.tube((-7.64,0,z),(-7.73,0,z),.63,'forest',20,.50)
    face.tube((-7.72,0,z),(-7.79,0,z),.48,'black',20,.36)
    for y,dz,r in [(-.20,.19,.109),(-.02,.29,.046)]:
        fit.tube((-7.775,y,z+dz),(-7.80,y,z+dz),r,'lemon',12)
    for s in (-1,1):
        face.box(-5.60,s*.60,5.61,1.02,.29,.21,'sage',.09)


def fuselage_nose(collection,variant):
    hull=Part('Pressure shell'); plate=Part('Cheek armour')
    face=Part('Flight deck'); fit=Part('Sensors and markings')
    hull.hull([(-1.06,2.78,.37,5.04,.48),(-.38,2.86,.35,5.06,.52),(0,2.65,.40,4.85,.44)],'joint')
    hull.hull([(-.39,2.88,.34,5.08,.49),(-.27,2.88,.34,5.08,.49)],'rim')
    (kite_bow,mastiff_bow,mole_bow)[variant](hull,plate,face,fit)
    plate.plate(-.74,2.27,.91,.42,-2.74,-.19,'forest',.10)
    for part in (hull,plate,face,fit): part.finish(collection)
    socket(collection,'Centre coupling',(0,0,0))


def jamb_band(part,outer,inner,y,thick,paint):
    # Paired contours create an actual hole, including the horizontal threshold.
    for i in range(len(outer)):
        j=(i+1)%len(outer)
        part.side([outer[i],outer[j],inner[j],inner[i]],y,y+thick,paint)


def gate(collection):
    casing=Part('Boarding collar')
    cx=0; cz=DECK+HEIGHT/2
    aperture=[(-2.10,DECK),(2.10,DECK),(2.10,DECK+3),(1.76,DECK+3.32),(-1.76,DECK+3.32),(-2.10,DECK+3)]
    def outline(w,foot,head):
        return [(-w,foot),(w,foot),(w,head-.49),(w-.49,head),(-w+.49,head),(-w,head-.49)]
    mid=outline(2.31,DECK-.12,DECK+3.55)
    outer=outline(2.62,DECK-.28,DECK+3.90)
    jamb_band(casing,outer,aperture,-3.12,-.12,'joint')
    jamb_band(casing,outer,mid,-3.24,-.17,'porcelain')
    jamb_band(casing,mid,aperture,-3.21,-.12,'rim')
    for sign in (-1,1):
        x=sign*2.46
        casing.plate(x,cz+.15,.28,1.20,-3.41,-.09,'ochre')
        casing.plate(x,cz+.15,.14,1.01,-3.50,-.035,'amber',.045)
    casing.plate(cx,DECK+3.63,1.87,.50,-3.405,-.13,'rim',.17)
    casing.plate(cx,DECK+3.64,1.55,.28,-3.535,-.045,'amber',.08)
    casing.side([(-2.10,DECK+3),(2.10,DECK+3),(1.76,DECK+3.32),(-1.76,DECK+3.32)],
                -3.18,-3.13,'steel')
    casing.box(0,-3.13,DECK-.048,4.26,1.0,.096,'rim')
    casing.finish(collection)
    for sign,key in [(-1,'L'),(1,'R')]:
        leaf=Part('Boarding leaf '+key)
        x=sign*1.125
        leaf.side(rect(x,cz,2.25,HEIGHT,.016),TRACK-DEPTH/2,TRACK+DEPTH/2,'joint')
        poly=[(.027,.04),(2.22,.04),(2.22,2.98),(.027,2.98)]
        # Relief stays inside the 75 cm envelope of the sliding carriage.
        y=TRACK-DEPTH/2
        leaf.side([(sign*u,DECK+v) for u,v in poly],y,y-.006,'door')
        for poly,paint in [([(.07,.41),(1.77,.41),(1.92,.56),(1.23,.56),(.24,1.28),(.24,2.20),(1.04,2.78),(1.87,2.78),(2.02,2.93),(.07,2.93)],'warm'),
                           ([(.36,1.30),(1.30,.64),(2.14,.64),(2.14,2.69),(1.08,2.69),(.36,2.14)],'door')]:
            leaf.side([(sign*u,DECK+v) for u,v in poly],y-.009,y-.018,paint)
        channel=[(.234,1.24),(1.18,.55),(1.92,.55),(2.01,.63),(1.23,.63),(.315,1.29),
                 (.315,2.17),(1.08,2.73),(1.95,2.73),(2.04,2.83),(1.04,2.83),(.234,2.21)]
        leaf.side([(sign*u,DECK+v) for u,v in channel],y-.019,y-.025,'rim')
        for z in (1.03,2.25):
            leaf.tube((sign*1.91,y-.019,DECK+z),(sign*1.91,y-.032,DECK+z),.064,'rim',8)
        for j in range(3):
            leaf.plate(sign*1.32,DECK+1.27+j*.20,.67,.074,y-.019,-.013,'joint',.031)
        leaf.plate(x,DECK+.18,2.18,.32,y-.013,-.02,'black',.018)
        for i in range(4):
            xx=sign*(.27+i*.52)
            leaf.side([(xx-.22,DECK+.041),(xx+.04,DECK+.041),(xx+.23,DECK+.313),(xx-.03,DECK+.313)],y-.034,y-.041,'hazard')
        # Translate the geometry into the thickness envelope, keep the relief and rear plate.
        face_y=min(v[1] for v in leaf.vertices); rear_y=TRACK+DEPTH/2
        for i,(xx,yy,zz) in enumerate(leaf.vertices):
            leaf.vertices[i]=(xx,rear_y-(rear_y-yy)*DEPTH/(rear_y-face_y),zz)
        obj=leaf.finish(collection,.012)
        obj['slide_x_m']=2.2*sign
    dock=socket(collection,'Dock • boarding sill',(0,-3.55,DECK))
    dock['clear_width_m'],dock['clear_height_m'],dock['leaf_depth_m']=OPENING,HEIGHT,DEPTH


def relay_bay(shell, armour, hardware):
    # Low sloping shoulders leave the dish visible in profile on an assembled hull.
    shell.hull([(-5.10,2.83,4.30,4.95,.24),(-3.62,3.04,4.29,5.27,.37),
                (1.85,3.00,4.29,5.12,.32),(4.98,2.82,4.30,4.82,.19)],'moss')
    for side in (-1,1):
        x=side*3.84
        cheek=[(2.58,.72),(4.74,.72),(5.16,1.11),(5.16,3.86),(4.57,4.59),
               (3.25,4.59),(2.65,4.00)]
        armour.side([(side*u,z) for u,z in cheek],-3.255,-3.39,'olive')
        vent(hardware,x,3.24,1.83,.87,-3.39,-1,4)
        hardware.plate(x,2.57,1.65,.22,-3.39,-.045,'joint')
        hardware.plate(x,2.57,1.32,.10,-3.435,-.018,'lime',.02)
        stripes(hardware,x,1.27,-3.39,-1,4,.25)
    # The reflector has a dished front, a separate rim and a tripod feed.
    pole=Vector((-1.13,.23,5.14))
    for z,height,r,paint in [(0,.23,1.24,'rim'),(.21,.28,1.02,'olive'),(.47,.78,.43,'steel')]:
        hardware.tube(pole+Vector((0,0,z)),pole+Vector((0,0,z+height)),r,paint,16)
    axis=Vector((-.35,-.73,.585)).normalized()
    u=axis.cross(Vector((0,0,1))).normalized()
    v=axis.cross(u)
    centre=pole+Vector((0,0,1.39))
    def rim(radius,depth):
        return [centre+axis*depth+radius*(math.cos(TAU*i/24)*u+math.sin(TAU*i/24)*v) for i in range(24)]
    shell.solid([rim(.38,-.35),rim(1.14,-.18),rim(1.92,.32),rim(1.92,.45),
                 rim(1.22,.12),rim(.40,-.03)],'sage')
    duct(armour,[rim(1.86,.43),rim(1.93,.38),rim(1.96,.49),rim(1.87,.51)],'rim')
    for i in range(6):
        radial=math.cos(TAU*i/6)*u+math.sin(TAU*i/6)*v
        hardware.tube(centre-axis*.31+radial*.31,centre+axis*.31+radial*1.83,.065,'steel',8)
        if i%2==0:
            hardware.tube(centre+axis*.29+radial*1.54,centre+axis*1.20,.048,'rim',8)
    hardware.tube(centre+axis*1.08,centre+axis*1.38,.19,'ochre',10,.12)
    hardware.tube(centre+axis*1.37,centre+axis*1.43,.108,'lime',10)
    # Paired electronics drawers occupy the low shoulder behind the antenna.
    for y in (-1.04,1.04):
        armour.box(2.63,y,5.29,2.75,1.57,.59,'forest',.24)
        armour.box(2.63,y,5.59,2.62,1.50,.14,'olive',.21)
        for x in (1.84,2.24,2.64,3.04,3.44):
            hardware.box(x,y,5.69,.18,1.05,.10,'rim',.045)


def truss_bay(shell, armour, hardware):
    # Two open Warren trusses bridge the pressure cabin. The openings are through-holes.
    shell.box(0,0,4.51,10.07,5.76,.32,'forest',.36)
    xs=(-4.93,-3.06,-1.49,0,1.49,3.06,4.93)
    zs=(4.74,6.88,4.81,6.88,4.81,6.88,4.74)
    for side in (-1,1):
        y=side*2.41
        armour.beam((-4.96,y,4.72),(4.96,y,4.72),.41,.47,'rim')
        armour.beam((-3.13,y,6.88),(3.13,y,6.88),.37,.49,'olive')
        for i in range(len(xs)-1):
            armour.beam((xs[i],y,zs[i]),(xs[i+1],y,zs[i+1]),.35,.48,'sage')
        for x,z in zip(xs,zs):
            hardware.tube((x,y+side*.19,z),(x,y+side*.31,z),.245,'rim',8)
            hardware.tube((x,y+side*.30,z),(x,y+side*.36,z),.137,'ochre',8)
        for x in (-4.84,4.84):
            armour.box(x,y,4.76,.65,.75,.53,'steel',.15)
    for x in (-3.06,0,3.06):
        armour.box(x,0,6.88,.45,4.89,.35,'moss',.095)
        hardware.box(x,0,7.08,.30,1.43,.075,'ochre',.06)
    for side in (-1,1):
        y=-3.365
        armour.plate(side*3.95,2.58,2.63,3.55,-3.25,-.07,'joint',.37)
        for z in (1.04,4.10):
            armour.beam((side*2.70,y,z),(side*5.14,y,z),.25,.20,'olive')
        armour.beam((side*2.73,y,4.08),(side*5.05,y,1.06),.39,.22,'sage')
        armour.beam((side*2.76,y,1.06),(side*3.93,y,2.52),.25,.19,'moss')
        for x,z in ((2.8,4.03),(5.01,1.11),(2.81,1.09)):
            hardware.tube((side*x,-3.44,z),(side*x,-3.53,z),.15,'steel',8)


def reservoir_bay(shell, armour, hardware):
    # Three transverse vessels sit in saddles, with separate end fittings and retaining bands.
    for x,z,r in ((-3.32,5.23,1.41),(0,5.88,1.63),(3.32,5.23,1.41)):
        def section(y,radius):
            return [(x+radius*math.cos(TAU*i/20),y,z+radius*math.sin(TAU*i/20)) for i in range(20)]
        shell.solid([section(y,r*scale) for y,scale in
                     ((-3.22,.47),(-3.08,.71),(-2.76,.93),(-2.37,1),
                      (2.37,1),(2.76,.93),(3.08,.71),(3.22,.47))],'olive' if x else 'sage')
        for y in (-1.72,1.72):
            armour.solid([section(y+d,r*scale) for d,scale in
                          ((-.18,1),(-.13,1.043),(.13,1.043),(.18,1))],'rim')
            armour.box(x,y,4.47,r*1.56,.54,.65,'steel',.12)
        for side in (-1,1):
            for start,end,radius,paint in ((3.20,3.28,.51,'rim'),(3.27,3.32,.39,'moss'),
                                           (3.31,3.38,.18,'ochre'),(3.37,3.42,.10,'joint')):
                hardware.tube((x,side*start,z),(x,side*end,z),r*radius,paint,12)
        for dx in (-.36,.36):
            hardware.tube((x+dx,3.04,z-.55),(x+dx,3.39,z-.55),.075,'steel',8)
    hardware.tube((-4.05,3.28,4.03),(4.05,3.28,4.03),.17,'rim')
    for x in (-3.32,0,3.32):
        hardware.tube((x,3.28,4.02),(x,3.28,5.18 if x else 5.88),.15,'steel')
    for side in (-1,1):
        x=side*3.97
        armour.plate(x,2.38,2.65,3.27,-3.25,-.12,'moss',.27)
        hardware.plate(x,2.50,1.76,2.18,-3.365,-.042,'joint',.16)
        for dx in (-.42,0,.42):
            hardware.tube((x+dx,-3.423,1.53),(x+dx,-3.423,3.38),.101,'steel',10)
        armour.plate(x,3.29,1.51,.30,-3.45,-.08,'olive',.07)
        armour.plate(x,1.70,1.51,.30,-3.45,-.08,'olive',.07)


def midsection(collection,v):
    shell=Part('Habitat and docking pockets')
    armour=Part('Ballistic tiles')
    hardware=Part('Service hardware')
    shell.box(0,0,.35,2*JOINT,5.92,.46,'joint',.24)
    shell.box(0,0,4.44,10.37,5.92,.29,'forest',.22)
    shell.box(0,2.78,2.48,10.50,.39,3.98,'moss',.12)
    shell.box(0,-3.04,4.48,9.85,.45,.45,'moss',.13)
    for s in (-1,1):
        shell.hull([(s*JOINT,2.65,.40,4.85,.44),(s*(JOINT-.25),2.82,.30,5.0,.52),
                    (s*(JOINT-.56),2.97,.30,4.98,.50)],'joint')
        shell.hull([(s*(JOINT-.38),2.90,.28,5.03,.50),(s*(JOINT-.61),3.00,.28,5.02,.47)],'rim')
        # Inner and outer pocket walls straddle the full travel of each leaf.
        shell.box(s*3.86,-2.15,2.48,3.52,.30,3.88,'forest')
        shell.box(s*3.84,-3.19,2.57,3.36,.14,3.99,'forest',.17)
        armour.plate(s*3.80,.80,2.35,.56,-3.255,-.17,'steel',.16)
        armour.plate(s*3.83,2.40,2.77,3.16,2.96,.13,'olive',.24)
        vent(hardware,s*3.80,2.87,1.68,.90,3.09,1,3)
    (relay_bay,truss_bay,reservoir_bay)[v](shell,armour,hardware)
    # Serial plate stays legible on all three different cheek assemblies.
    hardware.plate(-3.80,.83,1.72,.38,-3.42,-.05,'joint',.065)
    for part in (shell,armour,hardware):
        part.finish(collection)
    gate(collection)
    socket(collection,'Nose coupling',(-JOINT,0,0))
    socket(collection,'Tail coupling',(JOINT,0,0))


def duct(part, rings, paint):
    """Closed annular mesh. Rings follow the outer lip and return along the bore."""
    n=len(rings[0])
    assert all(len(r)==n for r in rings)
    start=len(part.vertices)
    for ring in rings: part.vertices.extend(ring)
    for i in range(len(rings)):
        a=start+i*n
        b=start+((i+1)%len(rings))*n
        for j in range(n):
            k=(j+1)%n
            part.faces.append((a+j,a+k,b+k,b+j))
            part.paints.append(paint)


def circle_x(x,y,z,r,steps):
    return [(x,y+r*math.cos(i*TAU/steps),z+r*math.sin(i*TAU/steps)) for i in range(steps)]


def engine(part,start,end,y,z,r):
    # Four independent recessed round bells on Vector's stacked engine rack.
    length=end-start
    stages=[(0,.22,.65,.92,'rim'),(.22,.34,.94,1,'moss'),(.34,.57,.92,.93,'joint'),
            (.57,.65,.96,.96,'steel'),(.65,.79,.94,1,'rim'),(.79,.87,.98,.98,'lime')]
    for a,b,r1,r2,col in stages:
        part.tube((start+a*length,y,z),(start+b*length,y,z),r*r1,col,16,r*r2)
    lip=[(.85,.98),(.93,1.04),(1,1.02),(1,.84),(.89,.74),(.85,.74)]
    duct(part,[circle_x(start+t*length,y,z,rad*r,16) for t,rad in lip],'steel')
    part.tube((start+.86*length,y,z),(start+.872*length,y,z),.78*r,'black',16)
    part.tube((start+.871*length,y,z),(start+.88*length,y,z),.53*r,'lime',16)
    part.tube((start+.879*length,y,z),(start+.91*length,y,z),.29*r,'rim',12,.18*r)
    for i in range(8):
        t=TAU*i/8
        yy,zz=y+r*.93*math.cos(t),z+r*.93*math.sin(t)
        part.tube((start+.36*length,yy,zz),(start+.54*length,yy,zz),r*.075,'steel',6)


def vector_drive(hull,pods,fins,fit):
    hull.hull([(.85,2.87,.34,4.98,.49),(1.60,3.02,.32,5.02,.59),
               (3.09,2.86,.54,4.83,.53),(3.88,2.36,.76,4.48,.59)],'olive')
    hull.hull([(2.82,2.92,.53,4.89,.56),(3.07,2.94,.53,4.88,.56)],'rim')
    for s in (-1,1):
        poly=[(.89,1.67),(1.17,3.61),(1.78,4.16),(3.26,3.99),(3.88,3.46),(3.58,2.64),(2.54,2.45),(1.84,1.48)]
        fins.side(poly,s*2.64,s*3.06,'moss')
        vent(fit,2.38,3.12,1.46,.68,s*3.06,s,2)
        stripes(fit,1.69,3.80,s*3.065,s,2,.18)
        for x in (1.24,3.24): bolt(fit,x,2.83,s*3.07,s)
        engine(pods,2.82,6.26,s*1.54,1.45,1.0)
        engine(pods,2.82,6.83,s*1.54,3.65,1.0)
        fins.side([(1.26,4.65),(2.19,5.66),(4.07,5.90),(4.46,5.71),(3.61,4.64)],
                  s*1.50,s*2.20,'moss')
        fins.side([(1.64,4.97),(2.31,5.50),(3.52,5.65),(3.09,5.08)],s*2.20,s*2.24,'olive')
        fins.side([(1.56,.71),(2.12,-.05),(3.32,.04),(4.01,.85)],s*1.52,s*2.16,'moss')


def kestrel_drive(hull,pods,fins,fit):
    # A low, forked delta. Two slot nozzles are carried clear of the keel on swept wings.
    hull.hull([(.85,2.76,.45,4.84,.48),(1.42,2.55,.70,4.42,.44),
               (2.65,1.52,1.26,3.55,.34),(4.05,.64,1.76,2.81,.23)],'forest')
    hull.hull([(1.03,2.38,3.06,4.54,.38),(1.54,2.16,3.05,4.25,.34),
               (3.34,.78,2.60,3.28,.22)],'olive')
    for s in (-1,1):
        def wing(poly,bottom,top,paint):
            fins.roof([(x,s*y) for x,y in poly],bottom,top,paint)
        wing([(1.0,.83),(1.63,2.30),(4.55,4.19),(6.22,4.10),(5.36,2.68),(2.82,.76)],
             2.08,2.54,'joint')
        wing([(1.16,1.05),(1.77,2.31),(4.62,4.12),(5.92,4.04),(5.13,2.82),(2.75,1.01)],
             2.49,2.73,'olive')
        wing([(2.15,1.61),(2.61,2.36),(4.53,3.54),(4.81,3.49),(4.55,3.15)],
             2.73,2.77,'sage')
        y,z=s*3.05,2.25
        def profile(x,w,h):
            return [(x,yy,zz) for yy,zz in rect(y,z,w,h,min(.22,h*.18))]
        pods.solid([profile(2.98,1.12,.58),profile(4.10,1.96,1.12),
                    profile(5.52,2.22,1.27),profile(6.23,2.48,1.18)],'moss')
        duct(pods,[profile(6.15,2.42,1.17),profile(7.11,2.78,1.13),profile(7.21,2.70,1.06),
                   profile(7.21,2.37,.76),profile(6.21,1.94,.68)],'rim')
        duct(pods,[profile(6.68,2.68,1.18),profile(6.82,2.72,1.18),
                   profile(6.82,2.54,1.06),profile(6.68,2.50,1.06)],'ochre')
        for x,w,h,mat in [(6.72,2.23,.73,'black'),(6.76,2.02,.35,'lime')]:
            pods.solid([profile(x-.04,w,h),profile(x,w,h)],mat)
        for shift in (-.48,0,.48):
            fit.box(6.87,y+shift,2.25,.24,.066,.56,'steel',.025)
        # Canted rudders rake backwards and outwards. Their tips remain distinct from either side.
        def rudder(poly,d,thick,paint):
            fins.solid([[(x,s*(3.05+.28*(zz-2.65)+t),zz) for x,zz in poly] for t in (d,d+thick)],paint)
        rudder([(3.39,2.61),(5.48,2.61),(7.55,5.93),(7.43,6.22),(6.37,6.08),(4.11,3.65)],
               -.16,.36,'sage')
        rudder([(4.27,3.38),(5.23,3.36),(6.83,5.84),(6.50,5.80)],.201,.038,'moss')
        rudder([(5.88,5.28),(6.15,5.60),(7.13,5.60),(6.93,5.28)],.241,.027,'hazard')
        for j in range(3):
            fit.box(4.36+j*.29,y,2.90,.13,.74,.10,'steel',.04)


def halo_drive(hull,pods,fins,fit):
    # A short neck carries one oversized hollow accelerator on three external yokes.
    z=2.66
    hull.hull([(.84,2.60,.47,4.80,.48),(1.29,2.22,.72,4.52,.48),
               (2.12,1.12,1.57,3.68,.35),(2.55,.72,1.99,3.24,.25)],'moss')
    for i in range(3):
        angle=TAU*i/3-math.pi/2
        def clamp(x,r,halfwidth,depth):
            y=r*math.cos(angle); zz=z+r*math.sin(angle)
            return [(x,y+t*halfwidth*(-math.sin(angle))+n*depth*math.cos(angle),
                     zz+t*halfwidth*math.cos(angle)+n*depth*math.sin(angle))
                    for t,n in ((-1,-1),(1,-1),(1,1),(-1,1))]
        fins.solid([clamp(1.12,1.84,.46,.31),clamp(2.12,2.09,.52,.28),
                    clamp(3.36,2.77,.44,.28),clamp(4.05,2.82,.52,.29)],'olive')
        fins.solid([clamp(2.07,2.37,.37,.04),clamp(2.32,2.51,.38,.04)],'ochre')
    def ring(section,mat):
        duct(pods,[circle_x(x,0,z,r,24) for x,r in section],mat)
    ring([(3.24,2.66),(3.65,3.04),(4.96,3.07),(5.66,2.90),(5.95,2.70),
          (5.95,1.77),(5.56,1.63),(3.62,1.69),(3.24,1.91)],'rim')
    ring([(3.21,2.55),(3.24,2.71),(3.37,2.82),(3.39,2.72),(3.28,2.51)],'lime')
    ring([(5.93,2.60),(5.985,2.57),(5.985,2.27),(5.92,2.23)],'lime')
    ring([(5.58,1.625),(5.44,1.59),(5.28,1.59),(5.24,1.67)],'lime')
    for i in range(12):
        start=TAU*(i+.08)/12; end=TAU*(i+.92)/12
        def tile(section,a,b,mat):
            # Three radial stations per tile keep the facets of the underlying ring.
            for t,u in ((a,(a+b)/2),((a+b)/2,b)):
                pods.solid([[(x,r*math.cos(theta),z+r*math.sin(theta)) for x,r in section]
                            for theta in (t,u)],mat)
        tile([(3.55,2.95),(3.79,3.18),(4.89,3.23),(5.39,3.08),(5.45,2.93),(4.42,2.96)],
             start,end,'olive' if i%3 else 'sage')
        tile([(4.47,3.16),(4.49,3.26),(4.67,3.26),(4.72,3.16)],start+.035,end-.035,'joint')
        tile([(5.86,1.75),(5.93,1.82),(5.69,1.85),(4.43,1.72),(4.40,1.53),(4.97,1.53)],
             start+.04,start+.105,'steel')
        for theta in (start+.065,end-.065):
            y,zz=2.09*math.cos(theta),z+2.09*math.sin(theta)
            fit.tube((5.94,y,zz),(5.995,y,zz),.070,'steel',8)


def aft(collection,v):
    hull=Part('Drive gearbox'); pods=Part('Exhaust bells'); fins=Part('Stabilizers'); fit=Part('Drive fittings')
    hull.hull([(0,2.65,.40,4.85,.44),(.39,2.89,.28,5.03,.53),(.88,2.90,.27,5.05,.52)],'joint')
    hull.hull([(.34,2.91,.27,5.04,.52),(.60,2.93,.25,5.06,.52)],'rim')
    (vector_drive,kestrel_drive,halo_drive)[v](hull,pods,fins,fit)
    for part in (hull,pods,fins,fit): part.finish(collection)
    socket(collection,'Centre coupling',(0,0,0))


def typeface(collection, body, size, color, location, rotation, align='CENTER'):
    data=bpy.data.curves.new(body,'FONT')
    data.body,data.size,data.align_x=body,size,align
    data.materials.append(M[color])
    o=bpy.data.objects.new(body,data)
    collection.objects.link(o)
    o.location,o.rotation_euler=location,rotation
    return o


def mark(collection, text, x,y,z, size):
    typeface(collection,text,size,'stencil',(x,y,z),(math.pi/2,0,0))


def paint_wear(col,seed):
    # Sample the exterior faces of painted panels. Clusters share a tangent plane
    # and stop at the panel edge, so the marks follow the hull when a module moves.
    rng=random.Random(seed)
    chips=Part('Enamel chips')
    objects=[o for o in col.objects if o.type=='MESH' and not o.name.startswith('Boarding')]
    verts,faces,paints=[],[],[]
    for o in objects:
        start=len(verts)
        verts.extend(v.co.copy() for v in o.data.vertices)
        for f in o.data.polygons:
            faces.append([start+i for i in f.vertices])
            paints.append(o.data.materials[f.material_index].name)
    tree=BVHTree.FromPolygons(verts,faces)
    xmin,xmax=min(v.x for v in verts),max(v.x for v in verts)
    for _ in range(1000):
        x,y,z=rng.uniform(xmin,xmax),rng.uniform(-3.1,3.1),rng.uniform(.45,6)
        s=rng.choice([-1,1])
        orig,ray=((x,s*12,z),(0,-s,0)) if rng.random()<.76 else ((x,y,15),(0,0,-1))
        p,n,idx,_dist=tree.ray_cast(orig,ray)
        if idx is None or paints[idx] not in ('forest','olive','sage','moss'): continue
        outline=[verts[i] for i in faces[idx]]
        gap=min((p-(a+max(0,min(1,(p-a).dot(b-a)/max((b-a).length_squared,.00001)))*(b-a))).length
                for a,b in zip(outline,outline[1:]+outline[:1]))
        if gap<.05 or (gap>.25 and rng.random()<.95): continue
        u=n.cross(Vector((0,0,1)) if abs(n.z)<.85 else Vector((0,1,0))).normalized()
        v=n.cross(u)
        length=min(gap*.6,rng.uniform(.025,.10))
        h=length*rng.uniform(.25,.61)
        outline=[(-1,-.12),(-.44,-.7),(.28,-1),(.95,.08),(.54,.45),(-.2,.8)]
        base=p+n*.006
        chips.solid([[base+u*(a*length)+v*(b*h)+n*d for a,b in outline] for d in (0,.002)],
                    rng.choice(['chip','chip','wear']))
    if chips.faces: chips.finish(col,0)


def coupling_face(col,x,inward):
    # Only the seal and four hard stops reach the mating plane.
    for obj in col.objects:
        if obj.type=='MESH':
            for vert in obj.data.vertices:
                if abs(vert.co.x-x)<.0001:
                    vert.co.x+=inward*.10
    part=Part('Coupling • keyed pressure seal')
    def face(poly,a,b,paint):
        part.solid([[(x+inward*d,y,z) for y,z in poly] for d in (a,b)],paint)
    outer=rect(0,2.64,4.92,4.06,.62)
    inner=rect(0,2.64,4.48,3.66,.56)
    for i in range(8):
        j=(i+1)%8
        face([outer[i],outer[j],inner[j],inner[i]],.10,.019,'rim')
    face(rect(0,2.62,3.70,2.78,.50),.101,.067,'forest')
    face(rect(0,2.62,2.94,2.31,.38),.070,.045,'joint')
    for y in (-.99,0,.99):
        face(rect(y,2.64,.52,1.28,.09),.045,.027,'steel')
        face(rect(y,2.64,.28,.98,.04),.028,.020,'black')
    for s in (-1,1):
        for z in (1.33,3.91):
            face(rect(s*2.12,z,.40,.48,.09),.10,0,'steel')
    part.finish(col,.012)


def instance(scene_or_collection, collection, name, xyz):
    o=bpy.data.objects.new(name,None)
    scene_or_collection.objects.link(o)
    o.instance_type='COLLECTION'
    o.instance_collection=collection
    o.location=xyz
    o.empty_display_size=.45
    return o


def illumination(scene,name,target,energy,size,color,offset):
    target=Vector(target)
    data=bpy.data.lights.new(name,'AREA')
    data.energy,data.shape,data.size,data.color=energy*.55,'DISK',size,color
    o=bpy.data.objects.new(name,data)
    scene.collection.objects.link(o)
    o.location=target+Vector(offset)
    o.rotation_euler=(-Vector(offset)).to_track_quat('-Z','Y').to_euler()


def camera(scene, aim, offset, scale):
    data=bpy.data.cameras.new(scene.name)
    o=bpy.data.objects.new(scene.name+' • camera',data)
    scene.collection.objects.link(o)
    o.location=Vector(aim)+Vector(offset)
    q=(-Vector(offset)).to_track_quat('-Z','Y')
    o.rotation_euler=q.to_euler()
    data.type,data.ortho_scale,data.clip_end='ORTHO',scale,250
    scene.camera=o
    return q


def studio(scene):
    scene.unit_settings.system='METRIC'
    scene.render.engine='CYCLES'
    scene.cycles.samples=20
    scene.cycles.use_denoising=True
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.view_settings.exposure=-.85
    scene.world=bpy.data.worlds.new(scene.name+' • ambient')
    scene.world.use_nodes=True
    sky=next(n for n in scene.world.node_tree.nodes if n.type=='BACKGROUND')
    sky.inputs['Color'].default_value=(.21,.29,.38,1)
    sky.inputs['Strength'].default_value=.35
    comp=bpy.data.node_groups.new(scene.name+' • signal bloom','CompositorNodeTree')
    scene.compositing_node_group=comp
    comp.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    source=comp.nodes.new('CompositorNodeRLayers');source.scene=scene
    glow=comp.nodes.new('CompositorNodeGlare')
    glow.inputs['Type'].default_value='Fog Glow'
    glow.inputs['Threshold'].default_value=2.8
    glow.inputs['Strength'].default_value=.32
    output=comp.nodes.new('NodeGroupOutput')
    comp.links.new(source.outputs['Image'],glow.inputs['Image'])
    comp.links.new(glow.outputs['Image'],output.inputs['Image'])


def review_stage(scene):
    target=(-.7,0,2.60)
    studio(scene)
    camera(scene,target,(-14,-40,12),30.8)
    scene.render.resolution_x,scene.render.resolution_y=1440,720
    g=Part('Hangar floor');g.box(0,0,-2.10,200,200,.45,'stage')
    g.finish(scene.collection,0)
    illumination(scene,'Port • softbox',target,13500,13,(1,.92,.78),(-8,-12,16))
    illumination(scene,'Bow • fill',target,6500,12,(.68,.83,1),(-17,-2,6))
    illumination(scene,'Stern • rim',target,19000,10,(.64,.86,1),(9,8,13))
    illumination(scene,'Hatch • fill',target,6500,12,(1,.80,.58),(8,-14,7))


def module_sheet(assets):
    scene=bpy.data.scenes.new('02 • Module library')
    studio(scene)
    scene.render.resolution_x,scene.render.resolution_y=1600,1060
    q=camera(scene,(0,0,0),(-22,-65,23),43.4)
    right,up,back=(q@Vector(axis) for axis in ((1,0,0),(0,1,0),(0,0,1)))
    for row in range(3):
        for col in range(3):
            owner=assets[col][row]
            focus=Vector(([-4.22,0,3.30][col],0,2.7))
            spot=right*((col-1)*13.75)+up*((1-row)*9.03+.54)
            instance(scene.collection,owner,owner.name,spot-focus)
            label=owner.name.split(' | ')[1].upper()
            typeface(scene.collection,label,.52,'caption',spot-up*4.53+back*6,q.to_euler())
    # A matte blue-grey board behind the nine isolated modules.
    p=Part('Library backdrop');p.box(0,0,0,62,45,.2,'stage')
    bg=p.finish(scene.collection,0);bg.rotation_euler=q.to_euler();bg.location=-back*11
    for offset,energy,color in [((-12,-17,22),35000,(1,.94,.81)),((13,-18,10),25000,(.83,.90,1)),
                                ((8,15,18),35000,(.65,.83,1))]:
        illumination(scene,'Library • broad source',(0,0,0),energy,20,color,offset)
    return scene


def drive_comparison(drives):
    scene=bpy.data.scenes.new('04 • Drives from astern')
    studio(scene)
    scene.render.resolution_x,scene.render.resolution_y=1660,570
    aim=Vector((3.1,0,2.6))
    q=camera(scene,aim,(17,-19,8.7),36)
    right,up,back=(q@Vector(axis) for axis in ((1,0,0),(0,1,0),(0,0,1)))
    for i,drive in enumerate(drives):
        spot=(i-1)*11.75*right
        instance(scene.collection,drive,drive.name+' • inspection',spot)
        typeface(scene.collection,drive.name.split(' | ')[1].upper(),.56,'caption',
                 aim+spot-4.94*up+6*back,q.to_euler())
    ground=Part('Drive stand • floor')
    ground.box(0,0,-2.07,160,160,.32,'stage')
    ground.finish(scene.collection,0)
    for name,offset,power,size,color in [
        ('Housings',(4,-13,16),22500,14,(1,.92,.78)),
        ('Exhaust faces',(17,4,8),15500,13,(.77,.90,1)),
        ('Rim',(-6,12,15),18000,12,(.72,.85,1))
    ]:
        illumination(scene,'Drive stand • '+name,aim,power,size,color,offset)
    return scene


def profile_comparison(assets,family):
    is_bow=family==0
    scene=bpy.data.scenes.new('05 • Bow profiles' if is_bow else '06 • Bay profiles')
    studio(scene)
    scene.view_settings.exposure+=.35
    scene.render.resolution_x,scene.render.resolution_y=1700,1280
    aim=Vector((0,0,2.7))
    offset=Vector((-28,-66,32))
    q=camera(scene,aim,offset,47.4)
    right,up,back=(q@Vector(axis) for axis in ((1,0,0),(0,1,0),(0,0,1)))
    away=Vector((-offset.x,-offset.y,0)).normalized()
    def position(x,y):
        return aim+right*x+away*(y/away.dot(up))
    for i,module in enumerate(assets[family]):
        name=module.name.split(' | ')[1]
        row=(1-i)*11.4
        detail=instance(scene.collection,module,name+' • detail',(0,0,0))
        detail.rotation_euler.z=math.radians(28 if is_bow else 5)
        focus=Vector((-4.3,0,2.7) if is_bow else (0,0,3.24))
        detail.location=position(-16.5,row)-detail.rotation_euler.to_quaternion()@focus
        origin=position(7.9,row)-Vector((-.65,0,2.7))
        ship=[group[0] for group in assets]
        ship[family]=module
        for mod,dx in zip(ship,(-JOINT,0,JOINT)):
            instance(scene.collection,mod,name+' • '+mod.name,origin+Vector((dx,0,0)))
        typeface(scene.collection,name.upper(),.72,'caption',
                 position(-16.5,row)-up*(4.70 if is_bow else 5.49)+back*6,q.to_euler())
    floor=Part(('Bow' if is_bow else 'Bay')+' comparison • deck')
    floor.box(0,0,-2.05,220,220,.42,'stage')
    floor.finish(scene.collection,0)
    hangar_lights(scene)
    return scene


def fleet_scene(assets):
    scene=bpy.data.scenes.new('03 • Fleet — 27 ships')
    studio(scene)
    scene.render.resolution_x,scene.render.resolution_y=2400,2400
    scene.cycles.samples=12
    scene.frame_end=4
    aim=Vector((0,0,2.7))
    direction=Vector((-33,-138,86))
    q=camera(scene,aim,direction,124)
    overview=scene.camera
    overview.name='Fleet • all 27'
    overview.data.clip_end=450
    scene.timeline_markers.new('All 27',frame=1).camera=overview
    right=q@Vector((1,0,0))
    up=q@Vector((0,1,0))
    away=Vector((-direction.x,-direction.y,0)).normalized()

    # All hulls occupy the same deck height. Project the row spacing onto the deck
    # so doors, exhausts and silhouettes stay separate in the overview camera.
    def deck_point(x,y,z=0):
        base=Vector((0,0,z))
        return base+right*x+away*((y-(base-aim).dot(up))/away.dot(up))

    labels=bpy.data.collections.new('Fleet • labels')
    scene.collection.children.link(labels)
    def label(body,x,y,size):
        typeface(labels,body,size,'caption',deck_point(x,y),q.to_euler())

    columns=(-28,4,36)
    for x,drive in zip(columns,assets[2]):
        label('ХВОСТ  /  '+drive.name.split(' | ')[1].upper(),x,57,1.35)
    for nose_i,nose in enumerate(assets[0]):
        nose_name=nose.name.split(' | ')[1]
        group=bpy.data.collections.new('Fleet • '+nose_name)
        scene.collection.children.link(group)
        row_middle=35-37*nose_i
        for bay_i,bay in enumerate(assets[1]):
            y=row_middle+(1-bay_i)*11.5
            bay_name=bay.name.split(' | ')[1]
            label(nose_name.upper(),-54,y+.65,1.44)
            label(bay_name,-54,y-1.25,1.18)
            for x,drive in zip(columns,assets[2]):
                drive_name=drive.name.split(' | ')[1]
                root=bpy.data.objects.new(f'{nose_name} / {bay_name} / {drive_name}',None)
                group.objects.link(root)
                root.location=deck_point(x,y,2.7)-Vector((-.7,0,2.7))
                root.empty_display_size=1
                for asset,offset in zip((nose,bay,drive),(-JOINT,0,JOINT)):
                    obj=instance(group,asset,asset.name,(offset,0,0))
                    obj.parent=root
        focus=deck_point(3.5,row_middle,2.7)
        camera(scene,focus,direction,98)
        scene.camera.name='Fleet • '+nose_name+' • nine'
        # Isolate the three rows in depth while keeping every whole hull in view.
        scene.camera.data.clip_start=direction.length-30
        scene.camera.data.clip_end=direction.length+30
        scene.timeline_markers.new(nose_name+' • 9',frame=2+nose_i).camera=scene.camera
    scene.camera=overview
    scene.frame_set(1)
    floor=Part('Fleet • hangar deck')
    floor.box(0,0,-2.05,430,430,.48,'stage')
    floor.finish(scene.collection,0)
    hangar_lights(scene)
    return scene


def hangar_lights(scene):
    for name,direction_to_source,power,size,color in [
        ('Hangar • key',(-.45,-.8,1.25),2.9,24,(1,.90,.75)),
        ('Hangar • fill',(-1,-.5,.42),.95,40,(.64,.82,1)),
        ('Hangar • rim',(.64,.8,1),2.2,18,(.74,.90,1))
    ]:
        data=bpy.data.lights.new(name,'SUN')
        data.energy,data.angle,data.color=power,math.radians(size),color
        sun=bpy.data.objects.new(name,data)
        scene.collection.objects.link(sun)
        sun.rotation_euler=(-Vector(direction_to_source)).to_track_quat('-Z','Y').to_euler()
        sun.location=(0,0,15)


def show_fleet(scene):
    bpy.context.window.scene=scene
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active
            sp.overlay.show_overlays=False
            sp.shading.color_type='MATERIAL'
            sp.camera=scene.camera
            sp.region_3d.view_rotation=scene.camera.rotation_euler.to_quaternion()
            sp.region_3d.view_distance=134
            sp.region_3d.view_location=(0,0,2.7)
            sp.region_3d.view_perspective='CAMERA'
            sp.region_3d.view_camera_zoom=0


def build():
    if not bpy.app.background:
        raise RuntimeError('Build in a fresh Blender background process')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global M
    colors={'black':('141D21',.20),'joint':('292C31',.25),'rim':('44434B',.35),'steel':('6B6A71',.46),
            'forest':('2E443B',.10),'moss':('425B3C',.13),'olive':('667B46',.16),'sage':('869866',.12),
            'door':('92796C',.22),'warm':('AD907D',.18),'porcelain':('C4A99B',.16),'chip':('694831',.10),
            'wear':('90815D',.15),'ochre':('DA891C',.23),'hazard':('FFBB30',.13),'stencil':('D8CF9F',.08),'stage':('192A35',.04)}
    M={k:material(k,*args,painted=k in ('moss','olive','sage','door','forest')) for k,args in colors.items()}
    for k,color,em in [('lime','C4FA0D',4.2),('canopy','B7E610',1.4),('lemon','DCFC3E',2.1),
                       ('amber','FF970D',5.6),('caption','D5E5DA',1.25)]:
        M[k]=material(k,color,.12,em)
    groups=[('Bow',('Kite','Mastiff','Mole'),fuselage_nose),('Bay',('Relay','Truss','Reservoir'),midsection),
            ('Drive',('Vector','Kestrel','Halo'),aft)]
    assets=[]
    for family,names,builder in groups:
        variants=[]
        for i,name in enumerate(names):
            col=bpy.data.collections.new(f'{family} 0{i+1} | {name}')
            col.asset_mark()
            col.asset_data.description=f'Enemy dropship {family.lower()} module. Meters, bow along -X, boarding side -Y.'
            col.asset_data.tags.new(family)
            col['family'],col['variant']=family,i+1
            builder(col,i)
            if family=='Bay':
                coupling_face(col,-JOINT,1);coupling_face(col,JOINT,-1)
            else:
                coupling_face(col,0,-1 if family=='Bow' else 1)
            paint_wear(col,100*len(assets)+i)
            if family=='Bow':
                mark(col,f'Q / 0{i+1}',-.74,-2.936,2.21,.18)
            elif family=='Bay':
                mark(col,f'QX - 2{i+1}',-3.80,-3.475,.74,.23)
            variants.append(col)
        assets.append(variants)
    hero=bpy.context.scene
    hero.name='01 • Boarding ship'
    review_stage(hero)
    assembly=bpy.data.collections.new('Dropship • assembly')
    hero.collection.children.link(assembly)
    for family,variants,x in zip(groups,assets,(-JOINT,0,JOINT)):
        instance(assembly,variants[0],'SHIP_'+family[0],(x,0,0))
    hero['assembly_seed']=0
    txt=bpy.data.texts.new('Assemble from seed.py')
    txt.write('''"""Change assembly_seed in the Boarding ship scene, then Run Script. Zero restores the reference ship."""
import bpy
import random

scene = bpy.data.scenes['01 • Boarding ship']
seed = int(scene['assembly_seed'])
rng = random.Random(seed)
for family in ('Bow', 'Bay', 'Drive'):
    options = sorted((c for c in bpy.data.collections if c.get('family') == family), key=lambda c: c['variant'])
    scene.objects['SHIP_' + family].instance_collection = rng.choice(options) if seed else options[0]
''')
    sheet=module_sheet(assets)
    fleet=fleet_scene(assets)
    tails=drive_comparison(assets[2])
    bows=profile_comparison(assets,0)
    bays=profile_comparison(assets,1)
    show_fleet(fleet)
    # Verify the two interfaces and the actual moving leaf meshes across every combination.
    def point(col,prefix):
        return next(o for o in col.objects if o.type=='EMPTY' and o.name.startswith(prefix)).location.copy()
    for nose,bay,tail in product(*assets):
        assert (point(nose,'Centre coupling')+Vector((-JOINT,0,0))-point(bay,'Nose coupling')).length<.0001
        assert (point(tail,'Centre coupling')+Vector((JOINT,0,0))-point(bay,'Tail coupling')).length<.0001
        leaves=[o for o in bay.objects if o.name.startswith('Boarding leaf')]
        assert len(leaves)==2
        for o in leaves:
            coords=[v.co for v in o.data.vertices]
            dims=[max(p[i] for p in coords)-min(p[i] for p in coords) for i in range(3)]
            assert all(abs(a-b)<.0001 for a,b in zip(dims,(2.25,DEPTH,HEIGHT))),dims
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT),compress=True)
    print(f'Validated {len(list(product(*assets)))} assemblies. Saved {OUTPUT}',flush=True)
    if '--preview' in sys.argv:
        for scene,name in [(hero,'enemy-dropship'),(sheet,'enemy-dropship-modules'),(fleet,'enemy-dropship-fleet'),
                           (tails,'enemy-dropship-drives'),(bows,'enemy-dropship-bows'),(bays,'enemy-dropship-bays')]:
            scene.render.filepath=str(PREVIEWS/(name+'.png'))
            bpy.ops.render.render(scene=scene.name,write_still=True)


if __name__=='__main__':
    build()
