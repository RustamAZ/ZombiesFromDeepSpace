"""Blender 5.3 -b --factory-startup --python-exit-code 1 -P tools/blender/build_canteen_kiosk.py -- kiosk kiosk-closed kiosk-aisle movie
Build an independent high-detail preview. All dimensions in metres. +Y in the bay points out to space.
"""
import sys
from pathlib import Path
from math import sin, cos, pi, tau
import random

sys.path.insert(0,str(Path(__file__).resolve().parent))
import build_canteen as b
from build_canteen import (bpy, sc, V, Form, xy, xz, sides, group, empty, keys, lamp,
    stroke, icon, paint, cream, rose, clay, teal, deep, slate, navy, ink, steel, chrome,
    orange, yellow, honey, cherry, ruby, gold, lemon, hot, mint, polar, scarlet, bread)

b.out=b.out.with_name('Canteen_Kiosk_High.blend')
sc.name='Canteen • Orbital diner'
frame=group('12 • Service hatch | enamel & hardware')
display=group('13 • Order | five replaceable tiles')
shutter=group('14 • Shutter | linked steel slats')
service=group('15 • Delivery | plate & burger')
vista=group('16 • Preview | orbital backdrop')
screen=paint('Screen • midnight','092233',.42,.26)
blue=paint('Aqua • bezel','3295A5',.25,.25,.24)
signal=paint('Signal • go','24FFA7',5.3)
red=paint('Signal • wait','FF2837',5.8)
aluminium=paint('Roller • satin','8491A5',0,.34,.45)
porcelain=paint('Plate • porcelain','FFF3D7',0,.21)
tangerine=paint('Service • enamel','F74F1B',0,.26)
order=('Patty','Cheese','Tomato','Lettuce','Sauce')

def bolt(p,x,y,z,r=.034):
    p.rod((x,y+.012,z),(x,y-.009,z),r,navy,12)
    p.rod((x,y-.009,z),(x,y-.018,z),r*.69,steel,6)
    p.face(x,y-.019,z,r*.84,r*.22,.004,slate)

