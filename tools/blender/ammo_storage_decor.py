"""Static, individually movable stock for the high-detail ammunition room."""
import math

import bpy

from ammo_storage_mesh import Panels, section, transverse, xy


DECOR = '05 • Warehouse dressing'
SHELF_LEVELS = (.20, 1.17, 2.14)


def shelf(p, width, tiers, m):
    end = width / 2
    top = SHELF_LEVELS[tiers-1]+.97
    # Rack front is local -Y. Shelves have a folded lip and perforated uprights.
    for x in (-end+.07, end-.07):
        for y in (-.48, .48):
            p.panel(xy,x-.083,x+.083,y-.075,y+.075,0,.09,m['ink'],.026)
            p.panel(xy,x-.051,x+.051,y-.051,y+.051,.08,top,m['steel'],.018)
            p.panel(xy,x-.075,x+.075,y-.070,y+.070,.09,.28,m['spruce'],.022)
            if y < 0:
                for j in range(2, int(top/.19)):
                    z=.19*j
                    p.panel(transverse,x-.016,x+.016,z,z+.066,y-.059,y-.051,m['ink'],.007)
        p.panel(section,-.5,.5,top-.12,top,x-.055,x+.055,m['slate'],.025)
    for sign in (-1,1):
        x = sign*(end-.11)
        p.prism(transverse,[(x-.047,.18),(x+.047,.18),(-x+.047,top-.10),
                            (-x-.047,top-.10)],.456+.026*sign,.48+.026*sign,m['slate'])
    for i,z in enumerate(SHELF_LEVELS[:tiers]):
        p.panel(xy,-end+.075,end-.075,-.495,.495,z-.10,z,m['slate'],.023)
        p.panel(transverse,-end+.085,end-.085,z-.145,z-.022,-.526,-.494,m['pistachio'],.029)
        p.panel(transverse,end-.54,end-.17,z-.126,z-.04,-.534,-.522,m['ink'],.016)
        for j in range(i+1):
            x=end-.47+j*.065
            p.panel(transverse,x,x+.041,z-.10,z-.064,-.539,-.533,m['ivory'])
    p.panel(transverse,-end,end,top-.17,top,-.54,-.43,m['spruce'],.047)
    p.panel(transverse,-end+.07,end-.07,top-.14,top-.09,-.55,-.54,m['biscuit'],.019)
    p.panel(xy,-end+.10,end-.10,-.43,.45,top-.075,top,m['slate'],.018)
    for sign in (-1,1):
        x=sign*(end-.07)
        p.panel(transverse,x-.091,x+.091,top-.25,top+.025,-.565,-.43,m['pistachio'],.038)


def transit_chest(p, m):
    p.panel(xy,-.61,.61,-.405,.405,0,.10,m['ink'],.08)
    p.panel(xy,-.62,.62,-.405,.405,.08,.49,m['olive'],.09)
    p.panel(xy,-.63,.63,-.414,.414,.46,.515,m['ink'],.082)
    p.panel(xy,-.64,.64,-.42,.42,.51,.625,m['ochre'],.09)
    for x in (-.45,.45):
        p.panel(xy,x-.065,x+.065,-.418,.418,.08,.638,m['olive_trim'],.025)
        p.panel(transverse,x-.082,x+.082,.37,.54,-.443,-.412,m['ink'],.035)
        p.panel(transverse,x-.049,x+.049,.395,.51,-.456,-.442,m['brass'],.017)
    p.panel(transverse,-.218,.218,.22,.39,-.42,-.402,m['ink'],.048)
    p.panel(transverse,-.152,.152,.286,.34,-.445,-.419,m['steel'],.018)
    for j in range(3):
        x=-.22+.115*j
        p.prism(xy,[(x,-.13),(x+.062,-.13),(x+.16,.13),(x+.095,.13)],.625,.632,m['ivory'])
    for sign in (-1,1):
        a,b=sorted((sign*.614, sign*.629))
        for j in range(3):
            y=-.19+j*.165
            p.panel(section,y,y+.067,.175,.35,a,b,m['olive_trim'],.02)


