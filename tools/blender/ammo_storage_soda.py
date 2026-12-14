"""High-detail soda machine. Local -Y faces the customer, Z=0 is the deck."""
import math

import bpy

from ammo_storage_mesh import Panels, clipped, section, transverse, xy


COLLECTION = '06 • Soda vending machine'
BUTTON_HEIGHT = 1.36
BUTTON_TRAVEL = .045


def frame(p, x, z, width, height, cut, rim, front, back, mat):
    """Extrude a chamfered opening with a continuous inner wall."""
    loops = []
    for inset in (0, rim):
        half_w, half_h = width/2-inset, height/2-inset
        loops.append(clipped(x-half_w, x+half_w, z-half_h, z+half_h, cut-inset*.59))
    for i in range(8):
        j = (i+1) % 8
        p.prism(transverse, [loops[0][i], loops[0][j], loops[1][j], loops[1][i]],
                front, back, mat)


def disc(p, plane, u, v, radius, a, b, mat, sides=12):
    points = [(u+radius*math.cos(i*math.tau/sides), v+radius*math.sin(i*math.tau/sides))
              for i in range(sides)]
    p.prism(plane, points, a, b, mat)


def stroke(p, plane, a, b, width, front, back, mat):
    dx, dz = b[0]-a[0], b[1]-a[1]
    factor = width/(2*math.hypot(dx,dz))
    u, v = -dz*factor, dx*factor
    p.prism(plane, [(a[0]+u,a[1]+v),(b[0]+u,b[1]+v),
                    (b[0]-u,b[1]-v),(a[0]-u,a[1]-v)], front, back, mat)


def bolt(p, plane, front, back, mat):
    p.prism(plane, [(.001,.066),(.033,.066),(.007,.016),(.034,.016),
                    (-.021,-.067),(-.006,-.007),(-.034,-.007)], front, back, mat)


def soda_can(group, m, label=None):
    # Grip origin at the centre. One rotational profile for the shoulders, foot and rolled lip.
    p = Panels('Soda_Can', .0012)
    profile = [
        (-.128,.063,'silver'),(-.124,.068,'silver'),(-.118,.068,'shadow'),
        (-.111,.067,'apple'),(-.103,.078,'apple'),(-.091,.081,'apple'),
        (-.082,.081,'lime'),(-.078,.081,'apple'),(.076,.081,'apple'),
        (.080,.081,'lime'),(.090,.081,'apple'),(.103,.077,'apple'),
        (.114,.064,'apple'),(.117,.064,'silver'),(.119,.069,'silver'),
        (.126,.069,'silver'),(.128,.065,'silver'),(.128,.060,'shadow'),
        (.123,.058,'silver')]
    sides = 32
    rings = []
    for z, radius, _ in profile:
        rings.append([len(p.vertices)+j for j in range(sides)])
        for j in range(sides):
            angle = j*math.tau/sides
            p.vertices.append((radius*math.cos(angle),radius*math.sin(angle),z))
    for i, (lower, upper) in enumerate(zip(rings,rings[1:])):
        mat = m[profile[i][2]]
        if mat not in p.slots:
            p.slots.append(mat)
        for j in range(sides):
            k = (j+1)%sides
            p.faces.append((lower[j],lower[k],upper[k],upper[j]))
            p.colors.append(p.slots.index(mat))
    p.faces.extend([tuple(reversed(rings[0])),tuple(rings[-1])])
    p.colors.extend([p.slots.index(m['silver'])]*2)
    p.panel(xy,-.023,.023,-.049,-.006,.123,.124,m['shadow'],.013)
    p.panel(xy,-.016,.016,-.012,.039,.124,.128,m['silver'],.009)
    disc(p,xy,0,.024,.009,.128,.1286,m['shadow'])
    disc(p,xy,0,.001,.005,.128,.129,m['steel'])
    # Split the lightning mark into narrow faces that follow the curved label.
    for side in (-1,1):
        def wrap(u,v,d):
            return -side*u, side*(math.sqrt(.081**2-u**2)+d), v
        if label:
            label(p,wrap,m)
            continue
        for points in [
            [(.001,.066),(.033,.066),(.007,.016),(-.024,.016)],
            [(-.024,.016),(.034,.016),(.019,-.007),(-.034,-.007)],
            [(-.006,-.007),(.019,-.007),(-.021,-.067)]
        ]:
            p.prism(wrap,points,-.001,.005,m['spark'])
    p.vertices=[(x*1.12,y*1.12,z*1.16) for x,y,z in p.vertices]
    return p.finish(group)