def chassis(root):
    p=Form('Bay • insulated hull',.009)
    for s in sides:
        p.face(1.59*s,.27,2.75,.62,5.5,.54,deep)
    for lo,hi in [(0,1.005),(2.976,5.5)]:
        p.face(0,.27,(lo+hi)/2,2.56,hi-lo,.54,deep)
    p.face(0,.529,2.799,2.56,.354,.022,deep)
    p.face(0,-.055,4.92,3.755,1.03,.16,slate,.073)
    p.face(0,-.055,4,3.755,.78,.16,clay,.073)
    p.face(0,-.055,3.282,3.755,.636,.16,cream,.073)
    p.face(0,-.055,.52,3.755,1.04,.16,teal,.048)
    for s in sides:
        p.face(1.58*s,-.067,1.83,.575,1.75,.18,rose)
    p.done(frame,root)
    p=Form('Bay • air seal & guides',.007)
    for y,d in [(-.139,.102),(.335,.487)]:
        p.rim(0,y,1.825,2.76,1.87,d,.158,navy,.185)
    p.rim(0,.454,1.825,2.495,1.596,.216,.054,teal,.137)
    p.rim(0,.361,1.825,2.422,1.532,.035,.02,mint,.119)
    p.rim(0,-.181,1.825,2.89,1.99,.186,.234,deep,.248)
    p.rim(0,-.269,1.825,2.704,1.84,.086,.128,steel,.23)
    p.rim(0,-.321,1.825,2.583,1.741,.044,.069,ink,.18)
    p.rim(0,-.345,1.825,2.511,1.67,.021,.027,polar,.158)
    for s in sides:
        x=1.38*s
        p.face(x,-.244,1.863,.43,2.025,.336,cream,.115)
        p.face(x,-.407,1.83,.32,1.36,.097,tangerine,.091)
        p.face(x,-.471,1.83,.229,.91,.057,ruby,.063)
        p.face(x,-.512,1.83,.194,.832,.042,ink,.053)
        for z in [1.207,2.453]:bolt(p,x,-.463,z)
        for z in [1.292,2.367]:p.face(x,-.461,z,.139,.029,.015,cream,.006)
        for z in [1.081,2.593]:
            p.face(x,-.398,z,.416,.196,.12,teal,.039)
            bolt(p,x,-.463,z,.042)
        p.face(s*1.193,-.054,1.83,.05,1.61,.045,aluminium)
        p.face(s*1.193,.082,1.83,.05,1.61,.045,aluminium)
    p.done(frame,root)
    p=Form('Launch • reinforced sill',.013)
    p.box(0,-.567,.113,2.803,1.019,.194,navy,.134)
    p.box(0,-.56,.503,2.68,.993,.61,teal,.124)
    p.box(0,-.56,.281,2.701,1.007,.086,deep,.136)
    p.box(0,-.616,.775,2.98,1.223,.116,deep,.17)
    for s in sides:
        x=s*1.28
        p.face(x,-1.035,.436,.244,.72,.193,cream,.055)
        p.face(x,-1.108,.239,.272,.367,.12,tangerine,.049)
        bolt(p,x,-1.173,.224)
        p.face(s*.901,-1.063,.531,.406,.331,.056,deep,.041)
        for j in range(3):
            p.face(s*.901,-1.106,.446+j*.085,.311,.054,.044,ink,.016)
            p.face(s*.901,-1.122,.464+j*.085,.312,.019,.019,steel,.007)
    p.face(0,-1.061,.525,1.26,.494,.104,navy,.117)
    p.face(0,-1.135,.525,1.125,.39,.082,orange,.089)
    p.face(0,-1.19,.525,1.014,.323,.051,screen,.077)
    p.box(0,-.521,.853,3.113,1.631,.102,tangerine,.223)
    p.box(0,-.521,.942,3.172,1.665,.148,cream,.217)
    p.box(0,-.467,1.015,2.801,1.37,.028,steel,.178)
    p.box(0,-.466,1.029,2.745,1.328,.018,navy,.154)
    p.box(0,.357,1.018,2.386,.399,.04,navy,.074)
    for s in sides:
        for i in range(5):
            p.box(s*(.821+i*.103),-.531,1.045,.056,.823,.019,slate,.019)
        for y in (-1.145,-.321):
            p.cyl(1.347*s,y,1.023,.038,.015,slate,8)
        for i in range(3):
            y=-.961+i*.312
            x=.627*s
            p.prism(xy,[(x+u,y+v) for u,v in [(-.095,0),(0,.073),(.095,0),(.095,.06),(0,.133),(-.095,.06)]],1.037,1.044,mint)
    p.done(frame,root)
    payout(root)
    p=Form('Launch • induction pad',.004)
    p.cyl(0,-.717,1.046,.538,.018,ink,64)
    for r,z,m in [(.51,1.059,blue),(.477,1.065,polar),(.445,1.068,deep),(.419,1.072,slate)]:
        p.cyl(0,-.717,z,r,.008,m,64)
    p.done(frame,root)
    lamp(root,'Service • footlight',(0,-1.27,.536),(0,-2.36,.03),'FF8714',12,.841,.14)

def payout(root):
    p=Form('Panel • ready chevrons',0)
    for i in (-1,0,1):
        x=i*.237
        stroke(p,[(x-.068,0,-.033),(x,0,.033),(x+.068,0,-.033)],.023,gold)
    ready=p.done(display,root,(0,-1.24,.525))
    keys(ready,'scale',[(1,(1,)*3),(54,(1,)*3),(57,(.001,)*3),(106,(.001,)*3),(110,(1.,)*3)])
    p=Form('Panel • payout +5',0)
    for r,y,m in [(.123,-.008,gold),(.095,-.017,bread),(.072,-.021,yellow)]:
        p.rod((-.242,y+.01,0),(-.242,y,0),r,m,16)
    p.prism(xz,[(-.29,0),(-.242,.062),(-.194,0),(-.242,-.062)],-.029,-.021,hot)
    for pts in [[(-.061,0),(.053,0)],[(-.004,-.057),(-.004,.057)],
                [(.307,.098),(.174,.098),(.174,.011),(.293,.011),(.32,-.01),(.32,-.072),(.293,-.098),(.17,-.098)]]:
        stroke(p,[(x,0,z) for x,z in pts],.018,lemon)
    result=p.done(display,root,(0,-1.244,.525))
    keys(result,'scale',[(1,(.001,)*3),(57,(.001,)*3),(60,(1.13,)*3),(63,(1,)*3),(84,(1,)*3),(87,(.001,)*3)])
    p=Form('Panel • standby',.002)
    p.soft(0,0,0,.488,.052,.027,red,.024)
    light_keys(p.done(display,root,(0,-1.232,.525)),88,105)