def instrument_case(p, m):
    p.panel(xy,-.55,.55,-.325,.325,0,.085,m['ink'],.074)
    p.panel(xy,-.57,.57,-.34,.34,.065,.26,m['field_green'],.079)
    p.panel(xy,-.575,.575,-.343,.343,.246,.28,m['ink'],.079)
    p.panel(xy,-.568,.568,-.337,.337,.28,.375,m['field_green'],.07)
    p.panel(xy,-.345,.345,-.197,.197,.374,.394,m['slate'],.044)
    for x in (-.435,.435):
        p.panel(xy,x-.058,x+.058,-.339,.339,.28,.41,m['steel'],.024)
        p.panel(transverse,x-.065,x+.065,.16,.295,-.362,-.337,m['brass'],.017)
    p.panel(transverse,-.17,.17,.16,.245,-.363,-.338,m['ink'],.021)
    p.panel(transverse,-.115,.115,.198,.232,-.38,-.362,m['steel'],.01)


def carton(p, m):
    p.panel(xy,-.405,.405,-.29,.29,0,.53,m['kraft'],.027)
    for sign in (-1,1):
        y0,y1=sorted((.003*sign,.288*sign))
        p.panel(xy,-.4,.4,y0,y1,.53,.539,m['kraft'],.014)
        a,b=sorted((.29*sign,.294*sign))
        p.panel(transverse,-.065,.065,.35,.535,a,b,m['tape'])
    p.panel(xy,-.065,.065,-.29,.29,.539,.544,m['tape'])
    p.panel(transverse,-.33,-.13,.12,.26,-.295,-.29,m['ivory'],.006)
    for i in range(4):
        x=-.306+i*.038
        p.panel(transverse,x,x+.012,.145,.22,-.298,-.295,m['ink'])
    for x in (.18,.265):
        p.prism(transverse,[(x-.014,.13),(x+.014,.13),(x+.014,.218),(x+.043,.218),
                            (x,.27),(x-.043,.218),(x-.014,.218)],-.299,-.291,m['olive'])


def pallet(p, m):
    for x in (-.54,0,.54):
        p.panel(xy,x-.065,x+.065,-.46,.46,0,.115,m['slate'],.029)
    for j in range(4):
        y=-.47+j*.24
        p.panel(xy,-.73,.73,y,y+.217,.112,.165,m['steel'],.034)
    for x in (-.59,.59):
        p.panel(transverse,x-.065,x+.065,.114,.16,-.48,-.47,m['mark'])


def freight_container(p, m):
    # Moulded feet, a raised lid and two oversized catches read from across the room.
    for x in (-.48,.48):
        p.panel(xy,x-.17,x+.17,-.395,.395,0,.19,m['spruce'],.065)
    p.panel(xy,-.66,.66,-.435,.435,.12,.78,m['pistachio'],.105)
    p.panel(xy,-.673,.673,-.446,.446,.74,.812,m['spruce'],.105)
    p.panel(xy,-.69,.69,-.46,.46,.801,.962,m['biscuit'],.113)
    p.panel(xy,-.55,.55,-.35,.35,.955,.99,m['biscuit'],.09)
    for x in (-.49,.49):
        p.panel(transverse,x-.105,x+.105,.59,.867,-.475,-.425,m['spruce'],.044)
        p.panel(transverse,x-.068,x+.068,.655,.836,-.499,-.474,m['brass'],.029)
    p.panel(transverse,-.32,.32,.29,.585,-.451,-.428,m['spruce'],.069)
    # Parcel emblem with separate top and side faces.
    p.prism(transverse,[(-.118,.476),(0,.534),(.118,.476),(0,.419)],-.457,-.451,m['ivory'])
    p.prism(transverse,[(-.118,.462),(-.009,.408),(-.009,.332),(-.118,.386)],-.457,-.451,m['ivory'])
    p.prism(transverse,[(.009,.408),(.118,.462),(.118,.386),(.009,.332)],-.457,-.451,m['biscuit'])
    for side in (-1,1):
        back,front=sorted((side*.655,side*.678))
        p.panel(section,-.24,.24,.42,.57,back,front,m['spruce'],.044)


