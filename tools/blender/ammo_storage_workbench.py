"""Barricade workbench on the upper starboard deck. Local -Y faces the aisle."""
from math import cos, sin, pi, sqrt

import bpy

from ammo_storage_mesh import Panels, transverse as front, xy
from ammo_storage_soda import disc, stroke


COLLECTION = '08 • Barricade workbench'
ANCHOR = 'BarricadeWorkbench'
BACK_DEPTH = 2.06
ORIGIN = (7.42, 6.24, .008)
YAW = -pi/4


def plate(p, x, z, w, h, depth, thickness, material, cut=.025):
    p.panel(front, x-w/2, x+w/2, z-h/2, z+h/2, -depth, thickness-depth,
            material, min(cut, w*.45, h*.45))


def lens(p, x, z, w, h, depth, m):
    for inset, step, mat in [(0,0,'shadow'),(.023,.018,'copper'),(.047,.028,'lit')]:
        plate(p,x,z,w-2*inset,h-2*inset,depth+step,.036,m[mat],.055-inset*.55)


def screws(p,x,z,dx,dz,depth,m):
    for u in (x-dx,x+dx):
        for v in (z-dz,z+dz):
            disc(p,front,u,v,.022,-depth-.008,-depth+.002,m['shadow'],8)
            disc(p,front,u,v,.013,-depth-.011,-depth-.007,m['steel'],6)


def frame(p,m):
    plate(p,0,1.66,3.79,3.30,.148,.144,m['slate'],.42)
    plate(p,0,1.69,3.52,3.12,.18,.045,m['clay'],.39)
    for side in (-1,1):
        x=side*1.80
        plate(p,x,1.36,.332,2.69,.52,.48,m['teal'],.06)
        plate(p,x,.34,.38,.61,.572,.515,m['cream'],.065)
        plate(p,x,.088,.424,.174,.592,.56,m['slate'],.04)
        plate(p,x,2.225,.455,.709,.62,.58,m['cream'],.088)
        lens(p,x,2.225,.207,.485,.65,m)
        screws(p,x,2.225,.152,.266,.621,m)
        screws(p,x,.365,.103,.176,.574,m)
        pts=[(1.625,2.51),(1.972,2.51),(1.972,2.767),
             (1.498,3.241),(1.19,3.241),(1.19,2.913),(1.39,2.913),(1.625,2.678)]
        p.prism(front,[(side*a,b) for a,b in pts],-.537,-.033,m['teal'])
        stroke(p,front,(side*1.49,3.126),(side*1.861,2.755),.109,-.558,-.53,m['dark'])
        plate(p,side*1.066,3.065,.612,.358,.56,.517,m['cream'],.061)
        for u,v in ((1.813,2.69),(1.443,3.094),(.901,3.065)):
            disc(p,front,side*u,v,.023,-.568,-.533,m['slate'],8)
    plate(p,0,3.166,1.826,.481,.613,.58,m['cream'],.172)
    plate(p,0,3.108,1.51,.363,.668,.17,m['slate'],.147)
    lens(p,0,3.11,1.298,.235,.694,m)
    # Upper shelf and two brackets.
    plate(p,.008,2.456,2.448,.128,.739,.572,m['slate'],.044)
    plate(p,.008,2.461,1.935,.11,.758,.078,m['cream'])
    for x in (-.884,.884):
        disc(p,front,x,2.46,.019,-.77,-.751,m['steel'],8)
    for x in (-1.052,1.052):
        stroke(p,lambda u,v,d:(d,u,v),(-.186,2.19),(-.584,2.407),.081,
               x-.045,x+.045,m['dark'])
    plate(p,0,2.344,1.493,.132,.535,.351,m['dark'])
    plate(p,0,2.344,1.129,.055,.551,.027,m['lit'])


def tools(p,m):
    plate(p,-1.267,1.864,.582,1.006,.247,.091,m['slate'],.07)
    screws(p,-1.267,1.864,.223,.43,.249,m)
    # Open jaws are part of each spanner's outline.
    outline=[(-.037,.19),(-.093,.237),(-.103,.311),(-.074,.366),(-.042,.377),
             (-.042,.297),(-.021,.27),(.021,.27),(.042,.297),(.042,.377),
             (.074,.366),(.103,.311),(.093,.237),(.037,.19)]
    for x,z,k in [(-1.382,1.808,.934),(-1.141,1.949,.786)]:
        for a in (-1,1):
            disc(p,front,x,z+a*.258*k,.038,-.318,-.244,m['copper'],10)
        shape=outline+[(-u,-v) for u,v in outline]
        p.prism(front,[(x+k*u,z+k*v) for u,v in shape],-.353,-.299,m['silver'])
        plate(p,x,z,.023,k*.35,.359,.008,m['steel'],.008)