def marquee(root):
    p=Form('Marquee • winged crown',.014)
    p.face(0,-.216,3.248,3.11,1.34,.251,deep,.197)
    p.face(0,-.324,3.368,3.022,1.309,.213,cream,.182)
    for s in sides:
        for k in range(3):
            p.soft(s*(.96+.054*k),-.457,3.639+.105*k,.49+.082*k,.071,.061,tangerine,.032)
            p.soft(s*(.96+.054*k),-.499,3.639+.105*k,.41+.082*k,.033,.031,gold,.016)
    p.soft(0,-.413,3.819,1.522,.94,.181,tangerine,.387)
    p.soft(0,-.498,3.819,1.411,.839,.09,navy,.345)
    p.soft(0,-.55,3.819,1.332,.77,.053,screen,.338)
    p.done(frame,root)
    p=Form('Marquee • orbital burger',0)
    icon(p,'Burger',0,-.616,3.797,.711)
    for side in sides:
        pts=[(side*(.32+.54*sin(t*pi/17)),-.618,3.807+side*(.127+.19*sin(t*pi/17)-.132*cos(t*pi/17))) for t in range(18)]
        stroke(p,pts,.014,mint)
        p.egg(.849*side,-.616,3.807+side*.315,.044,.031,.044,hot)
    p.done(frame,root)

    p=Form('KDS • sealed monitor',.009)
    p.face(0,-.383,3.014,3.17,.981,.268,tangerine,.144)
    p.face(0,-.482,3.014,3.104,.901,.168,cream,.128)
    p.face(0,-.551,3.014,2.947,.787,.124,slate,.099)
    p.face(0,-.609,3.014,2.856,.712,.06,teal,.082)
    p.face(0,-.642,3.014,2.807,.67,.031,screen,.076)
    for s in sides:
        for t in sides:bolt(p,1.5*s,-.57,3.014+.259*t,.028)
    p.box(0,-.326,2.527,1.824,.255,.085,navy,.023)
    p.box(0,-.326,2.48,1.68,.158,.029,gold,.012)
    p.done(display,root)
    lamp(root,'Service • warming lamp',(0,-.354,2.436),(0,-.806,1.14),'FFDE94',85,1.528,.147)
    lamp(root,'Service • orbital bounce',(0,.301,2.265),(0,-1.54,1.17),'47BDFF',137,1.836,.708)
    lamp(root,'Service • cool key',(-2.51,-3.117,3.255),(0,-.722,1.472),'9AE1FF',213,1.66,1.02)

def light_keys(o,start,end):
    keys(o,'scale',[(start-1,(.001,)*3),(start,(1,)*3),(end,(1,)*3),(end+1,(.001,)*3)])