def button(group, m):
    p = Panels('Soda_Button', .004)
    p.panel(transverse,-.167,.167,-.260,.260,-.030,.032,m['pine'],.047)
    p.panel(transverse,-.157,.157,-.250,.250,-.048,-.026,m['lime'],.045)
    p.panel(transverse,-.146,.146,-.237,.237,-.056,-.047,m['apple'],.041)
    # The fingertip, tap halo and rays all travel with the cap.
    icon = [(-.064,-.102),(-.103,-.045),(-.099,-.026),(-.081,-.021),
            (-.041,-.059),(-.041,.056),(-.031,.068),(-.016,.068),(-.008,.056),
            (-.008,-.007),(.008,.003),(.025,-.003),(.033,-.017),(.050,-.011),
            (.064,-.019),(.067,-.035),(.082,-.032),(.092,-.045),(.092,-.100),
            (.063,-.147),(-.021,-.147)]
    p.prism(transverse,icon,-.060,-.055,m['spark'])
    for i in range(5):
        angle = math.radians(12+39*i)
        def ray(radius):
            return -.024+radius*math.cos(angle),.054+radius*math.sin(angle)
        stroke(p,transverse,ray(.075),ray(.107),.015,-.060,-.055,m['spark'])
    obj = p.finish(group)
    obj.location = (.522,-.616,BUTTON_HEIGHT)
    obj['travel_local_y_m'] = BUTTON_TRAVEL
    return obj


def cabinet(p, m):
    p.panel(transverse,-.837,.837,.055,2.478,-.194,.413,m['teal'],.123)
    p.panel(transverse,-.826,.826,.112,2.443,-.235,-.193,m['shadow'],.114)
    p.panel(transverse,-.831,.831,2.240,2.509,-.496,.392,m['cream'],.112)
    p.panel(transverse,-.820,.820,2.190,2.277,-.491,.382,m['shadow'],.032)
    p.panel(transverse,-.842,.842,.130,.716,-.253,.368,m['cream'],.107)
    frame(p,-.259,.424,.800,.423,.084,.049,-.502,-.248,m['cream'])
    for left,right in [(-.842,-.651),(.133,.842)]:
        p.panel(transverse,left,right,.147,.703,-.500,-.249,m['cream'],.034)
    p.panel(transverse,-.666,.150,.149,.227,-.500,-.249,m['cream'],.014)
    p.panel(transverse,-.665,.150,.624,.721,-.500,-.249,m['cream'],.014)
    p.panel(transverse,-.835,.835,.056,.189,-.488,.392,m['graphite'],.048)
    for s in (-1,1):
        x = .705*s
        p.panel(transverse,x-.160,x+.160,0,.230,-.542,.425,m['graphite'],.046)
        p.panel(transverse,x-.115,x+.115,.032,.192,-.550,-.537,m['steel'],.041)
        for offset in (-.075,.075):
            disc(p,transverse,x+offset,.110,.014,-.558,-.549,m['shadow'])
        # Inset service panels, amber ticks and vent slots on either side.
        def side(u,v,d):
            return s*d,u,v
        p.panel(side,-.278,.323,.254,2.302,.828,.846,m['pine'],.096)
        p.panel(side,-.238,.293,.667,2.252,.844,.857,m['teal'],.078)
        p.panel(side,-.213,.257,.740,1.095,.855,.871,m['cream'],.051)
        for u in (-.161,.204):
            disc(p,side,u,.797,.017,.870,.876,m['steel'])
        p.panel(side,-.140,.153,1.642,2.111,.855,.884,m['graphite'],.048)
        p.panel(side,-.108,.121,1.676,2.080,.883,.899,m['orange'],.030)
        for i in range(3):
            z = 1.722+i*.119
            p.panel(side,-.078,.091,z,z+.076,.898,.915,m['gold'],.018)
        for i in range(4):
            z = .321+i*.078
            p.panel(side,-.172,.215,z,z+.038,.845,.860,m['shadow'],.015)
    p.panel(transverse,-.558,.558,.108,.263,-.532,-.493,m['orange'],.051)
    p.panel(transverse,-.498,.498,.087,.163,-.541,-.530,m['shadow'],.030)
    p.panel(transverse,-.533,.533,2.398,2.627,-.541,-.216,m['orange'],.086)
    p.panel(transverse,-.460,.460,2.416,2.600,-.561,-.538,m['graphite'],.064)
    p.panel(transverse,-.408,.408,2.450,2.577,-.581,-.557,m['gold'],.047)


