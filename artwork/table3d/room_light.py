"""Second UV set and a Cycles lightmap for the permanent El Perico interior."""
from math import ceil, radians

import bpy
from mathutils import Vector


SIZE = 2048
UV = 'Room light'
PAD = 3


def light_uv(ob):
    # Keep the print or the plank grain on UV0, including repetitions.
    layers = ob.data.uv_layers
    atlas = layers.new(name=UV, do_init=False)
    layers[0].active_render = True
    return atlas.data


def unwrap(club, plaster):
    # A wall has four separate pieces around the window. Share one projection
    # across that opening so the gradient stays continuous on either side.
    uv = light_uv(plaster)
    for face in plaster.data.polygons:
        # The walls face south, west, north and east in Blender.
        side = ((0, -1), (-1, 0), (0, 1), (1, 0)).index(tuple(face.normal.xy))
        x = (side % 2) * (SIZE // 2) + PAD
        y = (2 + side // 2) * (SIZE // 4) + PAD
        for i in face.loop_indices:
            u, v = plaster.data.uv_layers[0].data[i].uv
            uv[i].uv = ((x + u * (SIZE / 2 - 2 * PAD)) / SIZE,
                        (y + v * (SIZE / 4 - 2 * PAD)) / SIZE)

    # The joinery consists of convex facets, from long floorboards to
    # millimetre-wide radio dials. Project along the long edge and reserve
    # at least a few texels for the narrow faces. A plain planar unwrap
    # would overlap the undersides of the shelves and the shutter blades.
    mesh = club.data
    uv = light_uv(club)
    charts = []
    for face in mesh.polygons:
        points = [mesh.vertices[i].co for i in face.vertices]
        edges = (a - b for a, b in zip(points, points[1:] + points[:1]))
        u = max(edges, key=lambda edge: edge.length_squared).normalized()
        v = face.normal.cross(u).normalized()
        xs = [p.dot(u) for p in points]
        ys = [p.dot(v) for p in points]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        if h > w:
            w, h, xs, ys = h, w, ys, xs
        # Concentrate resolution around eye level. The back of the ceiling
        # and the undersides of the floorboards are never seen in play.
        z = face.center.z
        density = 1 if z < 2.8 else .26
        if z < -.001 or z > 3:
            density = 0
        charts.append((face, xs, ys, w * density, h * density))

    # Pack rows into the other half of the atlas with gutters for mipmaps.
    charts.sort(key=lambda c: -c[4])
    for scale in range(144, 0, -4):
        x = y = row = 0
        rects = []
        for face, xs, ys, w, h in charts:
            width, height = max(2, ceil(w * scale)), max(2, ceil(h * scale))
            if x + width + 2 * PAD > SIZE:
                x, y, row = 0, y + row, 0
            row = max(row, height + 2 * PAD)
            if y + row > SIZE // 2:
                break
            rects.append((x + PAD, y + PAD, width, height))
            x += width + 2 * PAD
        else:
            break
    if len(rects) != len(charts):
        raise ValueError('Room lightmap does not fit')
    print('Lightmap texels/metre:', scale, flush=True)
    for (face, xs, ys, _, _), (x, y, width, height) in zip(charts, rects):
        x0, y0 = min(xs), min(ys)
        du = width / max(1e-7, max(xs) - x0)
        dv = height / max(1e-7, max(ys) - y0)
        for i, a, b in zip(face.loop_indices, xs, ys):
            uv[i].uv = ((x + (a - x0) * du) / SIZE, (y + (b - y0) * dv) / SIZE)


def illuminate(scene):
    scene.world = bpy.data.worlds.new('Caracas at dusk')
    scene.world.color = (.135, .24, .44)

    def lamp(name, kind, location, power, color, size, target=None):
        data = bpy.data.lights.new(name, kind)
        ob = bpy.data.objects.new(name, data)
        scene.collection.objects.link(ob)
        ob.location = location
        data.energy = power
        data.color = color
        if kind == 'AREA':
            data.shape = 'DISK'
            data.size = size
        elif kind == 'SUN':
            data.angle = radians(size)
        else:
            data.shadow_soft_size = size
        if target is not None:
            ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()

    lamp('Opal pendant', 'POINT', (0, 0, 1.865), 112, (1, .743, .50), .22)
    lamp('Last sun', 'SUN', (.919, -1, .121), 4.2, (1, .55, .21), .83, (0, 0, 0))
    for side in range(4):
        def at(x, y, z):
            for _ in range(side):
                x, y = y, -x
            return x, y, z
        warm = side in (0, 1)
        lamp('Window wash', 'AREA', at(1.53, 3.38, 1.75), 30 if warm else 26,
             (1, .64, .38) if warm else (.31, .61, 1), 1.3, at(.7, 1.42, .6))
        lamp('Reflected sky', 'AREA', at(.18, 2.11, 2.33), 15,
             (.30, .58, 1), 1.16, at(1.33, 3, 1.43))
        lamp('Shelf pool', 'AREA', at(-1.84, 2.255, 2.235), 9.1,
             (1, .68, .37), .32, at(-1.46, 3, 1.07))
        lamp('Sill bounce', 'AREA', at(1.72, 2.31, 1.64), 2.65,
             (.98, .63, .31) if warm else (.42, .64, 1), .58, at(1.17, 2.86, .8))


def finish(image, output):
    # Filter in linear light before quantizing. The three-pixel radius
    # stays inside the padding around every island, even on a cup handle.
    import numpy as np
    pixels = np.empty((SIZE, SIZE, 4), dtype=np.float32)
    image.pixels.foreach_get(pixels.ravel())
    rgb = pixels[:, :, :3]
    if not np.isfinite(rgb).all() or any(half.max() <= 0 for half in np.split(rgb, 2)):
        raise ValueError('Missing or invalid room lighting')
    np.clip(rgb, 0, 2, out=rgb)
    for axis in (0, 1):
        a = rgb.swapaxes(0, axis)
        padded = np.pad(a, ((3, 3), (0, 0), (0, 0)), mode='edge')
        a[:] = sum(w * padded[i:i+SIZE] for i, w in enumerate((1, 6, 15, 20, 15, 6, 1))) / 64
    # Cool fill keeps the hand-painted grain in the deepest shade.
    rgb *= (.445, .454, .462)
    rgb += (.053, .068, .09)
    image.pixels.foreach_set(pixels.ravel())
    # Store half the linear diffuse response in sRGB to keep the brightest
    # patches of sunlight. Both WebPs use the same UV layout.
    image.file_format = 'WEBP'
    image.filepath_raw = str(output / 'room-light.webp')
    image.save(quality=89)
    image.scale(SIZE // 2, SIZE // 2)
    image.filepath_raw = str(output / 'room-light-small.webp')
    image.save(quality=87)


def bake_room(output):
    scene = bpy.context.scene
    club = bpy.data.objects['Club']
    plaster = bpy.data.objects['Plaster']
    unwrap(club, plaster)
    illuminate(scene)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 96
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.sample_clamp_direct = 6.0
    scene.cycles.sample_clamp_indirect = 2.0
    # The skyline is a backlit set outside the windows. Neither the moving
    # cabins nor the cutout mountains belong in the room's shadow maps.
    for obj in scene.objects:
        if obj.name.startswith(('Valley', 'Teleferico')):
            obj.visible_shadow = False
            obj.visible_diffuse = False
    image = bpy.data.images.new(UV, SIZE, SIZE, alpha=False, float_buffer=True)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in (club, plaster):
        ob.select_set(True)
        for m in ob.data.materials:
            node = m.node_tree.nodes.new('ShaderNodeTexImage')
            m.node_tree.nodes.active = node
            node.image = image
            node.label = UV
            node.location = (-220, -480)
    bpy.context.view_layer.objects.active = club
    # Bake light only. The original inks are sampled separately at full
    # resolution, including on surfaces that share a single wood texture.
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'},
                        uv_layer=UV, margin=PAD, margin_type='EXTEND', use_clear=True)
    finish(image, output)
    # Keep the high resolution atlas packed in the editable .blend and
    # leave each material's image node selected as the next bake target.
    packed = bpy.data.images.load(str(output / 'room-light.webp'))
    packed.pack()
    for ob in (club, plaster):
        for m in ob.data.materials:
            m.node_tree.nodes.active.image = packed
    bpy.data.images.remove(image)
    packed.name = UV