def indicators(root):
    p=Form('Order • guides',.003)
    for i,kind in enumerate(order):
        x=(i-2)*.553
        p.face(x,-.664,3.019,.464,.558,.018,deep,.057)
        p.face(x,-.679,3.019,.431,.524,.014,ink,.044)
        p.soft(x,-.698,2.833,.16,.031,.023,blue,.014)
        if i<4:
            u=x+.277
            stroke(p,[(u+a,-.695,3.057+h) for a,h in [(-.022,-.042),(.016,0),(-.022,.042)]],.011,mint)
        slot=empty(display,f'Order_Slot_{i+1}',(x,-.705,3.059),parent=root)
        slot['example_ingredient']=kind
        pic=Form('Order_Icon_'+kind,0)
        icon(pic,kind,0,0,0,.333 if kind!='Sauce' else .371)
        ob=pic.done(display,slot)
        f=29+4*i
        keys(ob,'scale',[(f-1,(1,)*3),(f+1,(1.108,)*3),(f+4,(1,)*3)])
        ok=Form('Matched • %02d'%(i+1),.002)
        ok.soft(0,0,0,.307,.041,.016,signal,.02)
        light_keys(ok.done(display,slot,(0,-.013,-.225)),f,79)
    p.done(display,root)
    for s in sides:
        for j in range(3):
            p=Form('Pilot • socket',.002)
            p.soft(0,0,0,.144,.231,.019,slate,.049)
            o=p.done(frame,root,(1.38*s,-.534,1.574+j*.256))
            for col,enabled in [(signal,True),(red,False)]:
                p=Form('Ready' if enabled else 'Busy',.003)
                p.soft(0,0,0,.106,.188,.021,col,.041)
                diode=p.done(frame,o,(0,-.014,0))
                start=65+j*2
                stop=114+j*2
                keys(diode,'scale',[(f,(1.,)*3 if on==enabled else (.001,)*3)
                                    for f,on in [(1,True),(start-1,True),(start,False),(stop-1,False),(stop,True),(120,True)]])
    # Cap the recipe screen with a separate illuminated standby panel while closed.
    p=Form('Order • sleep mode',.004)
    p.face(0,0,0,2.766,.65,.028,screen,.072)
    for s in sides:
        p.soft(s*.385,-.026,0,.55,.033,.02,blue,.016)
        for i in range(3):p.soft(s*(.732+i*.118),-.026,0,.074,.033,.02,blue,.016)
    p.soft(0,-.036,-.042,.243,.189,.028,scarlet,.038)
    stroke(p,[(.079*cos(i*pi/12),-.028,.031+.123*sin(i*pi/12)) for i in range(13)],.019,scarlet)
    p.rod((0,-.056,-.02),(0,-.061,-.02),.031,ink,12)
    p.face(0,-.058,-.064,.026,.067,.012,ink)
    cover=p.done(display,root,(0,-.761,3.014))
    keys(cover,'scale',[(1,(.001,)*3),(78,(.001,)*3),(82,(1,)*3),(101,(1,)*3),(106,(.001,)*3)])

def roll(root):
    # The leading rail descends in a straight track. The linked slats follow
    # a coil above the opening, behind the recessed cassette cover.
    rail=1.038
    pitch=.132
    pivot=2.65
    travel=1.586
    p=Form('Roller • master slat',.004)
    p.face(0,0,0,2.463,.131,.042,aluminium,.008)
    p.face(0,-.023,.008,2.434,.094,.018,steel,.016)
    p.face(0,-.034,-.042,2.43,.017,.01,slate,.006)
    p.face(0,-.03,.047,2.43,.009,.011,chrome,.003)
    for s in sides:
        bolt(p,s*1.082,-.034,.006,.02)
    blade=p.done(shutter,root)
    slats=[blade]
    for i in range(1,12):
        slat=blade.copy()
        shutter.objects.link(slat)
        slats.append(slat)
    p=Form('Shutter • locking beam',.006)
    p.face(0,0,0,2.448,.153,.089,navy,.03)
    p.face(0,-.048,0,2.191,.113,.036,honey,.019)
    for i in range(-5,6):
        x=i*.186
        p.prism(xz,[(x-.082,-.056),(x+.005,-.056),(x+.082,.056),(x-.005,.056)],-.071,-.065,slate)
    p.soft(0,-.083,0,.482,.139,.043,slate,.061)
    p.soft(0,-.112,0,.344,.052,.023,red,.024)
    beam=p.done(shutter,root)
    def pose(s):
        if s<=0:return (0,.01,pivot+s),0
        # Spiral spacing of 8 cm per turn leaves room for the hinge ribs.
        radius=.244
        a=(radius-(radius*radius-2*.013*s)**.5)/.013
        r=radius-.013*a
        return (0,.01+radius-r*cos(a),pivot+r*sin(a)),-a
    for f in [1,*range(69,91),*range(101,121)]:
        t=min(1,(f-69)/21) if f<=90 else (120-f)/19
        t=max(0,t)
        z=rail+travel*(1-t*t*(3-2*t))
        keys(beam,'location',[(f,(0,.01,z+.075))])
        for i,slat in enumerate(slats):
            slat.name=f'Shutter_Slat_{i+1:02d}'
            pos,tilt=pose(z+.15+(i+.5)*pitch-pivot)
            keys(slat,'location',[(f,pos)])
            keys(slat,'rotation_euler',[(f,(tilt,0,0))])
    return slats