def window_and_tray(p, m):
    # Front trim encloses an actual recessed showcase, three shelves and a pickup pocket.
    x = -.259
    p.panel(transverse,-.840,-.707,.530,2.337,-.49,-.195,m['cream'],.040)
    p.panel(transverse,-.765,.239,.634,2.345,-.262,-.226,m['pine'],.075)
    frame(p,x,1.482,1.050,1.686,.123,.097,-.506,-.247,m['teal'])
    frame(p,x,1.482,1.078,1.728,.125,.068,-.556,-.495,m['teal'])
    frame(p,x,1.482,.955,1.603,.094,.038,-.564,-.528,m['shadow'])
    frame(p,x,1.482,.879,1.527,.069,.013,-.538,-.494,m['lime'])
    for s in (-1,1):
        for t in (-1,1):
            disc(p,transverse,x+.451*s,1.482+.777*t,.019,-.566,-.555,m['steel'])
            disc(p,transverse,x+.451*s,1.482+.777*t,.009,-.570,-.565,m['shadow'])
    for i in range(3):
        z = .823+i*.471
        p.panel(transverse,x-.428,x+.428,z-.061,z,-.507,-.258,m['leaf'],.014)
        p.panel(transverse,x-.424,x+.424,z-.057,z-.014,-.516,-.505,m['steel'],.012)
        p.panel(transverse,x-.283,x+.283,z-.053,z-.038,-.520,-.515,m['lime'],.005)
        for dx in (-.385,-.134,.134,.385):
            p.panel(transverse,x+dx-.014,x+dx+.014,z-.009,z+.086,-.491,-.435,m['steel'],.007)
        p.panel(transverse,x-.255,x+.255,z+.380,z+.398,-.419,-.333,m['lime'],.008)
    # Dark inner faces and a raised lip give the chute a visible floor.
    frame(p,x,.424,.800,.423,.084,.050,-.541,-.496,m['steel'])
    frame(p,x,.424,.708,.331,.055,.028,-.548,-.253,m['shadow'])
    p.panel(transverse,x-.331,x+.331,.268,.580,-.259,-.252,m['pine'],.041)
    p.panel(transverse,x-.315,x+.315,.282,.305,-.560,-.258,m['graphite'],.010)
    p.panel(transverse,x-.185,x+.185,.536,.562,-.489,-.373,m['lime'],.008)
    for x in (-.735,.683):
        disc(p,transverse,x,.357,.017,-.513,-.499,m['steel'])


def controls(p, m, logo=None):
    x = .522
    p.panel(transverse,.161,.848,.483,2.368,-.508,-.192,m['cream'],.121)
    p.panel(transverse,.284,.761,.597,2.216,-.531,-.506,m['shadow'],.083)
    p.panel(transverse,.318,.726,1.670,2.168,-.542,-.528,m['pine'],.058)
    p.panel(transverse,.337,.707,1.693,2.146,-.547,-.541,m['shadow'],.051)
    if logo:
        logo(p,x,m)
    else:
        battery_logo(p,x,m)
    frame(p,x,BUTTON_HEIGHT,.407,.592,.060,.026,-.610,-.530,m['graphite'])
    p.panel(transverse,x-.170,x+.170,.708,1.012,-.584,-.526,m['orange'],.033)
    p.panel(transverse,x-.134,x+.134,.916,.977,-.594,-.580,m['gold'],.013)
    p.panel(transverse,x-.137,x+.137,.736,.890,-.597,-.581,m['steel'],.018)
    p.panel(transverse,x-.115,x+.115,.780,.842,-.605,-.595,m['shadow'],.012)


