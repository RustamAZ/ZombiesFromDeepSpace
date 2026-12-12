"""Warehouse feeder. Coordinates are local to the controller's floor anchor."""
import math

import bpy

from ammo_storage_mesh import Panels, transverse, xy
from ammo_storage_motion import bind, key, linear


COLLECTION = '07 • Twin feed conveyor'
IDLE_FRAMES = 48
BELT_FRAMES = 96
ATTACK = 1 + IDLE_FRAMES
FAILURE = ATTACK + BELT_FRAMES
END = FAILURE + 48
OUTLET = .70
CROSS_Y = -.83
TURN_X = 2.16
RADIUS = .86
TRACK_X = TURN_X + RADIUS
TURN_Y = CROSS_Y + RADIUS
TOP_Y = 2.575
SILL = .87
RISE = .73
ANGLE = math.atan2(RISE, TOP_Y - TURN_Y)
STRAIGHT = TURN_X - OUTLET
ELBOW = STRAIGHT + RADIUS * math.pi / 2
LENGTH = ELBOW + math.hypot(TOP_Y - TURN_Y, RISE)


def path(distance):
    """Planar turn followed by the lift. Heading is measured from the cross-feed."""
    if distance < STRAIGHT:
        return OUTLET + distance, CROSS_Y, SILL, 0, 0
    if distance <= ELBOW:
        heading = (distance - STRAIGHT) / RADIUS
        return (TURN_X + RADIUS * math.sin(heading), TURN_Y - RADIUS * math.cos(heading),
                SILL, heading, 0)
    d = distance - ELBOW
    return TRACK_X, TURN_Y + d*math.cos(ANGLE), SILL + d*math.sin(ANGLE), math.pi/2, ANGLE


def track_section(p, side, samples, left, right, bottom, top, mat):
    """Sweep each strip through the same cross sections as the moving carriers."""
    first = len(p.vertices)
    if mat not in p.slots:
        p.slots.append(mat)
    faces = []
    for i,distance in enumerate(samples):
        x,y,z,yaw,_ = path(distance)
        for offset,h in ((left,bottom),(right,bottom),(right,top),(left,top)):
            p.vertices.append((side*(x-offset*math.sin(yaw)), y+offset*math.cos(yaw),
                               z+h if h is not None else .035))
        a = first + 4*i
        if i:
            for j in range(4):
                k = (j+1)%4
                faces.append((a-4+j,a-4+k,a+k,a+j))
    faces.extend([tuple(range(first,first+4)),tuple(range(a,a+4))])
    p.faces.extend(faces)
    p.colors.extend([p.slots.index(mat)]*len(faces))


def supply_mark(p, x, z, y, size, mat):
    for i in (-1,0,1):
        u = x+i*size*.73
        points = [(-.23,-.32),(.23,-.32),(.23,.22),(0,.67),(-.23,.22)]
        p.prism(transverse,[(u+a*size,z+b*size) for a,b in points],y-.008,y,mat)
        p.panel(transverse,u-.23*size,u+.23*size,z-.55*size,z-.405*size,y-.008,y,mat)


def chest(p, m, x, front, width, depth, height, lid, marked=False):
    a,b = x-width/2,x+width/2
    rear = front+depth
    p.panel(xy,a+.03,b-.03,front+.03,rear-.03,.012,.123,m['ink'],.047)
    p.panel(xy,a,b,front,rear,.094,height-.14,m['olive'],.063)
    p.panel(xy,a+.005,b-.005,front+.006,rear-.006,height-.15,height-.105,m['ink'],.062)
    p.panel(xy,a,b,front,rear,height-.105,height,lid,.065)
    p.panel(xy,a+.13,b-.13,front+.126,rear-.126,height,height+.014,lid,.054)
    for u in (a+.101,b-.101):
        p.panel(xy,u-.042,u+.042,front+.04,rear-.045,height,height+.024,m['strap'],.012)
        for z in (.022,height-.167):
            p.panel(transverse,u-.099,u+.099,z,z+.178,front-.032,front+.117,m['steel'],.038)
            p.panel(transverse,u-.021,u+.021,z+.065,z+.107,front-.039,front-.032,m['ink'],.008)
        p.panel(xy,u-.070,u+.070,rear-.143,rear-.006,height-.072,height+.022,m['steel'],.022)
    if marked:
        supply_mark(p,x,height*.55,front-.001,.22,m['paint'])
    else:
        p.panel(transverse,x-.119,x+.119,height-.266,height-.056,front-.045,front,lid,.028)
        p.panel(transverse,x-.074,x+.074,height-.194,height-.154,front-.053,front-.044,m['ink'],.009)
    for j in range(3):
        u=x-.136+j*.103
        p.prism(xy,[(u,front+.60*depth),(u+.059,front+.60*depth),
                    (u+.135,front+.74*depth),(u+.076,front+.74*depth)],height+.014,height+.019,m['paint'])