def deliver(root):
    carrier=empty(service,'Plate_Launch',(0,-.717,1.124),parent=root)
    carrier['role']='order_handoff'
    p=Form('Plate • hover engine',.003)
    p.lathe(0,0,[(.184,-.039),(.269,-.034),(.301,-.008),(.28,.019)],deep,48)
    p.cyl(0,0,-.021,.294,.014,mint,48)
    for j in range(12):
        a=j*tau/12
        p.cyl(.314*cos(a),.314*sin(a),.023,.042,.037,orange,10)
    p.done(service,carrier)
    p=Form('Plate • orbit china',.002)
    p.lathe(0,0,[(.276,0),(.349,.004),(.427,.036),(.465,.078),(.463,.096),(.449,.106),
                  (.431,.097),(.406,.071),(.352,.049),(.25,.048)],porcelain,72)
    for z,r,color in [(.073,.462,cherry),(.094,.463,honey)]:
        stroke(p,[(u*r,v*r,z) for u,v in b.circle(72)],.008 if color==cherry else .004,color,True)
    p.done(service,carrier)
    # Share the actual canteen food meshes. Their local origins are the contact planes.
    burger=empty(service,'Order_Burger',(0,0,.049),parent=carrier)
    for name in ('Heel',*order,'Crown'):
        sample=bpy.data.objects['Burger_'+name]
        o=sample.copy()
        o.name='Delivery_'+name
        service.objects.link(o)
        o.parent=burger
        o.location.z-=.049
    pickup=empty(b.sockets,'Kiosk_Use',(0,-.73,1.291),parent=root)
    pickup['action']='sell_burger'
    pickup['counter_depth_m']=1.354
    keys(carrier,'location',[(1,(0,-.717,1.124)),(42,(0,-.717,1.124)),(49,(0,-.717,1.324)),
                            (53,(0,-.819,1.296)),(59,(0,.17,1.378)),(65,(0,3.18,1.507)),
                            (73,(-.66,9.3,1.972)),(80,(-2.2,17,3.76)),(88,(-6,29,8.48))])
    # Hold the last position out of sight. A fresh, empty plate rises on reopening.
    keys(carrier,'rotation_euler',[(1,(0,0,0)),(52,(0,0,0)),(61,(-.092,0,0)),(71,(.08,-.24,.15)),(88,(.311,.52,.79))])
    keys(carrier,'scale',[(1,(1,)*3),(82,(1,)*3),(87,(.001,)*3),(120,(.001,)*3)])
    keys(carrier,'location',[(89,(0,-.717,1.124)),(120,(0,-.717,1.124))])
    keys(carrier,'rotation_euler',[(89,(0,0,0)),(120,(0,0,0))])
    keys(carrier,'scale',[(107,(.001,)*3),(114,(1,)*3),(120,(1,)*3)])
    keys(burger,'scale',[(1,(1,)*3),(88,(1,)*3),(89,(.001,)*3),(114,(.001,)*3),(120,(1,)*3)])
    for i in range(-2,3):
        trail=Form('Hover jet • %d'%i,0)
        trail.rod((0,0,0),(0,-(1.47-.213*abs(i)),.063),.023,polar,12,.001)
        jet=trail.done(service,carrier,(.109*i,-.168,-.015))
        keys(jet,'scale',[(1,(.001,)*3),(54,(.001,)*3),(61,(1.,)*3),(73,(.82,)*3),(79,(.001,)*3)])
    return carrier

