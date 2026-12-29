"""Kiosk projections and rigid meshes for bake_canteen.py -- --kiosk."""
import bpy
from mathutils import Vector

tiles=[('KioskFace',0,0),('KioskPad',876,0),('KioskRoll',876,375),
       ('KioskLock',876,800),('KioskOrder',876,650)]

def project(b):
    root=b.O['Orbital_Kiosk']
    parts=[o for o in root.children_recursive if o.type=='MESH']
    def pick(*names):
        return [o for o in parts if o.name.startswith(names)]
    b.Projection('KioskFace',pick('Bay','Launch','Marquee','Pilot','KDS','Panel • ready','Order • guides'),
                 (0,0,2.2),b.X,b.Z,3.8,4.4,226,root)
    b.Projection('KioskPad',pick('Launch'),(0,-.52,0),b.X,b.Y,3.2,1.68,212,root)
    b.Projection('KioskRoll',pick('Shutter'),(0,0,1.84),b.X,b.Z,2.5,1.64,160,root)
    b.Projection('KioskLock',pick('Order • sleep'),(0,0,3.014),b.X,b.Z,2.78,.66,286,root)
    b.Projection('KioskOrder',pick('Order • guides','Order_Icon_'),(0,0,3.019),b.X,b.Z,2.76,.58,228,root)

def build(b):
    root=b.O['Orbital_Kiosk']
    # Use a reserved palette strip for edges and lamps, keeping one material per mesh.
    def add(name,m,pos=(0,0,0)):
        obj=bpy.data.objects.new(name,m.data(name))
        root.users_collection[0].objects.link(obj)
        obj.parent=root
        obj.location=pos
        b.keep.add(obj)
        return obj
    m=b.Low()
    key='KioskFace'
    for sign in b.sides:
        m.front(sign*1.554,-.153,2.2,.696,4.4,0,key,None)
        m.front(sign*1.38,-.536,1.83,.406,1.737,.392,key,'ab6658',.076)
        for j in range(3):
            m.front(sign*1.38,-.542,1.574+j*.256,.11,.188,0,'ff4257',None,.034)
    for lo,hi in [(0,1.044),(2.581,4.4)]:
        m.front(0,-.153,(lo+hi)/2,2.42,hi-lo,0,key,None)
    b.surround(m,0,-.357,1.815,2.723,1.912,.231,.195,.84,key,'23475a')
    m.front(0,-.587,3.757,2.725,1.073,.44,key,'80463e',.146)
    m.front(0,-.688,3.014,3.17,.98,.538,key,'e88250',.121)
    m.front(0,-1.126,.396,2.81,.792,1.0,key,'254555',.048)
    m.front(0,-1.229,.521,1.27,.494,.108,key,'352534',.068)
    b.slab(m,0,-.521,.794,3.172,1.665,.246,.217,'KioskPad',{-2:key,0:'eba888'})
    add('Diner • kiosk hull',m)
    m=b.Low()
    for sign in b.sides:
        for j in range(3):
            m.front(sign*1.38,-.553,1.574+j*.256,.111,.19,0,'45ffd0',None,.034)
    add('Kiosk_Ready',m)
    for i,name in enumerate(root['preview_recipe'].split(',')):
        x=(i-2)*.553
        m=b.Low()
        m.front(0,0,0,.465,.556,0,'KioskOrder',None,.048,lambda p:p+Vector((x,0,3.019)))
        add('Kiosk_'+name,m,(x,-.705,3.019))
    m=b.Low()
    m.front(0,-.739,3.014,2.755,.648,0,'KioskLock',None,.07)
    lock=add('Kiosk_Lock',m)
    lock.hide_render=True
    lock.hide_set(True)
    m=b.Low()
    m.front(0,.01,1.84,2.45,1.626,.05,'KioskRoll','32465b')
    add('Kiosk_Shutter',m,(0,0,1.62))
    m=b.Low()
    for i,(r,z,col) in enumerate([(.195,-.04,''),(.298,-.021,'284457'),(.301,-.009,'65efff'),
                                  (.349,.004,'334054'),(.462,.075,'efac8a'),(.464,.091,'ff512b'),
                                  (.438,.104,'fff3d4'),(.359,.049,'ffddbf')]):
        ring=b.loop(0,0,z,r,28)
        if i:m.band(last,ring,col)
        last=ring
    m.face(last,'ffe4c8')
    add('Kiosk_Plate',m,(0,-.717,1.124))
