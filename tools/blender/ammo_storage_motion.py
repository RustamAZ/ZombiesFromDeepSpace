"""Keyframe the independent moving parts of the warehouse props at 24 fps."""
import math

import bpy


def bind(obj, action):
    anim = obj.animation_data_create()
    anim.action = action
    anim.action_slot = action.slots.new('OBJECT', obj.name)


def key(obj, frame, **values):
    for channel, value in values.items():
        setattr(obj, channel, value)
        obj.keyframe_insert(data_path=channel, frame=frame)


def linear(action):
    for slot in action.slots:
        for curve in action.layers[0].strips[0].channelbag(slot).fcurves:
            for point in curve.keyframe_points:
                point.interpolation = 'LINEAR'


def soda_purchase(scene):
    group = scene.collection.children['06 • Soda vending machine']
    button = group.objects['Soda_Button']
    action = bpy.data.actions.new('Soda_Purchase')
    bind(button,action)
    x,y,z = button.location
    for frame, press in [(1,0),(5,0),(9,1),(12,1),(17,0),(72,0)]:
        key(button,frame,location=(x,y+press*button['travel_local_y_m'],z))

    # The dispensed copy rolls on its side. Its grip origin matches the display can.
    can = group.objects['Soda_Can'].copy()
    direction = 1 if can.location.x < 0 else -1
    can.name = 'Soda_Dispensed'
    group.objects.link(can)
    bind(can,action)
    for frame, size in [(1,0),(14,0),(15,1),(54,1),(59,0),(72,0)]:
        key(can,frame,scale=(size,)*3)
    # Heights follow a short free fall and two diminishing bounces on the chute floor.
    for frame in range(14,37):
        t = (frame-14)/24
        h = max(0,.241-4.905*t*t)
        for start, duration in [(20,5),(25,3)]:
            if start <= frame <= start+duration:
                h = 4.905*(frame-start)*(start+duration-frame)/24**2
        roll = 1-(1-min(1,t/.91))**2
        key(can,frame,location=(direction*(-.266+.018*roll),-.369-.107*roll,.396+h),
            rotation_euler=(1.10*(roll-1),math.pi/2,.04*(1-roll)))
    linear(action)
