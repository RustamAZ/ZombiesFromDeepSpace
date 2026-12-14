"""Run in Blender background with the saved high scene, e.g. -- compare or -- clip."""
import bpy
import sys
import time
import statistics
from pathlib import Path

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
previews=here.parents[1]/'docs'/'previews'
sc=bpy.context.scene
assert bpy.app.background and sc.name=='Cryo Storage • High'
opts=sys.argv[sys.argv.index('--')+1:]
mist=bpy.data.collections['07 • Cold vapour']
if 'apply' in opts:
    from cryo_motion import install
    install(sc)
sc.camera=sc.objects['05 • Generator']
sc.frame_set(82)
sc.render.resolution_percentage=100
sc.render.resolution_x,sc.render.resolution_y=768,432
sc.cycles.samples=6
sc.cycles.use_denoising=True
sc.render.use_persistent_data=True
prefs=bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type='OPTIX'
    prefs.get_devices()
    if any(d.type=='OPTIX' for d in prefs.devices):
        for d in prefs.devices:d.use=d.type=='OPTIX'
        sc.cycles.device='GPU'
        sc.cycles.denoiser='OPTIX'
except TypeError:pass

if 'compare' in opts:
    print('Benchmark',sc.cycles.device,sc.cycles.samples,sc.render.resolution_x,sc.render.resolution_y)
    times={False:[],True:[]}
    for hidden in [True,False,False,True]:
        mist.hide_render=hidden
        for i,fr in enumerate([77,67,81,92,100,122]):
            sc.frame_set(fr)
            t=time.perf_counter()
            bpy.ops.render.render()
            if i:times[hidden].append(round(time.perf_counter()-t,4))
    for k,v in times.items():print('No mist' if k else 'Mist',v,'median',statistics.median(v))
    mist.hide_render=False

if 'still' in opts:
    sc.frame_set(82)
    sc.render.resolution_x,sc.render.resolution_y=1120,630
    sc.cycles.samples=14
    sc.render.filepath=str(previews/'cryo-unit.png')
    bpy.ops.render.render(write_still=True)

if 'clip' in opts:
    sc.frame_start=37
    sc.frame_end=163
    sc.render.resolution_x,sc.render.resolution_y=960,540
    sc.render.image_settings.media_type='VIDEO'
    sc.render.image_settings.file_format='FFMPEG'
    sc.render.ffmpeg.format='MPEG4'
    sc.render.ffmpeg.codec='H264'
    sc.render.ffmpeg.constant_rate_factor='HIGH'
    sc.render.filepath=str(previews/'cryo-generator.mp4')
    bpy.ops.render.render(animation=True)