def cylinder(p, x, y, bottom, top, radius, sides, mat):
    # Flat facets keep the silhouettes in the same style as the room's frames.
    outline=[(x+radius*math.cos((i+.5)*math.tau/sides),
              y+radius*math.sin((i+.5)*math.tau/sides)) for i in range(sides)]
    p.prism(xy,outline,bottom,top,mat)


def supply_drum(p, m):
    for lo,hi,radius,key in [
        (0,.12,.354,'spruce'),(.10,.21,.375,'biscuit'),(.19,.87,.34,'pistachio'),
        (.42,.48,.354,'spruce'),(.83,.96,.375,'biscuit'),(.95,1.00,.32,'spruce'),
        (.99,1.035,.235,'biscuit')
    ]:
        cylinder(p,0,0,lo,hi,radius,10,m[key])
    p.panel(transverse,-.128,.128,.54,.75,-.335,-.312,m['biscuit'],.047)
    for x in (-.055,.027):
        p.prism(transverse,[(x-.025,.59),(x+.01,.59),(x+.055,.693),(x+.02,.693)],
                -.342,-.335,m['spruce'])
    for x in (-.115,.115):
        p.panel(xy,x-.031,x+.031,-.032,.032,1.027,1.103,m['brass'],.012)
    p.panel(xy,-.143,.143,-.032,.032,1.101,1.142,m['brass'],.018)


def parts_bin(p, m):
    # A low scooped front leaves the three pairs of colour-coded spares visible.
    p.panel(xy,-.455,.455,-.30,.30,0,.077,m['spruce'],.048)
    p.panel(transverse,-.45,.45,.06,.48,.253,.301,m['biscuit'],.028)
    for s in (-1,1):
        a,b=sorted((s*.413,s*.457))
        p.prism(section,[(-.3,.06),(.30,.06),(.30,.48),(-.10,.48),(-.28,.29),(-.30,.29)],
                a,b,m['biscuit'])
    p.prism(transverse,[(-.45,.063),(.45,.063),(.45,.292),(.339,.292),(.263,.19),
                        (-.263,.19),(-.339,.292),(-.45,.292)],-.30,-.254,m['pistachio'])
    for row,y in enumerate((-.11,.113)):
        for x in (-.24,0,.24):
            h=.33+.095*row
            cylinder(p,x,y,.07,h,.094,8,m['spruce'])
            cylinder(p,x,y,h-.055,h+.027,.098,8,m['brass'] if row else m['tape'])
    p.panel(transverse,-.12,.12,.095,.143,-.307,-.30,m['ivory'],.012)


def display_ammo_tray(scene, source_file, templates):
    # Join a local copy of the existing three rounds and their carrier at rest.
    with bpy.data.libraries.load(str(source_file)) as (_,dst):
        dst.collections=['Ammo_Crate_Mk1_HP']
    imported=dst.collections[0]
    scene.collection.children.link(imported)
    bpy.context.view_layer.update()
    carrier=imported.objects['AmmoCrate_Carrier']
    with bpy.context.temp_override(active_object=carrier, selected_editable_objects=list(imported.objects)):
        bpy.ops.object.join()
    carrier.name='Open Mk1 ammunition tray'
    templates.objects.link(carrier)
    bpy.data.collections.remove(imported)
    return carrier