def diagram(p,m):
    for w,h,d,t,mat in [(1.74,.969,.273,.108,'dark'),(1.67,.896,.329,.063,'steel'),
                        (1.573,.803,.349,.028,'shadow'),(1.496,.745,.359,.014,'glass')]:
        plate(p,0,1.733,w,h,d,t,m[mat],.124)
    for a in (-1,1):
        for b in (-1,1):
            pts=[(a*u,1.733+b*v) for u,v in [(.568,.32),(.629,.32),(.691,.258),(.691,.211)]]
            for start,end in zip(pts,pts[1:]):
                stroke(p,front,start,end,.012,-.367,-.357,m['cyan'])
    def plank(a,b,w,depth):
        stroke(p,front,a,b,w,-depth,-depth+.008,m['cyan'])
        dx,dz=b[0]-a[0],b[1]-a[1]
        k=.014/(dx*dx+dz*dz)**.5
        stroke(p,front,(a[0]+k*dx,a[1]+k*dz),(b[0]-k*dx,b[1]-k*dz),
               w-.025,-depth-.003,-depth+.002,m['glass'])
    for i in range(3):
        plank((-.566,1.638+i*.079),(-.229,1.678+i*.114),.085,.371+i*.013)
    p.prism(front,[(-.102,1.724),(.005,1.724),(.005,1.674),(.107,1.759),
                   (.005,1.843),(.005,1.794),(-.102,1.794)],-.388,-.369,m['cyan'])
    for x in (.243,.557):
        plank((x,1.525),(x,1.975),.073,.369)
    for i in (-1,1):
        plank((.18,1.75+i*.104),(.62,1.75-i*.104),.091,.396+i*.011)
        for j in (-1,1):
            disc(p,front,.4+j*.157,1.75-j*i*.075,.011,-.416,-.408,m['cyan'],8)
    for i in range(3):
        plate(p,-.46+i*.145,1.458,.116,.028,.37,.015,m['cyan' if i==0 else 'teal'],.003)
    lens(p,.302,1.225,.718,.137,.336,m)
    # Flush illuminated workshop emblem on the backboard.
    plate(p,1.256,1.787,.584,.79,.211,.049,m['dark'],.063)
    plate(p,1.256,1.787,.511,.717,.216,.01,m['leaf'],.045)
    for i in (-1,1):
        plate(p,1.256,1.787+i*.277,.294,.014,.224,.009,m['lime'],.004)
    stroke(p,front,(1.122,1.605),(1.304,1.852),.069,-.228,-.214,m['lime'])
    stroke(p,front,(1.172,1.949),(1.431,1.76),.122,-.23,-.214,m['lime'])


def case(p,x,z,w,h,d,m):
    left,right=x-w/2,x+w/2
    p.panel(xy,left,right,-d,-d+.393,z,z+h*.773,m['olive'],.046)
    plate(p,x,z+.754*h,w-.04,.021,d+.004,.028,m['shadow'],.006)
    p.panel(xy,left-.01,right+.01,-d-.014,-d+.405,z+h*.749,z+h,m['trim'],.048)
    for j in (-1,1):
        u=x+j*w*.354
        plate(p,u,z+.839*h,.086,.304*h,d+.039,.168,m['brass'],.015)
        plate(p,u,z+.677*h,.049,.255*h,d+.046,.04,m['copper'],.009)
        plate(p,u,z+.139*h,.099,.26*h,d+.012,.129,m['trim'],.017)
        disc(p,front,u,z+.865*h,.012,-d-.044,-d-.037,m['ochre'],8)
    plate(p,x,z+.669*h,w*.326,.121,d+.044,.058,m['brass'],.02)
    plate(p,x,z+.669*h,w*.219,.045,d+.053,.015,m['shadow'],.01)


