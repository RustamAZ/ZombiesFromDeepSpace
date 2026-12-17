"""Build the standalone high-detail ammunition room in a fresh Blender process.

blender -b --factory-startup -P tools/blender/build_ammo_storage.py -- --preview
Local +Y leads to the reactor. Z=0 is the reactor deck datum.
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


sys.path.insert(0, str(Path(__file__).resolve().parent))
from ammo_storage_mesh import Panels, clipped, xy, section, transverse
from ammo_storage_decor import DECOR, build_storage_decor
from ammo_storage_soda import build_soda_machine
from ammo_storage_motion import soda_purchase
from ammo_storage_feeder import build_feeder
import ammo_storage_workbench as bench
import ammo_storage_barricade as barricade


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'art/models/Ammo_Storage_High.blend'
PREVIEWS = ROOT / 'docs/previews'
LOW = -2.0
RAMP_FOOT = -4.6
LANDING = 2.8
LANE_EDGE = 4.42
REACTOR_Y = 8.0
# Use the original receiving deck's tile pitch so new rows match existing seams.
TILE_WIDTH = 16 / 6
TILE_DEPTH = 1.7
STORAGE_EDGE = 7.68
STORAGE_DEPTH = 1.22  # Rack depth 1.12 m plus clearance on both sides.
WALL_RELIEF = .28
HALF_WIDTH = STORAGE_EDGE + STORAGE_DEPTH + WALL_RELIEF
BOARDING_Y = RAMP_FOOT - 3 * TILE_DEPTH
MID_Y = (BOARDING_Y + REACTOR_Y) / 2
SIDE_BAYS = tuple(BOARDING_Y + (REACTOR_Y-BOARDING_Y)*k/4 for k in range(5))
SIDE_POSTS = (BOARDING_Y+.16, *SIDE_BAYS[1:-1], REACTOR_Y-.16)
STORAGE_STEPS = 4
CEILING = 5.5
DOOR_W = 4.2
DOOR_H = 3.0
WINDOW_HALF = 3.32
WINDOW_BOTTOM = 2.30
WINDOW_TOP = 4.16
WINDOW_GLASS = 'Boarding • observation glass'


def color(hex_value):
    srgb = [int(hex_value[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in srgb)


def paint(name, hex_value, roughness=.68, glow=0):
    mat = bpy.data.materials.new(name)
    rgb = (*color(hex_value), 1)
    mat.diffuse_color = rgb
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = rgb
    shader.inputs['Roughness'].default_value = roughness
    if glow:
        shader.inputs['Emission Color'].default_value = rgb
        shader.inputs['Emission Strength'].default_value = glow
    return mat


def wall_plane(wall):
    return {
        'port': lambda u, v, d: (-HALF_WIDTH+d, u, v),
        'starboard': lambda u, v, d: (HALF_WIDTH-d, 2*MID_Y-u, v),
        'reactor': lambda u, v, d: (u, REACTOR_Y-d, v),
        'boarding': lambda u, v, d: (-u, BOARDING_Y+d, v),
    }[wall]


def height(y):
    return LOW + 2 * min(1, max(0, (y-RAMP_FOOT)/(LANDING-RAMP_FOOT)))


def ramp_plane(x, y, d):
    return x, y, height(y)+d


def collection(scene, name):
    col = bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col


def chevron(p, plane, x, y, w, z, mat):
    points = [(x-w, y-.13), (x, y+.19), (x+w, y-.13), (x+w, y+.03),
              (x, y+.38), (x-w, y+.03)]
    p.prism(plane, points, z, z+.009, mat)


def deck_fasteners(p, x, y, z):
    for dx in (-.072,.072):
        p.panel(xy,x+dx-.023,x+dx+.023,y-.041,y+.041,z,z+.005,steel,.012)


def tile_deck(p, x0, x1, y0, y1, top, nx, ny):
    p.panel(xy, x0, x1, y0, y1, top-.28, top-.056, seam)
    for i in range(nx):
        for j in range(ny):
            a, b = x0+(x1-x0)*i/nx, x0+(x1-x0)*(i+1)/nx
            c, d = y0+(y1-y0)*j/ny, y0+(y1-y0)*(j+1)/ny
            p.panel(xy, a+.012, b-.012, c+.012, d-.012, top-.061, top,
                    (deck, deck, deck_alt, deck)[(i+3*j) % 4], .045)
            deck_fasteners(p,a+.19,c+.14,top)


def build_decks():
    p = Panels('Decks • lower receiving floor and upper gallery')
    for y0,y1,z in ((BOARDING_Y,RAMP_FOOT,LOW),(LANDING,REACTOR_Y,0)):
        core_width=3*TILE_WIDTH
        tile_deck(p,-core_width,core_width,y0,y1,z,6,3)
        tile_deck(p,-HALF_WIDTH,-core_width,y0,y1,z,1,3)
        tile_deck(p,core_width,HALF_WIDTH,y0,y1,z,1,3)
    tile_deck(p, -LANE_EDGE, LANE_EDGE, RAMP_FOOT, LANDING, LOW, 4, 3)
    # The upper gallery has a solid front. Both ramps meet its walking surface.
    p.panel(transverse, -LANE_EDGE, LANE_EDGE, LOW-.25, -.08, LANDING, LANDING+.4, deep)
    for i in range(4):
        x = -LANE_EDGE + i*LANE_EDGE/2
        p.panel(transverse, x+.045, x+LANE_EDGE/2-.045, LOW+.12, -.29,
                LANDING-.04, LANDING+.02, teal, .14)
        p.panel(transverse, x+.22, x+LANE_EDGE/2-.22, LOW+.38, -.51,
                LANDING-.065, LANDING-.035, deep, .16)
    p.panel(transverse, -LANE_EDGE, LANE_EDGE, -.34, -.09, LANDING-.105, LANDING, rail, .065)
    for x in (-3.26, 0, 3.26):
        p.panel(transverse, x-.57, x+.57, -.31, -.10, LANDING-.14, LANDING-.09, black, .065)
        p.panel(transverse, x-.42, x+.42, -.25, -.155, LANDING-.15, LANDING-.135, amber, .035)
    # Continue both ramp rails across the gallery lip, clear of the two feeder heads.
    lip = LANDING-.06
    end = LANDING-.16
    for x in (-2.34, -.78, .78, 2.34):
        p.panel(xy, x-.10, x+.10, lip-.09, lip+.16, -.11, .11, teal, .025)
        p.panel(xy, x-.047, x+.047, lip-.047, lip+.047, .08, height(end)+.68, rail, .018)
    for level, r, mat in ((.68, .062, cream), (.37, .028, steel)):
        z = height(end)+level
        p.panel(xy, -LANE_EDGE-r, LANE_EDGE+r, lip-r, lip+r, z-r, z+r, mat)
        for x in (-LANE_EDGE, LANE_EDGE):
            p.panel(xy, x-r, x+r, end, lip-r, z-r, z+r, mat)
    # Recessed amber strips outline the lower equipment bay.
    for s in (-1, 1):
        x = s*3.91
        p.panel(xy, x-.035, x+.035, -2.65, 2.42, LOW, LOW+.008, amber)
        p.panel(xy, min(x, s*3.23), max(x, s*3.23), -2.69, -2.62, LOW, LOW+.008, amber)
        # Recessed service trays in the lower deck flank the future row of crates.
        gx = s*4.16
        for j in range(4):
            y = -4.20 + 1.65*j
            p.panel(xy,gx-.102,gx+.102,y,y+1.33,LOW,LOW+.012,rail,.054)
            for k in range(8):
                u = y+.13+k*.15
                p.panel(xy,gx-.069,gx+.069,u,u+.056,LOW+.012,LOW+.018,black,.014)
        for j in range(4):
            x = s*(.50+.19*j)
            p.prism(xy,[(x-.09,-5.33),(x+.012,-5.33),(x+.11,-5.10),(x+.01,-5.10)],
                    LOW,LOW+.009,marking)
    p.finish(shell)

    for s, name in ((-1, 'Port'), (1, 'Starboard')):
        p = Panels(name+' • ramp and handrail', .017)
        a, b = sorted((s*LANE_EDGE, s*STORAGE_EDGE))
        p.prism(section, [(RAMP_FOOT, LOW-.20), (LANDING, LOW-.20),
                          (LANDING, -.06), (RAMP_FOOT, LOW-.06)], a, b, seam)
        for j in range(6):
            y = RAMP_FOOT+j*(LANDING-RAMP_FOOT)/6
            end = RAMP_FOOT+(j+1)*(LANDING-RAMP_FOOT)/6
            p.panel(ramp_plane, a+.008, b-.008, y+.012, end-.012, -.062, 0,
                    deck if j % 3 else deck_alt, .036)
        for edge in (s*(LANE_EDGE+.25), s*(STORAGE_EDGE-.08)):
            p.panel(ramp_plane, edge-.06, edge+.06, RAMP_FOOT+.06, LANDING-.06, 0, .017, orange, .04)
            p.panel(ramp_plane, edge-.018, edge+.018, RAMP_FOOT+.08, LANDING-.08, .017, .023, amber)
        for y in (-2.65, -2.25, .42):
            chevron(p, ramp_plane, s*6.10, y, .42, .003, marking)
        # Side of the raised lane also forms the edge of the feeder recess.
        edge = s*LANE_EDGE
        lo, hi = sorted((edge-.064, edge+.064))
        p.prism(section, [(RAMP_FOOT, LOW-.09), (LANDING, -.09),
                          (LANDING, .075), (RAMP_FOOT, LOW+.075)], lo, hi, rail)
        for idx in range(5):
            y = RAMP_FOOT+.16+(LANDING-RAMP_FOOT-.32)*idx/4
            z = height(y)
            p.panel(xy, lo-.036, hi+.036, y-.105, y+.105, z+.01, z+.15, teal, .025)
            p.panel(xy, lo+.017, hi-.017, y-.047, y+.047, z+.12, z+.68, rail, .018)
        for z, size, mat in ((.68, .062, cream), (.37, .028, steel)):
            p.prism(section, [(RAMP_FOOT+.16, height(RAMP_FOOT+.16)+z-size),
                              (LANDING-.16, height(LANDING-.16)+z-size),
                              (LANDING-.16, height(LANDING-.16)+z+size),
                              (RAMP_FOOT+.16, height(RAMP_FOOT+.16)+z+size)],
                    edge-size, edge+size, mat)
        p.finish(shell)

        # Flat stepped landings let crates sit level alongside the sloping lane.
        p = Panels(name+' • wall storage ledges', .016)
        inner, outer = sorted((s*STORAGE_EDGE, s*HALF_WIDTH))
        lip0,lip1 = sorted((s*STORAGE_EDGE, s*(STORAGE_EDGE+.14)))
        for j in range(STORAGE_STEPS):
            y0 = RAMP_FOOT + (LANDING-RAMP_FOOT)*j/STORAGE_STEPS
            y1 = RAMP_FOOT + (LANDING-RAMP_FOOT)*(j+1)/STORAGE_STEPS
            z = height(y1) + .10
            p.panel(xy,inner,outer,y0,y1,LOW-.20,z-.085,deep)
            p.panel(xy,inner,outer,y0+.01,y1-.01,z-.085,z,deck_alt,.045)
            p.panel(xy,lip0,lip1,y0+.10,y1-.10,z,z+.007,steel,.032)
        for y0,y1,z in ((BOARDING_Y,RAMP_FOOT,LOW),(LANDING,REACTOR_Y,0)):
            p.panel(xy,lip0,lip1,y0+.08,y1-.08,z,z+.007,steel,.032)
        p.finish(shell)


def slot_inlay(p, x, y):
    # Broken octagonal outline around a flat surface for player construction.
    for i in range(8):
        angle = (i+.5)*math.pi/4
        def pos(u, v, d):
            return (x+u*math.cos(angle)-v*math.sin(angle),
                    y+u*math.sin(angle)+v*math.cos(angle), d)
        p.panel(pos, .98, 1.10, -.36, .36, .001, .011, marking, .035)
        if i % 2 == 0:
            p.panel(pos, .65, .79, -.035, .035, .001, .009, stencil)
    p.panel(xy, x-.19, x+.19, y-.028, y+.028, .001, .010, stencil)
    p.panel(xy, x-.028, x+.028, y-.19, y+.19, .001, .012, stencil)


def side_walls():
    for wall in ('port', 'starboard'):
        w = wall_plane(wall)
        p = Panels(wall.title()+' • pressure wall')
        p.panel(w, BOARDING_Y, REACTOR_Y, LOW-.29, CEILING, -.32, 0, seam)
        for a,b in zip(SIDE_BAYS,SIDE_BAYS[1:]):
            mid = (a+b)/2
            p.panel(w, a+.02, b-.02, LOW-.05, CEILING-.55, -.015, .07, teal, .08)
            p.panel(w, a+.09, b-.09, LOW+.20, .88, .07, .15, deep, .15)
            p.prism(w, [(a+.10,1.12),(a+.36,.87),(mid+.45,.87),(mid+.66,1.10),
                        (b-.12,1.10),(b-.12,3.48),(b-.39,3.72),(a+.10,3.72)], .07,.155,cream)
            # Recessed wall relief, kept shallow against the two traffic lanes.
            p.panel(w, a+.36,b-.36,2.77,3.42,.155,.18, muted, .12)
            p.panel(w, a+.41,b-.41,2.81,3.38,.18,.188, sand, .09)
            for end in (a+.55,b-.55):
                p.panel(w,end-.034,end+.034,3.05,3.12,.188,.199,steel,.017)
            p.panel(w,mid-.51,mid+.51,2.94,3.24,.188,.211,steel,.065)
            p.panel(w,mid-.43,mid+.43,3.005,3.17,.211,.223,deep,.035)
            for j in range(3):
                h=mid-.30+.155*j
                p.panel(w,h,h+.088,3.065,3.12,.223,.229,ice,.014)
            p.panel(w, a+.29,a+.73,1.21,1.28,.155,.17,orange,.022)
            for j in range(3):
                x = b-.42-.13*j
                p.prism(w, [(x-.04,1.28),(x+.012,1.28),(x+.093,1.45),(x+.041,1.45)],
                        .155,.17, steel)
            p.panel(w, a+.12,b-.12,3.83,4.28,.07,.16,deep,.10)
        for y in SIDE_POSTS:
            p.panel(w,y-.19,y+.19,LOW,4.05,.07,.235,rail,.07)
            p.panel(w,y-.14,y+.14,.51,3.54,.235,.277,sand,.055)
            p.panel(w,y-.16,y+.16,3.5,3.77,.235,.28,orange,.04)
        p.finish(shell)


def cartridge_glyph(p, w, mid, z, d):
    for j in (-1, 0, 1):
        x = mid+.23*j
        p.prism(w, [(x-.067,z),(x+.067,z),(x+.067,z+.26),
                    (x,z+.42),(x-.067,z+.26)], d,d+.009, marking)
        p.panel(w,x-.067,x+.067,z-.075,z-.025,d,d+.009,marking)


def wall_wing(p, w, side, inner, outer, bottom, top, back, front, mat, cut, window):
    profile = clipped(inner, outer, bottom, top, cut)
    if window:
        notch = [(inner, WINDOW_TOP), (WINDOW_HALF, WINDOW_TOP),
                 (WINDOW_HALF, WINDOW_BOTTOM), (inner, WINDOW_BOTTOM)]
        # The clipped profile closes down its inner edge after the upper corner.
        index = len(profile)-1 if cut else len(profile)
        profile[index:index] = notch
    p.prism(w, [(side*x,z) for x,z in profile], back, front, mat)


def boarding_window():
    w = wall_plane('boarding')
    frame = bpy.data.meshes.new('Boarding • observation port frame')
    bands = [
        # Half width adjustment, base/top adjustment, corner cut, depth, next face.
        (.06, .06, .068, -.35, deep),
        (.06, .06, .068, .08, steel),
        (.15, .14, .24, .12, sand),
        (.09, .09, .29, .21, sand),
        (-.10, -.10, .29, .21, rail),
        (-.18, -.18, .27, .14, deep),
        (-.21, -.21, .25, .09, cyan_lens),
        (-.255, -.255, .24, .075, deep),
        (-.28, -.28, .235, -.005, deep),
        (-.28, -.28, .235, -.35, rail),
    ]
    verts, faces = [], []
    for dx,dz,cut,depth,mat in bands:
        outline = clipped(-WINDOW_HALF-dx, WINDOW_HALF+dx, WINDOW_BOTTOM-dz, WINDOW_TOP+dz, cut)
        verts.extend(w(x,z,depth) for x,z in outline)
        if mat.name not in frame.materials:
            frame.materials.append(mat)
    for i in range(len(bands)):
        a, b = 8*i, 8*((i+1) % len(bands))
        for j in range(8):
            k = (j+1) % 8
            faces.append((a+j,a+k,b+k,b+j))
    frame.from_pydata(verts, [], faces)
    for face in frame.polygons:
        face.material_index = frame.materials.find(bands[face.index//8][-1].name)
    frame.update()
    shell.objects.link(bpy.data.objects.new(frame.name,frame))

    # Share the transparent exterior-door/window shader with the reactor.
    with bpy.data.libraries.load(str(ROOT/'art/models/Reactor_Room_Mobile.blend')) as (_, dst):
        dst.materials = ['Reactor • exterior glazing']
    pane = bpy.data.meshes.new(WINDOW_GLASS)
    outline = clipped(-WINDOW_HALF+.27,WINDOW_HALF-.27,WINDOW_BOTTOM+.27,WINDOW_TOP-.27,.24)
    pane.from_pydata([w(x,z,-.055) for x,z in outline],[],[tuple(range(8))])
    pane.materials.append(dst.materials[0])
    pane.update()
    shell.objects.link(bpy.data.objects.new(WINDOW_GLASS,pane))


def end_wall(name, floor):
    w = wall_plane(name)
    p = Panels(name.title()+' • docking bulkhead and open jambs')
    hw = DOOR_W/2
    edge = HALF_WIDTH-.06
    window = name == 'boarding'
    for side in (-1, 1):
        def side_polygon(points, back, front, mat):
            p.prism(w, [(side*x, z+floor) for x,z in points], back, front, mat)
        wall_wing(p,w,side,hw,HALF_WIDTH,floor-.28,CEILING,-.34,0,deep,0,window)
        wall_wing(p,w,side,hw+.38,HALF_WIDTH-.05,floor+.15,CEILING-.18,0,.072,teal,.10,window)
        side_polygon([(2.48,.99),(2.69,.78),(5.48,.78),(5.78,1.05),(edge,1.05),
                      (edge,3.50),(edge-.31,3.79),(2.48,3.79)], .07,.175,cream)
        side_polygon([(2.56,.16),(edge,.16),(edge,.88),(5.72,.88),
                      (5.43,.61),(2.77,.61),(2.56,.79)],.07,.19,muted)
        side_polygon([(2.57,.19),(4.70,.19),(4.53,.38),(2.70,.38)],.19,.207,rail)
        # Frame intrudes only outside the clear 4.2 x 3 m rectangle.
        side_polygon([(hw,0),(hw+.44,0),(hw+.44,2.86),(hw+.68,3.19),
                      (hw+.68,3.43),(hw+.42,3.65),(hw+.12,3.65),(hw,3.45)],0,.32,sand)
        side_polygon([(hw+.07,.10),(hw+.16,.10),(hw+.16,2.88),(hw+.07,3.04)],
                     .32,.345,steel)
        side_polygon([(hw+.22,1.37),(hw+.38,1.37),(hw+.38,2.13),(hw+.22,2.13)],
                     .32,.37, amber)
        mid = side*4.52
        p.panel(w,mid-.73,mid+.73,floor+1.73,floor+2.90,.175,.21,deep,.16)
        cartridge_glyph(p,w,mid,floor+2.13,.211)
        p.panel(w,mid-.45,mid+.45,floor+1.88,floor+1.93,.21,.222,orange,.018)
        # Segmented armour beneath the rack emblem, with a luminous kick strip.
        p.panel(w,mid-.86,mid+.86,floor+.12,floor+.51,.209,.25,rail,.08)
        p.panel(w,mid-.56,mid+.56,floor+.235,floor+.32,.25,.273,ice,.028)
        top = CEILING-.24
        a,b=sorted((side*2.83,side*edge))
        p.prism(w,[(a,top-.81),(a+.23,top-1.05),(b-.38,top-1.05),
                   (b,top-.73),(b,top),(a,top)],.075,.18,sand)
        p.panel(w,a+.38,b-.38,top-.83,top-.74,.18,.192,muted,.027)
        for xx in (a+.30,b-.30):
            p.panel(w,xx-.045,xx+.045,top-.32,top-.23,.18,.201,steel,.021)
        mid = side*(HALF_WIDTH-1.38)
        p.panel(w,mid-.54,mid+.54,floor+2.63,floor+3.26,.175,.22,rail,.095)
        for j in range(3):
            z=floor+2.74+.16*j
            p.panel(w,mid-.41,mid+.41,z,z+.065,.22,.23,black,.026)
    head = floor+DOOR_H
    if window:
        p.panel(w,-hw,hw,head,WINDOW_BOTTOM,-.34,.03,deep)
        p.panel(w,-hw,hw,WINDOW_TOP,CEILING,-.34,.03,deep)
        boarding_window()
    else:
        p.panel(w,-hw,hw,head,CEILING,-.34,.03,deep)
    p.prism(w,[(-hw,head),(hw,head),(hw,head+.46),(hw+.12,head+.65),
               (-hw-.12,head+.65),(-hw,head+.46)],.03,.317,sand)
    p.panel(w,-hw+.09,hw-.09,head+.04,head+.30,.317,.342,rail,.055)
    for i in range(5):
        u=(i-2)*.32
        p.prism(w,[(u-.135,head+.09),(u+.045,head+.09),(u+.14,head+.25),
                   (u-.04,head+.25)],.342,.351,amber)
    p.panel(w,-1.00,1.00,head+.68,head+1.07,.032,.17,rail,.09)
    p.panel(w,-.78,.78,head+.77,head+.98,.17,.21,orange,.06)
    p.panel(w,-.64,.64,head+.81,head+.94,.21,.224,honey,.045)
    p.finish(shell)


def roof_structure():
    p = Panels('Crown • folded roof bays, arches and strip lights', .026)
    p.panel(xy,-HALF_WIDTH-.32,HALF_WIDTH+.32,BOARDING_Y-.3,REACTOR_Y+.3,
            CEILING+.05,CEILING+.28,deep)
    for k,(a,b) in enumerate(zip(SIDE_BAYS,SIDE_BAYS[1:])):
        for i in range(4):
            bay_width=HALF_WIDTH/2
            x=-HALF_WIDTH+i*bay_width
            p.panel(xy,x+.025,x+bay_width-.025,a+.025,b-.025,CEILING,CEILING+.07,
                    deep if (i+k)%3 else teal,.12)
            # Service hatch sits flush in the ceiling, framed by the cross ribs.
            mx,my=x+bay_width/2,(a+b)/2
            p.panel(xy,mx-.85,mx+.85,my-.94,my+.94,5.464,5.50,rail,.16)
            p.panel(xy,mx-.79,mx+.79,my-.88,my+.88,5.45,5.464,teal,.13)
            for j in (-1,1):
                p.panel(xy,mx-.40,mx+.40,my+.57*j-.035,my+.57*j+.035,
                        5.438,5.45,deep,.022)
        for side in (-1,1):
            def mirror(poly, begin, end, mat):
                p.prism(transverse,[(side*(HALF_WIDTH-inset),z) for inset,z in poly],begin,end,mat)
            mirror([(1.87,5.50),(-.1,5.50),(-.1,3.93),(.12,3.93),(1.87,5.23)],
                   a+.025,b-.025,teal)
            # Fixture face follows the sloping haunch and points into the room.
            def angled(u,v,d):
                return (side*(HALF_WIDTH-.96+.80*v-.60*d),u,4.56-.60*v-.80*d)
            mid=(a+b)/2
            p.panel(angled,mid-.94,mid+.94,-.37,.37,-.1,.11,rail,.13)
            p.panel(angled,mid-.81,mid+.81,-.285,.285,.11,.16,orange,.09)
            p.panel(angled,mid-.69,mid+.69,-.20,.20,.16,.178,honey,.055)
    for y in SIDE_POSTS:
        p.panel(xy,-HALF_WIDTH+1.69,HALF_WIDTH-1.69,y-.155,y+.155,5.23,5.53,rail,.065)
        p.panel(xy,-2.1,2.1,y-.168,y+.168,5.17,5.30,teal,.06)
        for s in (-1,1):
            p.prism(transverse,[(s*(HALF_WIDTH-inset),z) for inset,z in
                    [(2.21,5.52),(-.12,5.52),(-.12,3.58),(.27,3.58),
                     (.41,3.95),(1.97,5.10),(2.21,5.17)]], y-.18,y+.18,sand)
    p.finish(crown)


def anchor(name, xyz, size=.42):
    obj = bpy.data.objects.new(name,None)
    sockets.objects.link(obj)
    obj.empty_display_type = 'ARROWS'
    obj.empty_display_size = size
    obj.location = xyz
    return obj


def camera(name, at, target, lens):
    data = bpy.data.cameras.new(name)
    obj = bpy.data.objects.new(name,data)
    review.objects.link(obj)
    obj.location = at
    obj.rotation_euler = (Vector(target)-Vector(at)).to_track_quat('-Z','Y').to_euler()
    data.lens, data.clip_start = lens,.05
    return obj


def area(name, at, target, rgb, power, size, height=None):
    light = bpy.data.lights.new(name,'AREA')
    light.energy, light.size = power,size
    light.shape = 'DISK' if height is None else 'RECTANGLE'
    if height is not None:
        light.size_y = height
    light.color = color(rgb)
    obj = bpy.data.objects.new(name,light)
    review.objects.link(obj)
    obj.location=at
    obj.rotation_euler=(Vector(target)-Vector(at)).to_track_quat('-Z','Y').to_euler()
    return obj


def workbench_module(scene):
    socket=anchor(bench.ANCHOR,bench.ORIGIN)
    bench.build_workbench(scene,socket,paint)
    for name,at,target,tint,power,w,h in [
        ('shelf wash',(0,-.58,2.306),(0,-.72,1.17),'FFAD54',18,1.1,.15),
        ('header wash',(0,-.69,3.04),(0,-.52,2.42),'FFB868',12,1.08,.15),
        ('soft fill',(.95,-2.97,3.11),(0,-.52,1.36),'D6E9FF',105,2.45,2.1),
        ('cubby light',(.89,-.92,.843),(.89,-.81,.28),'DCFF59',2.7,.52,.10)]:
        area('Bench • '+name,at,target,tint,power,w,h).parent=socket
    return camera('10 • Barricade workbench',(3.24,1.46,2.95),(7.04,5.86,1.57),29)


def barricade_examples(scene,asset,preview):
    # Sample poses only. All five sections can be translated and rotated freely.
    preview.location=(-6.14,RAMP_FOOT-.44,LOW)
    examples=collection(scene,barricade.EXAMPLES)
    examples.hide_render=True
    barricade.place(examples,asset,'Example • ramp',(6.14,RAMP_FOOT-.44,LOW))
    row=scene.objects['Feeder_CrateRow']
    for side in (-1,0,1):
        barricade.place(examples,asset,f'Example • feeder {side}',
                        row.location+Vector((side*barricade.PITCH,0,0)))
    return camera('12 • Barricade placement',(0,-9.3,4.54),(0,-3.09,-1.56),13.2)


def barricade_module(scene):
    asset,preview=barricade.build_barricade(scene,paint)
    placement_view=barricade_examples(scene,asset,preview)
    area('Port ramp • soft fill',(-5.7,-7.87,.52),(-6.14,-5.04,-1.45),'FFE2C8',88,2.6,1.6)
    return camera('11 • Scrap barricade',(-5.67,-9.22,-.49),(-6.14,-5.04,-1.47),39),placement_view


def warehouse_lighting():
    # Match the eight emitters to the angled fixtures above the stock and ramps.
    for s in (-1,1):
        for k,(a,b) in enumerate(zip(SIDE_BAYS,SIDE_BAYS[1:])):
            y=(a+b)/2
            at=(s*(HALF_WIDTH-1.10),y,4.36)
            area(f'Bay lamp {s} {k}',at,(at[0]-s*2.1,y,.18),'FFCA79',270,1.43,.52)
        # Flush light strips graze the deck and the railing along their length.
        y=(RAMP_FOOT+LANDING)/2
        slope=math.atan2(-LOW,LANDING-RAMP_FOOT)
        for i,x in enumerate((LANE_EDGE+.25,STORAGE_EDGE-.08)):
            at=(s*x,y,height(y)+.12)
            strip=area(f'Ramp strip {s} {i}',at,(at[0],y+.2,at[2]-1),
                       'FF931D',36,.075,(LANDING-RAMP_FOOT-.16)/math.cos(slope))
            strip.rotation_euler=(slope,0,0)
            strip.data.specular_factor=0
        area(f'Receiving strip {s}',(s*3.91,-.115,LOW+.11),(s*3.91,-.115,LOW),
             'FF991F',23,.07,5.07).data.specular_factor=0
    area('Receiving floor • soft fill',(0,-4.2,4.9),(0,-1.5,LOW),'BBC8FF',430,6.4)
    area('Upper deck • soft fill',(0,1.8,4.7),(0,5.9,0),'EADBF2',325,4.2)
    area('Crown • cool bounce',(0,.2,2.85),(0,.5,5.5),'A9B9D2',160,7.0)
    area('Bulkhead • amber wash',(0,7.15,4.44),(0,7.94,2.1),'FFAE44',85,1.6,.55)


def lamp_glow(scene):
    tree=bpy.data.node_groups.new('Warehouse • lamp diffusion','CompositorNodeTree')
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    source=tree.nodes.new('CompositorNodeRLayers')
    glow=tree.nodes.new('CompositorNodeGlare')
    glow.inputs['Type'].default_value='Fog Glow'
    glow.inputs['Threshold'].default_value=1.15
    glow.inputs['Strength'].default_value=.42
    glow.inputs['Size'].default_value=.32
    result=tree.nodes.new('NodeGroupOutput')
    source.location=(-280,0)
    result.location=(240,0)
    tree.links.new(source.outputs['Image'],glow.inputs['Image'])
    tree.links.new(glow.outputs['Image'],result.inputs['Image'])
    scene.compositing_node_group=tree


def space_view(world):
    # Camera rays see the game panorama. Keep the room's existing ambient light.
    nodes, links = world.node_tree.nodes, world.node_tree.links
    output = next(n for n in nodes if n.type=='OUTPUT_WORLD' and n.is_active_output)
    room_light = output.inputs['Surface'].links[0].from_socket
    env = nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(str(ROOT/'public/assets/images/environment/space-panorama-voxel-v5-dense.png'),
                                     check_existing=True)
    env.image.pack()
    env.interpolation = 'Closest'
    sky = nodes.new('ShaderNodeBackground')
    mixer = nodes.new('ShaderNodeMixShader')
    paths = nodes.new('ShaderNodeLightPath')
    links.new(env.outputs['Color'],sky.inputs['Color'])
    links.new(paths.outputs['Is Camera Ray'],mixer.inputs[0])
    links.new(room_light,mixer.inputs[1])
    links.new(sky.outputs[0],mixer.inputs[2])
    links.new(mixer.outputs[0],output.inputs['Surface'])


def validate(scene):
    bpy.context.view_layer.update()
    # Match the inner lip of each ramp and keep enemy blockers continuous.
    half_blocker=barricade.BLOCKER_WIDTH/2
    assert 2*half_blocker >= 3.0 and barricade.WIDTH <= barricade.PITCH <= 2*half_blocker
    assert barricade.PITCH+half_blocker >= LANE_EDGE-.064
    deps = bpy.context.evaluated_depsgraph_get()
    def ray(start, end):
        delta = Vector(end)-Vector(start)
        return scene.ray_cast(deps,Vector(start),delta.normalized(),distance=delta.length)
    for x in (-2.72,0,2.72):
        for z in (WINDOW_BOTTOM+.43,(WINDOW_BOTTOM+WINDOW_TOP)/2,WINDOW_TOP-.43):
            end=(x,BOARDING_Y-.8,z)
            hit,loc,_,_,obj,_=ray((x,BOARDING_Y+.8,z),end)
            assert hit and obj.name==WINDOW_GLASS, 'Expected transparent pane'
            assert not ray((x,loc.y-.01,z),end)[0], 'Hull blocks the view through the glass'
    for port_y, z in ((BOARDING_Y,LOW),(REACTOR_Y,0)):
        for x in (-2.09,0,2.09):
            for h in (.02,2.99):
                assert not ray((x,port_y-.6,z+h),(x,port_y+.6,z+h))[0], 'Port aperture blocked'
    for s in (-1,1):
        for y in (BOARDING_Y+.4,-6., RAMP_FOOT+.07,-3.,-1.,1.,LANDING-.07,3.13,6.2):
            z=height(y)
            # Both lanes turn towards the door between the two corner stations.
            lane=(1.53,3.03,4.53) if y>LANDING+1.5 else (4.64,6.14,7.64)
            for x in lane:
                hit, loc, *_ = ray((s*x,y,z+.25),(s*x,y,z-.12))
                assert hit and abs(loc.z-z)<.035, 'Ramp/deck height discontinuity'
            for h in (.16,1.,1.8):
                assert not ray((s*lane[0],y,z+h),(s*lane[-1],y,z+h))[0], '3 m lane obstructed'
        # Sweep the 3 m cross-section through the turn off each ramp.
        for i in range(19):
            angle=i*math.pi/36
            end_x=4.64+3*math.cos(angle)
            end_y=LANDING+3*math.sin(angle)
            for h in (.16,1.,1.8):
                assert not ray((s*4.64,LANDING,h),(s*end_x,end_y,h))[0], 'Ramp turn obstructed'
        side_name='Port' if s<0 else 'Starboard'
        ledge=scene.objects[side_name+' • wall storage ledges'].evaluated_get(deps)
        for j in range(STORAGE_STEPS):
            run=(LANDING-RAMP_FOOT)/STORAGE_STEPS
            y0=RAMP_FOOT+run*j
            z=height(y0+run)+.1
            for y in (y0+.12,y0+run/2,y0+run-.12):
                for x in (STORAGE_EDGE+.04, STORAGE_EDGE+STORAGE_DEPTH-.04):
                    hit,loc,normal,_=ledge.ray_cast((s*x,y,z+.25),(0,0,-1),distance=.37)
                    assert hit and abs(loc.z-z)<.02 and normal.z>.99, 'Storage ledge uneven'
        start=(s*3.26,4.05,1.35)
        for end in ((s*6.13,-4.85,LOW+1.35),(s*1.5,BOARDING_Y+.3,LOW+1.35)):
            assert not ray(start,end)[0], 'Shell obscures sightline from turret socket'
    for obj in scene.collection.children[bench.COLLECTION].objects:
        points=[obj.matrix_world @ v.co for v in obj.data.vertices]
        assert all(LANE_EDGE < v.x < HALF_WIDTH-WALL_RELIEF and
                   LANDING < v.y < REACTOR_Y-.19 for v in points), 'Bench outside corner: '+obj.name
        assert all(v.x > STORAGE_EDGE or v.y > LANDING+1.5 for v in points), 'Ramp exit obstructed'
    for obj in scene.collection.children[DECOR].all_objects:
        corners=[obj.matrix_world @ Vector(v) for v in obj.bound_box]
        xmin=min(abs(v.x) for v in corners)
        xmax=max(abs(v.x) for v in corners)
        ymin=min(v.y for v in corners)
        ymax=max(v.y for v in corners)
        assert STORAGE_EDGE < xmin and xmax < HALF_WIDTH-WALL_RELIEF, 'Stock outside side bay: '+obj.name
        if 'rack' in obj.name:
            assert xmin-STORAGE_EDGE < .08 and HALF_WIDTH-WALL_RELIEF-xmax < .08, 'Rack fit: '+obj.name
        assert BOARDING_Y+.28 < ymin and ymax < REACTOR_Y-.19, 'Stock touches bulkhead: '+obj.name
        for j in range(STORAGE_STEPS+1):
            seam_y=RAMP_FOOT+(LANDING-RAMP_FOOT)*j/STORAGE_STEPS
            assert not ymin < seam_y < ymax, 'Stock spans a change in floor height: '+obj.name


if not bpy.app.background:
    raise RuntimeError('Build in a fresh background process to protect the open scene.')
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output',type=Path,default=OUTPUT)
parser.add_argument('--preview',action='store_true')
options=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='Ammo Storage • high detail'
scene.unit_settings.system='METRIC'
shell=collection(scene,'01 • Room shell')
crown=collection(scene,'02 • Roof assembly')
sockets=collection(scene,'03 • Attachment markers')
review=collection(scene,'04 • Review cameras and lighting')
cream=paint('Hull | apricot porcelain','B08D83')
sand=paint('Frames | warm ivory','CFB1A5')
teal=paint('Hull | oxidised teal','275964')
deep=paint('Hull | petrol recess','284D58')
rail=paint('Structure | blueberry graphite','4E5268')
steel=paint('Structure | muted steel','7C8291')
muted=paint('Cladding | biscuit grey','BAA79D')
black=paint('Vents | deep ink','263646')
seam=paint('Deck | seam','4D5066')
deck=paint('Deck | heather','79729A',.34)
deck_alt=paint('Deck | heather alternate','746C93',.34)
# The reactor uses a satin ceramic coat over lavender tiles.
for tile in (deck,deck_alt):
    shader=next(n for n in tile.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Coat Weight'].default_value=.16
    shader.inputs['Coat Roughness'].default_value=.35
orange=paint('Trim | tangerine','FF7912',.52,1.65)
marking=paint('Paint | marigold','FFC454')
stencil=paint('Paint | porcelain','F0D9B7')
amber=paint('Lens | amber','FF8D0C',.48,5.2)
honey=paint('Lens | warm centre','FFBD31',.45,5.4)
ice=paint('Lens | ice blue','64E5EC',.48,1.05)
cyan_lens=paint('Lens | porthole cyan','32DDFF',.38,3.2)
build_decks()
inlays=Panels('Gallery • two turret installation markings',0)
for x in (-3.26,3.26):
    slot_inlay(inlays,x,4.05)
inlays.finish(shell)
side_walls()
end_wall('boarding',LOW)
end_wall('reactor',0)
roof_structure()
build_storage_decor(scene,ROOT/'art/models/Reactor_Room_High.blend',paint,
                    low=LOW,foot=RAMP_FOOT,landing=LANDING,steps=STORAGE_STEPS,
                    stock_axis=STORAGE_EDGE+STORAGE_DEPTH/2)
anchor('Port_Enemy_Lower',(0,BOARDING_Y,LOW)).rotation_euler.z=math.pi
anchor('Port_Reactor_Upper',(0,REACTOR_Y,0))
for i,s in enumerate((-1,1),1):
    anchor(f'TurretSlot_{i:02}',(s*3.26,4.05,0))
anchor('Feeder',(0,0,LOW))
anchor('Feeder_CrateRow',(0,-2.25,LOW))['span_m']=2*barricade.PITCH+barricade.BLOCKER_WIDTH
anchor('SodaStation',(-6.74,6.78,0)).rotation_euler.z=math.pi/4
build_soda_machine(scene,paint)
soda_purchase(scene)
build_feeder(scene,paint)
front=camera('01 • Enemy entry',(0,BOARDING_Y-.23,LOW+1.68),(0,3.10,.71),15.6)
plan=camera('02 • Deck plan',(0,MID_Y,21),(0,MID_Y,0),35)
plan.rotation_euler=(0,0,0)
plan.data.type='ORTHO'
plan.data.ortho_scale=2*HALF_WIDTH+2.1
camera('03 • Port emplacement',(-3.26,4.05,1.35),(-5.5,-4.6,-.5),22)
camera('04 • Starboard emplacement',(3.26,4.05,1.35),(5.5,-4.6,-.5),22)
window_view=camera('05 • Boarding window',(.95,.92,1.34),(0,BOARDING_Y,2.23),32)
stock_view=camera('06 • Storage from reactor deck',(-2.3,7.08,1.69),(-STORAGE_EDGE,-1.22,.40),23)
soda_view=camera('07 • Soda station',(-4.84,3.76,1.48),(-6.63,6.67,1.32),25)
feeder_view=camera('08 • Feeder',(.32,-8.35,1.82),(0,.15,-1.05),32)
feeder_plan=camera('09 • Feeder plan',(0,.21,5.06),(0,.21,-2),23)
bench_view=workbench_module(scene)
barricade_view,placement_view=barricade_module(scene)
warehouse_lighting()
world=bpy.data.worlds.new('Exterior • night blue')
world.use_nodes=True
bg=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs['Color'].default_value=(*color('456779'),1)
bg.inputs['Strength'].default_value=.33
space_view(world)
scene.world=world
scene.camera=front
scene.render.engine='CYCLES'
scene.cycles.samples=24
scene.cycles.use_denoising=True
scene.cycles.preview_samples=16
scene.cycles.use_preview_denoising=True
scene.render.resolution_percentage=100
scene.render.resolution_x,scene.render.resolution_y=1120,700
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='Standard'
scene.view_settings.look='None'
scene.view_settings.exposure=-.55
lamp_glow(scene)
for screen in bpy.data.screens:
    for area_ui in screen.areas:
        if area_ui.type=='VIEW_3D':
            space=area_ui.spaces.active
            space.region_3d.view_perspective='CAMERA'
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.light='STUDIO'
            space.shading.show_cavity=True
            space.shading.type='SOLID'
            space.shading.use_scene_lights=True
            space.shading.use_scene_world=True
validate(scene)
options.output.parent.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(options.output),compress=True)
if options.preview:
    scene.render.use_persistent_data=True
    scene.camera=placement_view
    examples=scene.collection.children[barricade.EXAMPLES]
    examples.hide_render=False
    scene.render.filepath=str(PREVIEWS/'ammo-storage-barricade-placement.png')
    bpy.ops.render.render(write_still=True)
    examples.hide_render=True
    scene.camera=barricade_view
    scene.render.filepath=str(PREVIEWS/'ammo-storage-barricade.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=front
    PREVIEWS.mkdir(parents=True,exist_ok=True)
    scene.render.filepath=str(PREVIEWS/'ammo-storage-entry.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=window_view
    scene.render.filepath=str(PREVIEWS/'ammo-storage-window.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=stock_view
    scene.render.filepath=str(PREVIEWS/'ammo-storage-racks.png')
    bpy.ops.render.render(write_still=True)
    scene.frame_set(36)
    scene.camera=camera('Soda aisle',(-5.85,1.83,1.68),(-6.43,6.47,1.39),27)
    scene.render.resolution_x,scene.render.resolution_y=1056,672
    scene.render.filepath=str(PREVIEWS/'ammo-storage-soda-aisle.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=soda_view
    soda_view.data.lens=37
    scene.render.resolution_x,scene.render.resolution_y=850,970
    scene.render.filepath=str(PREVIEWS/'ammo-storage-soda.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=feeder_view
    scene.frame_set(29)
    scene.render.resolution_x,scene.render.resolution_y=1120,650
    scene.render.filepath=str(PREVIEWS/'ammo-storage-feeder.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=feeder_plan
    scene.render.filepath=str(PREVIEWS/'ammo-storage-feeder-plan.png')
    bpy.ops.render.render(write_still=True)
    scene.frame_set(1)
    scene.camera=bench_view
    scene.render.resolution_x,scene.render.resolution_y=1120,944
    scene.render.filepath=str(PREVIEWS/'ammo-storage-workbench.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=camera('Bench aisle',(5.64,2.06,1.68),(6.93,5.52,1.55),20)
    scene.render.resolution_x,scene.render.resolution_y=992,640
    scene.render.filepath=str(PREVIEWS/'ammo-storage-workbench-aisle.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=camera('Bench plan',(6.35,5.47,4.04),(6.35,5.47,0),35)
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=6.75
    scene.render.resolution_x,scene.render.resolution_y=960,810
    scene.render.filepath=str(PREVIEWS/'ammo-storage-workbench-plan.png')
    bpy.ops.render.render(write_still=True)
    scene.camera=plan
    crown.hide_render=True
    scene.render.resolution_x=scene.render.resolution_y=840
    scene.render.filepath=str(PREVIEWS/'ammo-storage-decks.png')
    bpy.ops.render.render(write_still=True)