def nebula(root):
    sky=paint('Deep sky • emission','0A1433',1)
    nodes,links=sky.node_tree.nodes,sky.node_tree.links
    shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    tex=nodes.new('ShaderNodeTexNoise')
    tex.location=(-720,0)
    tex.inputs['Scale'].default_value=3.64
    tex.inputs['Detail'].default_value=4.7
    ramp=nodes.new('ShaderNodeValToRGB')
    ramp.location=(-428,0)
    lut=ramp.color_ramp
    lut.elements[0].position=.266
    lut.elements[1].position=.765
    for k,color in [(lut.elements[0],'080D22'),(lut.elements[1],'4172A2'),
                    (lut.elements.new(.456),'101E43'),(lut.elements.new(.598),'352872')]:
        k.color=(*b.linear(color),1)
    links.new(tex.outputs['Fac'],ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'],shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value=4.3
    p=Form('Space • distant gas cloud',0)
    p.face(0,39,2,27,17,.03,sky)
    obj=p.done(vista,root)
    obj.visible_shadow=False
    obj.visible_diffuse=False
    obj.visible_glossy=False

def backdrop(root):
    # Preview-only free-floating objects outside the hull, with open space for the flight.
    nebula(root)
    randomizer=random.Random(3017)
    p=Form('Far orbit • glitter',0)
    for i in range(116):
        x,z=randomizer.uniform(-5.3,5.3),randomizer.uniform(-.75,5.8)
        r=randomizer.uniform(.009,.026)
        m=randomizer.choice((mint,hot,polar))
        if i%10:
            p.egg(x,14,z,r,r,r,m,6)
        else:
            star=[(x+u*r*(1 if k%2 else 3.8),z+v*r*(1 if k%2 else 5.3)) for k,(u,v) in enumerate(b.circle(8))]
            p.prism(xz,star,14,14.01,m)
    p.done(vista,root)
    planet=empty(vista,'Orbit • sorbet',(2.063,12,1.79),parent=root)
    planet.scale=(.81,)*3
    planet.rotation_euler.y=-.32
    planet.rotation_euler.x=.27
    p=Form('Ice giant • cloud belts',0)
    mats=[paint('Orbit • '+h,h,3.8) for h in ('262B76','4139A1','785AE6','B488FF','FFAD7B','FFDF9C')]
    profile=[(.791*cos(i*pi/40),.791*sin(i*pi/40)) for i in range(-19,20)]
    p.lathe(0,0,profile,mats[0],36)
    p.slots=mats
    for i in range(38):
        band=([0]*12+[1,2,1,1,2,2,3,2,1,2,2,2,3,3,4,3,3]+[4]*6+[5]*3)[i]
        p.colors[i*36:(i+1)*36]=[band]*36
    p.colors[-1]=5
    p.done(vista,planet)
    p=Form('Ice giant • rings',.003)
    for r,m in [(1.121,mats[3]),(1.165,mats[4]),(1.21,mats[4]),(1.306,mats[5])]:
        stroke(p,[(u*r,v*r,0) for u,v in b.circle(64)],.025 if r<1.3 else .011,m,True)
    p.done(vista,planet)

def station(parent,x):
    root=empty(frame,'Orbital_Kiosk',(x,0,0),parent=parent)
    root['preview_recipe']=','.join(order)
    chassis(root)
    marquee(root)
    indicators(root)
    slats=roll(root)
    carrier=deliver(root)
    backdrop(root)
    for f,label in [(1,'Order ready'),(29,'Check ingredients'),(43,'Lift'),(53,'Send'),(69,'Close shutter'),(90,'Locked'),(101,'Reopen'),(114,'New order')]:
        sc.timeline_markers.new(label,frame=f)
    # Check clearance with respect to the opening, roller and walkable route.
    assert 9.6-1.355>6.37+.6
    for f in [1,*range(53,66),96,120]:
        sc.frame_set(f)
        deps=bpy.context.evaluated_depsgraph_get()
        if f in (1,96,120):
            origin=root.matrix_world@V((0,-1.69,2.082))
            direction=root.matrix_world.to_3x3()@V((0,1,0))
            hit,_,_,_,obj,_=sc.ray_cast(deps,origin,direction,distance=2.3)
            assert (obj in slats if f==96 else not hit),(f,obj)
        if 53<=f<=65:
            for ob in carrier.children_recursive:
                if ob.type!='MESH':continue
                to_frame=root.matrix_world.inverted()@ob.matrix_world
                for corner in ob.bound_box:
                    v=to_frame@V(corner)
                    if -.42<v.y<.56:assert abs(v.x)<1.15 and 1.074<v.z<2.433,(f,ob.name,v)
    sc.frame_set(1)

front=b.camera('09 • Orbital diner',(-3.85,1.9,2.216),(-9.6,1.9,2.129),39)
aisle=b.camera('10 • From the maze',(.764,1.415,1.67),(-9.6,1.9,1.58),24)
b.build(station,{'kiosk':front,'kiosk-closed':front,'kiosk-aisle':aisle})

if 'movie' in sys.argv:
    sc.camera=front
    front.data.lens=28
    sc.render.resolution_percentage=100
    sc.render.resolution_x,sc.render.resolution_y=1152,864
    sc.cycles.samples=6
    sc.render.image_settings.media_type='VIDEO'
    sc.render.image_settings.file_format='FFMPEG'
    sc.render.ffmpeg.format='MPEG4'
    sc.render.ffmpeg.codec='H264'
    sc.render.ffmpeg.constant_rate_factor='HIGH'
    sc.render.filepath=str(b.previews/'canteen-kiosk.mp4')
    bpy.ops.render.render(animation=True)