def counter(p,m):
    plate(p,.304,.509,2.652,1.013,.34,.197,m['dark'],.067)
    plate(p,.891,.485,1.067,.858,.356,.038,m['shadow'],.077)
    plate(p,-.392,.513,1.248,1.008,.97,.64,m['slate'],.055)
    # Recessed cubby opens toward the player. Its back is set behind the case.
    plate(p,-.384,.535,1.208,.916,1.007,.23,m['shadow'],.075)
    for z in (.321,.733):
        plate(p,-.392,z,1.127,.382,1.045,.168,m['slate'],.054)
        plate(p,-.392,z,1.053,.32,1.059,.027,m['steel'],.036)
        lens(p,-.392,z,.463,.158,1.082,m)
        for x in (-.828,.044):
            disc(p,front,x,z+.056,.027,-1.073,-1.058,m['shadow'],8)
    for x in (.287,1.506):
        plate(p,x,.551,.193,1.036,1.051,.86,m['cream'],.058)
        plate(p,x,.184,.221,.323,1.094,.909,m['cream'],.033)
        lens(p,x,.596,.13,.385,1.067,m)
    plate(p,.898,.122,1.03,.201,1.05,.872,m['slate'],.012)
    for i in range(4):
        x=.389+i*.251
        p.prism(front,[(x,.027),(x+.129,.027),(x+.257,.215),(x+.128,.215)],
                -1.058,-1.047,m['brass'])
    case(p,.894,.223,.819,.485,.981,m)
    plate(p,.894,.907,.899,.111,.967,.198,m['dark'])
    plate(p,.894,.907,.627,.045,.98,.02,m['lime'])
    # Stepped front edge and recessed grid mat.
    rim=[(-1.61,-.19),(1.61,-.19),(1.61,-.98),(.697,-.98),
         (.551,-1.13),(-.772,-1.13),(-.928,-.98),(-1.61,-.98)]
    p.prism(xy,rim,.988,1.188,m['cream'])
    plate(p,-.117,1.071,1.012,.174,1.144,.045,m['clay'])
    lens(p,-.117,1.072,.675,.142,1.156,m)
    p.panel(xy,-.731,.506,-1.064,-.441,1.187,1.204,m['dark'],.033)
    p.panel(xy,-.705,.48,-1.04,-.467,1.203,1.207,m['teal'],.019)
    for i in range(11):
        x=-.665+i*.1105
        p.panel(xy,x-.002,x+.002,-1.01,-.497,1.207,1.209,m['grid'])
    for i in range(6):
        y=-1.002+i*.099
        p.panel(xy,-.665,.44,y-.002,y+.002,1.207,1.209,m['grid'])


def corner_returns(p,m):
    # A closed chamfer behind the display and two short counters against the walls.
    # In each wing, u follows the wall and d measures its depth into the room.
    def wing(side,u,d):
        return side*(u-d)/sqrt(2), BACK_DEPTH-(u+d)/sqrt(2)

    back=[(-1.85,-.008),(1.85,-.008),(1.85,.14),(.36,1.63),(-.36,1.63),(-1.85,.14)]
    p.prism(xy,back,.017,2.938,m['dark'])
    p.prism(xy,back,2.938,3.004,m['teal'])
    for side in (-1,1):
        def wall(u,z,d):
            return (*wing(side,u,-d),z)
        def block(u0,u1,z0,z1,far,near,mat,cut=.04):
            p.panel(wall,u0,u1,z0,z1,-near,-far,m[mat],cut)

        # The diagonal work surface meets each return on an exact mitre.
        outline=[(side*1.61,-.98),(side*1.61,-.61),(side*2.02,-.61),
                 (side*2.02,-.057),wing(side,4.17,0),wing(side,4.255,.085),
                 wing(side,4.255,.736),wing(side,4.15,.8415),wing(side,3.457,.8415)]
        p.prism(xy,outline,.988,1.188,m['cream'])
        block(3.275,4.165,.011,.132,.054,.76,'slate')
        block(3.249,4.19,.12,1.002,.044,.779,'teal',.066)
        block(3.344,4.095,.239,.881,.771,.796,'dark',.066)
        block(3.389,4.05,.28,.84,.789,.81,'slate',.049)
        for z in (.415,.502,.589):
            block(3.507,3.932,z,z+.041,.804,.822,'shadow',.019)
        block(3.526,3.913,.711,.744,.807,.823,'brass',.008)
        block(3.51,4.057,1.033,1.137,.835,.865,'steel',.028)
        block(3.58,3.987,1.063,1.109,.858,.876,'lit',.017)
        # Backsplash and inset steel trays on the side extensions.
        block(3.08,4.198,1.185,1.418,.017,.126,'teal',.052)
        block(3.184,4.093,1.271,1.309,.12,.139,'brass',.015)
        def top(u,d,z):
            return (*wing(side,u,d),z)
        p.panel(top,3.335,4.10,.198,.694,1.188,1.206,m['steel'],.058)
        p.panel(top,3.382,4.053,.235,.657,1.205,1.21,m['slate'],.039)
        for u in (3.55,3.72,3.89):
            p.panel(top,u-.023,u+.023,.296,.596,1.21,1.216,m['dark'],.016)
    plate(p,-1.316,.511,.601,.964,.93,.663,m['teal'],.054)