def battery_logo(p,x,m):
    def tilted(u,v,d):
        return x+.92*u+.391*v,d,1.922-.391*u+.92*v
    points = [(-.071,-.128),(-.071,.095),(-.055,.119),(.055,.119),(.071,.095),
              (.071,-.128),(.054,-.139),(-.054,-.139)]
    for a,b in zip(points,points[1:]+points[:1]):
        stroke(p,tilted,a,b,.012,-.555,-.546,m['lime'])
    p.panel(tilted,-.064,.064,.121,.136,-.555,-.546,m['spark'],.006)
    bolt(p,tilted,-.556,-.546,m['spark'])
    for dx,z,r in ((.119,1.809,.013),(.134,1.862,.008),(-.132,1.987,.009)):
        disc(p,transverse,x+dx,z,r,-.554,-.546,m['lime'])


def showcase_glass(group):
    glass=bpy.data.materials.new('Soda | clear showcase')
    glass.diffuse_color=(.48,.91,.79,.06)
    glass.use_nodes=True
    tree=glass.node_tree
    surface=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    output=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
    surface.inputs['Base Color'].default_value=(.12,.21,.18,1)
    surface.inputs['Roughness'].default_value=.17
    surface.inputs['Metallic'].default_value=.55
    clear=tree.nodes.new('ShaderNodeBsdfTransparent')
    mix=tree.nodes.new('ShaderNodeMixShader')
    clear.location=(-350,210)
    mix.location=(290,220)
    output.location=(510,220)
    mix.inputs[0].default_value=.095
    tree.links.new(clear.outputs[0],mix.inputs[1])
    tree.links.new(surface.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],output.inputs['Surface'])
    pane=bpy.data.meshes.new('Soda_Glass')
    outline=clipped(-.704,.186,.713,2.251,.073)
    pane.from_pydata([(x,-.524,z) for x,z in outline],[],[tuple(range(8))])
    pane.materials.append(glass)
    obj=bpy.data.objects.new(pane.name,pane)
    group.objects.link(obj)
    # Keep the cans visible in solid modelling mode as well.
    obj.display_type='WIRE'


def build_soda_machine(scene, paint, *, palette=None, logo=None, label=None, controls_left=False):
    group = bpy.data.collections.new(COLLECTION)
    scene.collection.children.link(group)
    anchor = scene.objects['SodaStation']
    colors = {
        'cream':('F6D2B3',0), 'teal':('306972',0), 'pine':('183B37',0),
        'shadow':('13212B',0), 'graphite':('424658',0), 'steel':('747886',0),
        'silver':('DCE6DD',0), 'apple':('62BA10',.28), 'leaf':('588829',0),
        'lime':('8DF714',2.1), 'spark':('D9FF6B',3.1), 'orange':('F48C1E',0),
        'gold':('FFB522',3.9)
    }
    if palette:
        colors.update(palette)
    m = {name:paint('Soda | '+name,value,.56,glow) for name,(value,glow) in colors.items()}
    p = Panels('Soda_Cabinet',.009)
    cabinet(p,m)
    window_and_tray(p,m)
    controls(p,m,logo)
    p.finish(group)
    showcase_glass(group)
    if controls_left:
        # Mirror only the housing and glass. Keep the fingertip and can art upright.
        for obj in group.objects:
            for v in obj.data.vertices:
                v.co.x=-v.co.x
            obj.data.flip_normals()
            obj.data.update()
    direction = -1 if controls_left else 1
    button(group,m).location.x *= direction
    can = soda_can(group,m,label)
    for row in range(3):
        for col in range(3):
            if (row,col)==(1,1):
                obj=can
            else:
                obj=can.copy()
                obj.name=f'Soda_Display_{row+1}_{col+1}'
                group.objects.link(obj)
            obj.location=(-.259*direction+(col-1)*.253,-.384,.823+.128*1.16+row*.471)
    for obj in group.objects:
        obj.parent=anchor
    return group