def storage(p,m):
    # The full rear footprint extends to the bulkhead trim at Y=2.65.
    p.panel(xy,-2.53,2.53,-.32,2.64,.005,.21,m['ink'],.048)
    for side in (-1,1):
        for i,(front,depth) in enumerate(((-.25,1.01),(.80,.884),(1.73,.895))):
            chest(p,m,side*.619,front,1.203,depth,(1.62,1.45,1.31)[i],m['ochre'],True)
            chest(p,m,side*1.86,front,1.201,depth,(1.18,1.33,1.48)[i],m['olive'],True)
        for i,(front,depth) in enumerate(((-1.209,1.130),(-.026,1.27),(1.30,1.321))):
            chest(p,m,side*3.858,front,.631,depth,(.718,.98,1.237)[i],m['ochre'],i==1)
        # Single full-width crate below the bend. Its lid clears the belt bed at .68 m.
        chest(p,m,side*2.855,-1.29,1.28,.94,.63,m['ochre'],True)


def track(p, lamps, side, m):
    samples = [0] + [STRAIGHT + RADIUS*math.pi*i/24 for i in range(13)] + [LENGTH]
    track_section(p,side,[ELBOW,LENGTH],-.425,.425,None,-.112,m['teal'])
    track_section(p,side,samples,-.46,.46,-.19,-.046,m['graphite'])
    track_section(p,side,samples,-.382,.382,-.052,0,m['ink'])
    for sign in (-1,1):
        offset = sign*.415
        track_section(p,side,samples,offset-.046,offset+.046,-.065,.068,m['steel'])
        track_section(p,side,samples,offset-.018,offset+.018,.068,.081,m['orange'])
    # The two lateral apertures are part of the computer's shoulder castings.
    def port(y,z,d):
        return side*d,CROSS_Y+y,z
    for y in (-.475,.475):
        p.panel(port,y-.083,y+.083,SILL-.205,SILL+.585,.675,1.142,m['graphite'],.036)
        p.panel(port,y-.061,y+.061,SILL-.148,SILL+.55,1.10,1.164,m['orange'],.023)
    p.panel(port,-.548,.548,SILL+.483,SILL+.628,.662,1.132,m['cream'],.045)
    p.panel(port,-.341,.341,SILL+.497,SILL+.600,1.127,1.15,m['ink'],.021)
    lamps.panel(port,-.263,.263,SILL+.525,SILL+.571,1.149,1.161,m['amber'],.012)
    x = side*TRACK_X
    for sign in (-1,1):
        u=x+sign*.462
        p.panel(transverse,u-.083,u+.083,1.344,2.17,2.17,2.64,m['graphite'],.04)
        p.panel(transverse,u-.046,u+.046,1.466,2.05,2.149,2.18,m['steel'],.025)
    p.panel(transverse,x-.536,x+.536,2.049,2.199,2.145,2.637,m['cream'],.045)
    p.panel(transverse,x-.324,x+.324,2.060,2.184,2.124,2.15,m['ink'],.029)
    lamps.panel(transverse,x-.247,x+.247,2.089,2.156,2.114,2.126,m['amber'],.018)
    p.panel(transverse,x-.395,x+.395,1.386,2.072,2.601,2.634,m['ink'],.037)
    # Service cabinet beneath the horizontal feed.
    x=side*1.662
    p.panel(transverse,x-.509,x+.509,.037,.729,-1.311,-.359,m['graphite'],.075)
    p.panel(transverse,x-.465,x+.465,.122,.637,-1.339,-1.308,m['olive'],.069)
    p.panel(transverse,x-.332,x+.332,.205,.491,-1.358,-1.334,m['ink'],.047)
    for i in range(3):
        z=.239+i*.086
        p.panel(transverse,x-.281,x+.281,z,z+.043,-1.374,-1.352,m['steel'],.011)