def scrap(p,m):
    x=-1.38
    for d in (.414,1.08):
        plate(p,x,.405,.771,.778,d,.065,m['ochre'],.049)
        plate(p,x,.798,.84,.127,d+.043,.109,m['brass'],.028)
    for side in (-1,1):
        u=x+side*.351
        plate(p,u,.407,.079,.773,1.063,.72,m['copper'])
        plate(p,u,.803,.113,.133,1.109,.789,m['brass'])
        plate(p,u,.408,.102,.743,1.108,.117,m['brass'])
    plate(p,x,.102,.7,.106,1.112,.753,m['brass'])
    plate(p,x,.05,.733,.084,1.064,.689,m['ochre'])
    plate(p,x,.611,.633,.104,1.015,.621,m['shadow'])
    for i in range(3):
        a=i*2*pi/3
        arrow=[(-.105,.088),(-.043,.197),(.038,.197),(.072,.136),(.106,.156),
               (.101,.039),(-.006,.092),(.026,.11),(-.002,.157),(-.056,.06)]
        p.prism(front,[(x+u*cos(a)-v*sin(a),.449+u*sin(a)+v*cos(a))
                       for u,v in arrow],-1.089,-1.078,m['ivory'])
    for u,z,dx,d,mat in [(-1.472,1.318,-.228,.726,'wood'),(-1.542,1.128,-.173,.87,'ochre'),
                         (-1.438,1.283,.128,.979,'steel')]:
        stroke(p,front,(u,.674),(u+dx,z),.19,-d,-d+.073,m[mat])
        if mat=='steel':
            for r in (.413,.642,.871):
                disc(p,front,u+r*dx,.674+r*(z-.674),.038,-d-.006,-d+.001,m['shadow'])
        else:
            stroke(p,front,(u+dx*.4,.674+.4*(z-.674)),(u+dx*.95,.674+.95*(z-.674)),
                   .009,-d-.004,-d+.002,m['brass'])


def build_workbench(scene,anchor,paint):
    group=bpy.data.collections.new(COLLECTION)
    scene.collection.children.link(group)
    m={key:bpy.data.materials[name] for key,name in {
        'shadow':'Vents | deep ink','teal':'Hull | oxidised teal','dark':'Hull | petrol recess',
        'slate':'Structure | blueberry graphite','steel':'Structure | muted steel',
        'cream':'Frames | warm ivory','clay':'Hull | apricot porcelain','lit':'Lens | warm centre',
        'olive':'Stock | olive','trim':'Stock | olive_trim','brass':'Stock | brass',
        'copper':'Feeder | safety orange','cyan':'Feeder | display','ivory':'Paint | porcelain',
        'silver':'Soda | silver','leaf':'Soda | leaf','lime':'Soda | lime'
    }.items()}
    for key,color in [('glass','073B49'),('ochre','C18224'),('grid','90CABA'),('wood','C17033')]:
        m[key]=paint('Bench | '+key,color)
    p=Panels('Bench_Frame',.016)
    frame(p,m)
    p.finish(group)
    p=Panels('Bench_Top and drawers',.011)
    counter(p,m)
    p.finish(group)
    p=Panels('Bench_Blueprint',.002)
    diagram(p,m)
    p.finish(group)
    p=Panels('Bench_Tools and stock',.006)
    tools(p,m)
    case(p,-.493,2.52,.939,.33,.662,m)
    for bottom,top,r,mat in [(0,.09,.208,'slate'),(.087,.31,.196,'steel'),
                           (.146,.246,.201,'brass'),(.307,.353,.174,'silver')]:
        disc(p,xy,.653,-.451,r,2.52+bottom,2.52+top,m[mat],16)
    p.finish(group)
    p=Panels('Bench_Corner returns',.012)
    corner_returns(p,m)
    p.finish(group)
    p=Panels('Bench_Scrap bin',.006)
    scrap(p,m)
    bin_obj=p.finish(group)
    bin_obj.scale.y=.78
    bin_obj.location=(-.182,-.782,0)
    anchor.rotation_euler.z=YAW
    for obj in group.objects:
        obj.parent=anchor