def build_storage_decor(scene, source_file, paint, *, low, foot, landing, steps, stock_axis):
    decor=bpy.data.collections.new(DECOR)
    scene.collection.children.link(decor)
    templates=bpy.data.collections.new('Storage prop masters (build only)')
    palette={k:bpy.data.materials[n] for k,n in {
        'ink':'Vents | deep ink', 'slate':'Structure | blueberry graphite',
        'steel':'Structure | muted steel', 'orange':'Trim | tangerine',
        'mark':'Paint | marigold', 'ivory':'Paint | porcelain'
    }.items()}
    for key,hex_value in [('olive','658433'),('olive_trim','3C582B'),('ochre','B3A15D'),
                          ('brass','F1AD39'),('kraft','B69064'),('tape','E2C696'),
                          ('spruce','354F33'),('pistachio','7F9C47'),('biscuit','DFC493'),
                          ('field_green','487448')]:
        palette[key]=paint('Stock | '+key,hex_value)
    masters={}
    for key,build in [('Transit chest',transit_chest),('Instrument case',instrument_case),
                      ('Shipping carton',carton),('Freight pallet',pallet),
                      ('Freight container',freight_container),('Parts bin',parts_bin),
                      ('Supply drum',supply_drum)]:
        p=Panels(key,.013)
        build(p,palette)
        masters[key]=p.finish(templates)
    for key,width,tiers in [('Wall rack',2.86,3),('Step rack',1.55,2)]:
        p=Panels(key,.014)
        shelf(p,width,tiers,palette)
        masters[key]=p.finish(templates)
    masters['Open Mk1 tray']=display_ammo_tray(scene,source_file,templates)

    for side,side_name in [(-1,'Port'),(1,'Starboard')]:
        group=bpy.data.collections.new('Warehouse • '+side_name)
        decor.children.link(group)

        def place(key, y, z, scale=1., angle=0.):
            obj=masters[key].copy()
            group.objects.link(obj)
            obj.name=side_name+' • '+key
            obj.location=(side*stock_axis,y,z)
            obj.rotation_euler=(0,0,math.radians(-90*side+angle))
            obj.scale=(scale,)*3

        def large_rack(y,z,rows):
            place('Wall rack',y,z)
            for level,pair in zip(SHELF_LEVELS,rows):
                for offset,key in zip((-.66,.66),pair):
                    place(key,y+side*offset,z+level)

        def step_rack(y,z,stock):
            place('Step rack',y,z)
            for level,key in zip(SHELF_LEVELS,stock):
                place(key,y,z+level)

        def stack(y,z,lower,upper,with_container=False):
            place('Freight pallet',y,z)
            z+=.165
            if with_container:
                place('Freight container',y,z)
                z+=.99
            place(lower,y,z)
            lid={'Transit chest':.638,'Instrument case':.41}[lower]
            place(upper,y,z+lid,.83,4*side)

        tray,case,chest,box='Open Mk1 tray','Instrument case','Transit chest','Shipping carton'
        if side<0:
            large_rack(-7.55,low,[(chest,case),(box,tray),(tray,box)])
            stack(-5.42,low,case,box,with_container=True)
            tiers=[(None,chest,case),('rack',tray,box),(None,case,tray),('rack',chest,tray)]
            upper_stock=[(chest,box),(tray,tray),(box,case)]
        else:
            large_rack(-7.55,low,[(box,chest),(tray,box),(case,tray)])
            stack(-5.42,low,chest,tray,with_container=True)
            tiers=[('rack',box,tray),(None,chest,box),('rack',tray,case),(None,chest,case)]
        # Compact the former foreground stock onto load-bearing shelves and pallets.
        for offset in (-.79,0,.79):
            place('Supply drum',-7.55+offset,low+SHELF_LEVELS[2]+.97,.91)
        run=(landing-foot)/steps
        for i,(kind,bottom,top) in enumerate(tiers):
            y=foot+(i+.5)*run
            z=low+(i+1)*(-low)/steps+.10
            if kind=='rack':
                step_rack(y,z,[bottom,top])
                shelf_top=z+SHELF_LEVELS[1]+.97
                if i in (1,2):
                    place(case,y,shelf_top)
                    place('Parts bin',y,shelf_top+.394,.81)
                else:
                    for offset in (-.35,.35):
                        place('Parts bin',y+offset,shelf_top,.70)
            else:
                stack(y,z,bottom,top,with_container=i in (0,3))
        if side>0:
            # The upper starboard bay is reserved for the barricade workbench.
            continue
        large_rack(4.67,0,upper_stock)
        shelf_top=SHELF_LEVELS[2]+.97
        place(box,4.67-side*.60,shelf_top)
        place(case,4.67+side*.60,shelf_top)
        stack(7.03,0,chest,box,with_container=True)
    for obj in list(templates.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.collections.remove(templates)
