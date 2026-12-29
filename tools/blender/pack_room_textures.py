"""Run blender -b --factory-startup -P tools/blender/pack_room_textures.py after room exports.

Compress opaque room bakes once, in the GLBs served by the game. Keep source
images in Blender, alpha masks, palette lookups and existing JPEG/WebP intact.
"""
import json
import struct
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy

MODELS = Path(__file__).resolve().parents[2] / 'public/assets/models'
ROOMS = ('reactor-room', 'ammo-storage', 'canteen', 'greenhouse', 'cryo-storage', 'arcade')
HELD_TOOLS = ('repair_hammer_mk1', 'blaster_reference_v19', 'vacuum_reference_v2', 'soap-sprayer')
EXTENSION = 'EXT_texture_webp'


def encode(png, folder, scene):
    source = folder / 'tile.png'
    target = folder / 'tile.webp'
    source.write_bytes(png)
    image = bpy.data.images.load(str(source), check_existing=False)
    try:
        image.save_render(str(target), scene=scene)
        decoded = bpy.data.images.load(str(target), check_existing=False)
        try:
            assert tuple(decoded.size) == tuple(image.size) and min(decoded.size) > 0
        finally:
            bpy.data.images.remove(decoded)
    finally:
        bpy.data.images.remove(image)
    return target.read_bytes()


def pack(path, folder, scene):
    original = path.read_bytes()
    magic, version, length, size, kind = struct.unpack_from('<4sIII4s', original)
    assert (magic, version, length, kind) == (b'glTF', 2, len(original), b'JSON')
    doc = json.loads(original[20:20+size])
    assert len(doc['buffers']) == 1 and original[24+size:28+size] == b'BIN\0'
    binary = memoryview(original)[28+size:]
    views = doc['bufferViews']

    def data(view):
        start = view.get('byteOffset', 0)
        return binary[start:start+view['byteLength']]

    # Do not let chroma subsampling mix adjacent palette entries or sprite masks.
    replacements = {}
    for index, image in enumerate(doc['images']):
        if image.get('mimeType') != 'image/png' or 'bufferView' not in image:
            continue
        key = image['bufferView']
        png = data(views[key])
        if png[25] != 2 or len(png) < 65536 or 'Palette' in image.get('name', ''):
            continue
        webp = encode(png, folder, scene)
        if len(webp) >= len(png):
            continue
        replacements[key] = webp
        image['mimeType'] = 'image/webp'
        for texture in doc['textures']:
            if texture.get('source') == index:
                texture.setdefault('extensions', {})[EXTENSION] = {'source': texture.pop('source')}
    if not replacements:
        return
    for field in ('extensionsUsed', 'extensionsRequired'):
        if EXTENSION not in doc.setdefault(field, []):
            doc[field].append(EXTENSION)

    # Preserve all accessors, animation data and mesh bytes, including interleaved views.
    payload = bytearray()
    for i, view in enumerate(views):
        chunk = replacements[i] if i in replacements else data(view)
        view.update(byteOffset=len(payload), byteLength=len(chunk))
        payload.extend(chunk)
        payload.extend(bytes(-len(payload) % 4))
    doc['buffers'][0]['byteLength'] = len(payload)
    header = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    header += b' ' * (-len(header) % 4)
    prefix = struct.pack('<4sIII4s', magic, version, 28+len(header)+len(payload), len(header), kind)
    output = path.with_suffix('.glb.tmp')
    output.write_bytes(prefix + header + struct.pack('<I4s', len(payload), b'BIN\0') + payload)
    output.replace(path)
    print(path.name, len(original), '->', path.stat().st_size)


if __name__ == '__main__':
    scene = bpy.data.scenes.new('Room texture encoding')
    scene.view_settings.view_transform = 'Standard'
    scene.render.dither_intensity = 0
    settings = scene.render.image_settings
    settings.file_format = 'WEBP'
    settings.color_mode = 'RGB'
    settings.quality = 96
    with TemporaryDirectory() as tmp:
        models = HELD_TOOLS if sys.argv[-1] == 'held-tools' else ROOMS
        for model in (sys.argv[-1],) if sys.argv[-1] in ROOMS else models:
            pack(MODELS / (model+'.glb'), Path(tmp), scene)