def console(p, lamps, fixed, m):
    # A broad armoured control head, two side ports and a recessed maintenance bay.
    p.panel(transverse,-.863,.863,.015,.765,-1.447,-.266,m['teal'],.123)
    p.panel(transverse,-.674,.674,.74,1.698,-1.447,-.266,m['ink'],.06)
    p.panel(transverse,-.863,.863,.72,1.698,-1.447,-1.312,m['teal'],.056)
    fixed.panel(transverse,-.927,.927,.009,.187,-1.604,-.253,m['graphite'],.044)
    p.panel(transverse,-.805,.805,1.448,1.864,-1.472,-.263,m['olive'],.084)
    p.panel(transverse,-.829,.829,1.76,1.895,-1.51,-.252,m['ochre'],.048)
    p.panel(xy,-.595,.595,-1.394,-.413,1.889,1.927,m['olive'],.062)
    for x in (-.272,.272):
        p.panel(xy,x-.066,x+.066,-1.086,-.817,1.917,2.018,m['graphite'],.023)
    p.panel(transverse,-.337,.337,1.988,2.061,-1.045,-.862,m['orange'],.023)
    supply_mark(p,0,1.617,-1.476,.196,m['paint'])
    for s in (-1,1):
        x=s*.683
        p.panel(transverse,x-.124,x+.124,1.623,1.909,-1.541,-1.292,m['steel'],.047)
        p.panel(transverse,x-.138,x+.138,.209,1.485,-1.546,-1.371,m['graphite'],.044)
        p.panel(transverse,x-.083,x+.083,.859,1.312,-1.591,-1.535,m['ink'],.032)
        for j in range(4):
            z=.906+j*.093
            lamps.panel(transverse,x-.049,x+.049,z,z+.052,-1.598,-1.588,m['amber'],.009)
        p.panel(transverse,x-.095,x+.095,.372,.671,-1.565,-1.544,m['ink'],.024)
        # Amber conduit turns away from the console into the belt base.
        points=[(.838,.226),(.975,.226),(.975,.444),(1.067,.532),(1.205,.532),
                (1.205,.657),(1.016,.657),(.838,.491)]
        fixed.prism(transverse,[(s*u,z) for u,z in points],-1.443,-1.226,m['orange'])
    p.panel(transverse,-.603,.603,.733,1.487,-1.604,-1.424,m['cream'],.109)
    p.panel(transverse,-.531,.531,.798,1.414,-1.638,-1.599,m['graphite'],.085)
    p.panel(transverse,-.468,.468,.844,1.372,-1.646,-1.635,m['ink'],.053)
    supply_mark(lamps,0,1.105,-1.649,.294,m['cyan'])
    for s in (-1,1):
        x=s*.402
        for z in (.933,1.277):
            lamps.panel(transverse,x-.011,x+.011,z-.032,z+.032,-1.657,-1.643,m['cyan'],.005)
    p.panel(transverse,-.55,.55,.527,.789,-1.734,-1.428,m['ochre'],.049)
    for x in (-.315,0,.315):
        p.panel(transverse,x-.116,x+.116,.573,.740,-1.758,-1.723,m['graphite'],.034)
        lamps.panel(transverse,x-.072,x+.072,.633,.684,-1.769,-1.755,m['amber'],.011)
    p.panel(transverse,-.525,.525,.133,.547,-1.604,-1.433,m['ink'],.054)
    for j in range(4):
        z=.169+.091*j
        p.panel(transverse,-.394,.394,z,z+.036,-1.617,-1.601,m['steel'],.008)


def loaded_carrier(scene, part, m):
    # Reuse the three separate islands above the rim of the warehouse Mk1 tray.
    tray=next(o.data for o in scene.objects if 'Open Mk1 tray' in o.name)
    adjacent=[[] for _ in tray.vertices]
    for a,b in (e.vertices for e in tray.edges):
        adjacent[a].append(b)
        adjacent[b].append(a)
    selected=set()
    for vertex in tray.vertices:
        if vertex.co.z <= .4 or vertex.index in selected:
            continue
        stack=[vertex.index]
        while stack:
            index=stack.pop()
            if index not in selected:
                selected.add(index)
                stack.extend(adjacent[index])
    assert selected, 'Missing display stock on the Mk1 tray'
    base=min(tray.vertices[i].co.z for i in selected)
    part.panel(xy,-.31,.31,-.064,.064,.027,.055,m['graphite'],.02)
    remap={}
    for index in sorted(selected):
        x,y,z=tray.vertices[index].co
        remap[index]=len(part.vertices)
        part.vertices.append((x*.76,y*.76,.055+(z-base)*.76))
    for face in tray.polygons:
        if face.vertices[0] in selected:
            mat=tray.materials[face.material_index]
            if mat not in part.slots:
                part.slots.append(mat)
            part.faces.append(tuple(remap[i] for i in face.vertices))
            part.colors.append(part.slots.index(mat))


def carriers(scene,group,m,attack):
    # The continuous rubber bed stays in the housing. Ribs and loaded carriers follow
    # its centreline, including the quarter turn, at a uniform linear speed.
    for loaded in (False,True):
        part=Panels('Loaded carrier' if loaded else 'Belt rib',.005)
        part.panel(xy,-.358,.358,-.022,.022,.001,.036,m['steel'],.011)
        if loaded:
            loaded_carrier(scene,part,m)
        master=part.finish(group)
        for s in (-1,1):
            for i in range(24):
                if (i%4==0)!=loaded:
                    continue
                if master.animation_data is None:
                    obj=master
                else:
                    obj=master.copy()
                    obj.animation_data_clear()
                    group.objects.link(obj)
                obj.name=f'Feeder_Track_{s}_{i:02}'
                bind(obj,attack)
                for frame in range(1,BELT_FRAMES+2):
                    step=(frame-1+i*4)%BELT_FRAMES
                    distance=LENGTH*step/BELT_FRAMES
                    x,y,z,yaw,pitch=path(distance)
                    # The transfer to the return run takes place inside the two ports.
                    visible=float(step!=0)
                    key(obj,frame,location=(s*x,y,z),
                        rotation_euler=(pitch,0,s*(yaw-math.pi/2)),scale=(visible,)*3)
    linear(attack)
    # Never interpolate the hidden return across the room between two frames.
    for slot in attack.slots:
        curves = attack.layers[0].strips[0].channelbag(slot).fcurves
        visibility = curves.find('scale', index=0).keyframe_points
        for i, point in enumerate(visibility):
            if i and point.co.y == 0:
                for curve in curves:
                    curve.keyframe_points[i-1].interpolation = 'CONSTANT'


def vibration(box,action,duration):
    """A small, periodic motor wobble. Both loops meet at the neutral pose."""
    bind(box,action)
    for tick in range(duration+1):
        phase=math.tau*(tick % IDLE_FRAMES)/IDLE_FRAMES
        motor=math.sin(9*phase)
        ripple=math.sin(13*phase)
        key(box,tick+1,
            location=(.0024*motor,.0012*ripple,.0028*math.sin(11*phase)+.0007*motor),
            rotation_euler=(.0007*math.sin(7*phase),.0013*motor,0))
    box.animation_data.action=None


def clip(obj,action,start,hold_before=True):
    """Keep local clip time independent of the warehouse preview timeline."""
    anim=obj.animation_data
    slot=next(s for s in action.slots if s.name_display==obj.name)
    anim.action=None
    if not anim.nla_tracks:
        track=anim.nla_tracks.new()
        track.name='Feeder'
    else:
        track=anim.nla_tracks[0]
    strip=track.strips.new(action.name,start,action)
    strip.action_slot=slot
    strip.extrapolation='HOLD' if hold_before else 'HOLD_FORWARD'


def loose_panels(group,m,failure):
    # The lower grille and the two side covers release independently and fall
    # face-up. Sample the rotated bounding box to keep their lower edges on the deck.
    parts=[
        ('Apron',0,-1.669,.331,.449,.185,1,0),
        ('LeftCover',-.683,-1.612,.514,.117,.182,3,-1),
        ('RightCover',.683,-1.612,.514,.117,.182,6,1)
    ]
    for name,x,y,z,w,h,release,side in parts:
        p=Panels('Feeder_'+name,.007)
        p.panel(transverse,-w,w,-h,h,-.029,.029,m['orange'],.031)
        if side:
            p.panel(transverse,-.084,.084,-.122,.122,-.039,-.028,m['steel'],.021)
            for t in (-.063,0,.063):
                p.panel(transverse,-.056,.056,t-.013,t+.013,-.044,-.038,m['ink'],.006)
        else:
            for start in (-.427,-.203,.021):
                p.prism(transverse,[(start,-.151),(start+.112,-.151),
                        (start+.314,.151),(start+.202,.151)],-.035,-.029,m['ink'])
        obj=p.finish(group)
        bind(obj,failure)
        # Each NLA slot starts at its first key. Keep a shared rest frame
        # so the individual release delays survive the move to the timeline.
        key(obj,0,location=(x,y,z+.003),rotation_euler=(0,0,0))
        for tick in range(22):
            t=min(tick/13,1)
            tilt=t*math.pi/2
            bounce=max(0,(tick-13)/8)
            # Front points towards -Y. Negative X rotation leaves the trim on top.
            support=h*math.cos(tilt)+.029*math.sin(tilt)
            clearance=max(0,z-support-4.905*(max(0,tick-5)/24)**2)
            lift=.135*bounce*(1-bounce)
            pos=(x+side*.202*t,y-.354*(1-(1-t)**2),support+clearance+lift+.003)
            key(obj,release+tick,location=pos,rotation_euler=(-tilt,0,(side*.37+.056)*t))


def feeder_materials(paint):
    m={key:bpy.data.materials[name] for key,name in {
        'olive':'Stock | olive','strap':'Stock | olive_trim','ink':'Vents | deep ink',
        'cream':'Frames | warm ivory','teal':'Hull | oxidised teal','graphite':'Structure | blueberry graphite',
        'steel':'Structure | muted steel','amber':'Lens | warm centre','paint':'Paint | marigold'
    }.items()}
    m['ochre']=paint('Feeder | honey enamel','D79534')
    m['orange']=paint('Feeder | safety orange','F48C1E')
    m['cyan']=paint('Feeder | display','3CFAFF',.42,3.1)
    return m


def housing(m):
    shell=Panels('Feeder_Housing',.011)
    box=Panels('Feeder_Controller',.011)
    display=Panels('Feeder_Indicators',.002)
    lamps=Panels('Feeder_PortLights',.002)
    storage(shell,m)
    console(box,display,shell,m)
    for side in (-1,1):
        track(shell,lamps,side,m)
    return shell,box,display,lamps


def build_feeder(scene, paint):
    group=bpy.data.collections.new(COLLECTION)
    scene.collection.children.link(group)
    m=feeder_materials(paint)
    shell,controller,display,lamps=housing(m)
    shell.finish(group)
    box=controller.finish(group)
    indicators=display.finish(group)
    ports=lamps.finish(group)
    idle=bpy.data.actions.new('Feeder_Idle')
    attack=bpy.data.actions.new('Feeder_Attack')
    carriers(scene,group,m,attack)
    vibration(box,idle,IDLE_FRAMES)
    vibration(box,attack,BELT_FRAMES)
    clip(box,idle,1)
    clip(box,attack,ATTACK,hold_before=False)
    failure=bpy.data.actions.new('Feeder_Destroy')
    for light in (indicators,ports):
        bind(light,failure)
        key(light,0,scale=(1,1,1))
        key(light,1,scale=(0,0,0))
    loose_panels(group,m,failure)
    linear(failure)
    for obj in group.objects:
        obj.parent=scene.objects['Feeder']
        if obj.animation_data and obj.animation_data.action==attack:
            clip(obj,attack,ATTACK)
        elif obj.animation_data and obj.animation_data.action==failure:
            if obj!=ports:
                obj.parent=box
            clip(obj,failure,FAILURE-1)
    scene.frame_start=1
    scene.frame_end=END
    for frame,label in [(1,'Idle'),(9,'Press'),(20,'Dispense'),(59,'Take'),
                        (ATTACK,'Attack'),(FAILURE,'Destroy'),(END,'Offline')]:
        if label in scene.timeline_markers:
            scene.timeline_markers[label].frame=frame
        else:
            scene.timeline_markers.new(label,frame=frame)
    scene.frame_set(1)
