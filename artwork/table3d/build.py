"""Build scenes and web models with blender -b -P build.py, optionally -- player."""
import bpy
import sys
from subprocess import run
from math import cos, exp, sin, pi, radians
from mathutils import Vector, Matrix, Quaternion
from pathlib import Path
from collections import defaultdict
from random import Random
from tempfile import TemporaryDirectory
from struct import pack
from zlib import crc32, compress

SRC = Path(__file__).resolve().parent
STATIC = SRC.parents[1] / 'static' / 'table3d'
STATIC.mkdir(exist_ok=True)
parts=defaultdict(list)
bone_for=None
part='Environment'


def reset():
    global parts, bone_for, part
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    parts=defaultdict(list)
    bone_for=None
    part='Environment'


def mat(name, color, metal=0, rough=.8, glow=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    node=m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=(*color,1)
    node.inputs['Roughness'].default_value=rough
    node.inputs['Metallic'].default_value=metal
    if glow:
        node.inputs['Emission Color'].default_value=(*color,1)
        node.inputs['Emission Strength'].default_value=glow
    return m


def tabletop_texture(name, width, height, field):
    # Keep procedural wood/cloth portable in glTF by encoding their repeating
    # swatches once. All scene sources retain the packed image inside Blender.
    def chunk(kind, data):
        return pack('>I',len(data))+kind+data+pack('>I',crc32(kind+data)&0xffffffff)
    rows=bytearray()
    for y in range(height):
        rows.append(0)
        for x in range(width):
            rows.extend(max(0,min(255,round(v))) for v in field(x,y,width,height))
    png=(bytes.fromhex('89504e470d0a1a0a')+chunk(b'IHDR',pack('>IIBBBBB',width,height,8,2,0,0,0))
         +chunk(b'IDAT',compress(bytes(rows),8))+chunk(b'IEND',b''))
    with TemporaryDirectory() as directory:
        swatch=Path(directory)/(name+'.png')
        swatch.write_bytes(png)
        im=bpy.data.images.load(str(swatch))
        im.name=name
        im.pack()
    return im


def mapped(m,image,socket='Base Color'):
    tree=m.node_tree
    node=tree.nodes.new('ShaderNodeTexImage')
    node.image=image
    tree.links.new(node.outputs['Color'],tree.nodes.get('Principled BSDF').inputs[socket])


def table_uv(ob,rotate=0,offset=0,repeat=1,barrel=None):
    uv=ob.data.uv_layers.new(name='Timber and baize')
    ob.data.update()
    for face in ob.data.polygons:
        if barrel:
            from math import atan2
            vcoords=[]
            for idx in face.loop_indices:
                x,y,z=ob.data.vertices[ob.data.loops[idx].vertex_index].co
                u=(atan2(y-barrel[1],x-barrel[0])/(2*pi))%1
                vcoords.append((idx,z*2.7+offset,u))
            # Unwrap the seam on a single stave only.
            seam=max(v[2] for v in vcoords)-min(v[2] for v in vcoords)>.5
            for idx,v,u in vcoords:
                uv.data[idx].uv=(v,(u+int(seam and u<.5))*1.7)
            continue
        nx,ny,nz=face.normal
        for idx in face.loop_indices:
            x,y,z=ob.data.vertices[ob.data.loops[idx].vertex_index].co
            if rotate%2: x,y=y,x; nx,ny=ny,nx
            if abs(nz)>.55: u,v=x,y
            elif abs(nx)>.55: u,v=y,z
            else: u,v=x,z
            uv.data[idx].uv=(u*repeat+offset,v*repeat)
            if rotate%2: nx,ny=ny,nx
    return ob


def mesh(name,verts,faces,m):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(m)
    ob=bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(ob)
    if bone_for:
        group=ob.vertex_groups.new(name=bone_for)
        group.add(range(len(verts)),1,'REPLACE')
    parts[part].append(ob)
    return ob


def ringmesh(name,rings,m):
    n=len(rings[0])
    faces=[tuple(reversed(range(n)))]
    for i in range(len(rings)-1):
        for j in range(n):
            a=i*n+j; b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    return mesh(name,[pt for r in rings for pt in r],faces,m)


def box(name,p,size,m,bevel=0):
    x,y,z=p; w,d,h=[v/2 for v in size]
    c=min(bevel,w*.4,d*.4)
    outline=[(-w+c,-d),(w-c,-d),(w,-d+c),(w,d-c),(w-c,d),(-w+c,d),(-w,d-c),(-w,-d+c)] if c else [(-w,-d),(w,-d),(w,d),(-w,d)]
    return ringmesh(name,[[(x+a,y+b,z+t) for a,b in outline] for t in (-h,h)],m)


def oval(name,p,size,m,n=10):
    x,y,z=p; w,d,h=size
    rings=[]
    for zz,rr in [(-1,.17),(-.76,.7),(-.18,1),(.52,.88),(.89,.55),(1,.19)]:
        rings.append([(x+w*rr*cos(2*pi*i/n),y+d*rr*sin(2*pi*i/n),z+h*zz) for i in range(n)])
    return ringmesh(name,rings,m)


def tube(name,a,b,r,s,m,n=8):
    a,b=Vector(a),Vector(b)
    axis=(b-a).normalized()
    ref=Vector((0,0,1)) if abs(axis.z)<.9 else Vector((0,1,0))
    u=axis.cross(ref).normalized()
    v=axis.cross(u)
    return ringmesh(name,[[tuple(p+(u*cos(2*pi*i/n)+v*sin(2*pi*i/n))*rad) for i in range(n)] for p,rad in ((a,r),(b,s))],m)


def merge(label,objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    ob=objects[0]; bpy.context.view_layer.objects.active=ob
    if len(objects)>1: bpy.ops.object.join()
    ob.name=label
    return ob


def preview_hand(rig):
    # Print props belong only to the editable player scene. The browser deals
    # its own state-backed cards onto the same two grip points.
    atlas=bpy.data.images.load(str(STATIC/'cards.webp'))
    atlas.name='Hold preview – shared print atlas'
    atlas.pack()
    printing=mat('Preview card ink',(1,1,1),0,.79)
    mapped(printing,atlas)
    edge=mat('Preview card edge',(.84,.82,.70))
    scale=.76
    # Compose the same three-card rest hold as the renderer. The card stack
    # follows the support hand when the original actions are previewed.
    pinch_x=117*.19*scale
    pinch_h=-177*.18*scale
    outer_roll=-.17
    center_height=7*scale-pinch_x*sin(outer_roll)-pinch_h*cos(outer_roll)
    for side,sign in (('L',1),('R',-1)):
        grip=rig.data.bones['Grip.'+side].head_local
        forearm=rig.pose.bones['Forearm.'+side]
        hand=rig.pose.bones['Hand.'+side]
        x=64*scale+pinch_x*cos(outer_roll)-pinch_h*sin(outer_roll)
        target=on_card(sign*x,0,-sign*.8)*.001
        rotation=Quaternion(PAPER_FRONT,sign*.17)
        wrist=target+rotation@(hand.bone.head_local-grip)
        elbow=forearm.bone.head_local
        bend=(hand.bone.head_local-elbow).rotation_difference(wrist-elbow)
        forearm.matrix=Matrix.Translation(elbow)@bend.to_matrix().to_4x4()@Matrix.Translation(-elbow)@forearm.bone.matrix_local
        bpy.context.view_layer.update()
        hand.matrix=Matrix.Translation(target)@rotation.to_matrix().to_4x4()@Matrix.Translation(-grip)@hand.bone.matrix_local
    bpy.context.view_layer.update()
    for number,tile in enumerate((20,12,30)):
        spread=number-1
        roll=-spread*.17
        half_w,half_h,r=117*scale/2,177*scale/2,4.8*scale
        border=[]
        for x,z,start in [(half_w-r,half_h-r,0),(-half_w+r,half_h-r,90),(-half_w+r,-half_h+r,180),(half_w-r,-half_h+r,270)]:
            for j in range(5):
                a=radians(start+j*90/4)
                border.append((x+r*cos(a),z+r*sin(a)))
        n=len(border)
        verts=[]
        for depth in (-.34,.34):
            for x,h in border:
                xx=spread*64*scale+x*cos(roll)-h*sin(roll)
                hh=center_height-abs(spread)*7*scale+x*sin(roll)+h*cos(roll)
                verts.append(tuple(on_card(xx,hh,depth-spread*.8)*.001))
        faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        ob=mesh('Preview hand '+str(number+1),verts,faces,printing)
        ob.data.materials.append(edge)
        uv=ob.data.uv_layers.new(name='Print registration')
        for poly in ob.data.polygons:
            if poly.index>1:
                poly.material_index=1
                continue
            stamp=40 if poly.index==0 else tile
            for loop_index in poly.loop_indices:
                x,z=border[ob.data.loops[loop_index].vertex_index%n]
                u=(x/half_w+1)*.5
                if poly.index==1: u=1-u
                v=(z/half_h+1)*.5
                uv.data[loop_index].uv=((stamp%8*256+4+u*248)/2048,1-(stamp//8*384+4+(1-v)*376)/2304)
        # Parenting through the bone's rest transform avoids moving the props
        # when Blender is opened or when a library clip is previewed.
        ob.parent=rig;ob.parent_type='BONE';ob.parent_bone='Grip.L'
        bpy.context.view_layer.update()
        ob.matrix_parent_inverse=ob.matrix_world.inverted()
        ob['studio_preview']=True


def save(name, **texture_settings):
    bpy.ops.export_scene.gltf(filepath=str(STATIC/(name+'.glb')),export_format='GLB',export_animations=True,export_animation_mode='ACTIONS',export_cameras=False,export_lights=False,**texture_settings)
    # Keep the studio camera and the source lights editable in Blender.
    character=name=='player'
    if character:
        rig=bpy.data.objects['PlayerRig']
        # The tongue is a seña, hidden at rest just as it is in the match.
        rig.pose.bones['Tongue'].scale=(0,0,0)
        preview_hand(rig)
        for ob in bpy.context.scene.objects:
            if ob.name.startswith(('Body1','Body2','Body3','Head1','Head2','Head3','HairPart','HairWave','HairCurly','Hat','Glasses')):
                ob.hide_set(True)
                ob.hide_render=True
    target=Vector((0,0,1.10 if character else .98))
    cam_position=(.46,-1.85,1.29) if character else (.4,-2.18,1.42)
    bpy.ops.object.camera_add(location=cam_position)
    cam=bpy.context.object;cam.name='Studio camera';cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=46 if character else 36
    scene=bpy.context.scene;scene.camera=cam
    if character:
        scene.world=bpy.data.worlds.new('Dusk')
        scene.world.color=(.026,.048,.078)
    scene.render.engine='CYCLES';scene.cycles.samples=24
    scene.render.resolution_percentage=100;scene.render.resolution_x=960;scene.render.resolution_y=720
    # The room already has the lights that generated its bake.
    studio=[('Lamp',(-.45,-.65,1.98),62,(1,.79,.56),.45),('Night fill',(-1.5,-1.3,1.75),45,(.56,.68,.89),1.8),('Rim',(1.4,1.5,2.2),50,(1,.64,.37),1.1)]
    for label,loc,power,color,size in studio if character else ():
        bpy.ops.object.light_add(type='AREA',location=loc);light=bpy.context.object;light.name=label
        light.data.energy=power;light.data.color=color;light.data.shape='DISK';light.data.size=size
        light.rotation_euler=(target-light.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.shading.color_type='TEXTURE'
    bpy.ops.wm.save_as_mainfile(filepath=str(SRC/(name+'.blend')),compress=True)



def room_uv(ob, horizontal, vertical, origin):
    """Register a nonrepeating baked field to the dimensions of the room mesh."""
    # The room's objects are joined before export. A shared layer name keeps
    # every material's coordinates in glTF's first texture coordinate set.
    uv=ob.data.uv_layers.new(name='Timber and baize')
    u,v=Vector(horizontal),Vector(vertical)
    for loop in ob.data.loops:
        point=ob.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(u.dot(point)+origin[0],v.dot(point)+origin[1])
    return ob


def pigment(name, color, glow=0):
    """Use sRGB swatches for painted details, in linear space in Blender and glTF."""
    channels=[v/255 for v in bytes.fromhex(color)]
    return mat(name,tuple(v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in channels),glow=glow)


def print_sheets():
    # Use the same SVG rasterizer as the deck. Keep the vector masters in
    # source control and the packed lossless prints in the editable scene.
    images={}
    with TemporaryDirectory() as directory:
        run(['node',str(SRC/'prints.mjs'),directory],check=True)
        for sheet in ('Perico','Cantina','Felt','Pine','Valley'):
            image=bpy.data.images.load(str(Path(directory)/(sheet+'.png')))
            image.name=sheet
            image.pack()
            images[sheet]=image
    return images


def club(sheets):
    """El Perico. Two screen-printed elevations behind real shutters and shelves."""
    global part
    part='Club'
    dark=pigment('Cacao','352127')
    wood=pigment('Cedar','814332')
    trim=pigment('Sill','b96d3f')
    teal=pigment('Painted pine','205350')
    gold=pigment('Bronze','cb873f')
    paper=pigment('Enamel','e3c899')
    red=pigment('Radio','aa4231')
    coffee=pigment('Coffee','24151a')
    leaf=pigment('Pothos','39765c')
    light=pigment('Pilot light','ffc55d',1.8)
    # Every piece of joinery shares one four-strip atlas, including the
    # edges of the cutouts. Map in local plank coordinates before merging.
    timber=mat('Oiled pine',(.2,.1,.1),rough=.68)
    mapped(timber,sheets['Pine'])
    stains=(wood,trim,teal,dark)
    grain=Random(273)
    def plank(name,p,size,material,bevel=0):
        if material not in stains: return box(name,p,size,material,bevel)
        ob=box(name,p,size,timber,bevel)
        ob.data.update()
        uv=ob.data.uv_layers.new(name='Timber and baize')
        stripe=stains.index(material)
        # V stays within the selected strip and clear of the mipmap edges.
        offset=grain.random()
        band=.28+grain.random()*.44
        for face in ob.data.polygons:
            axes=[k for k in range(3) if k!=max(range(3),key=lambda i:abs(face.normal[i]))]
            a,b=sorted(axes,key=lambda axis:size[axis],reverse=True)
            for loop in face.loop_indices:
                pt=ob.data.vertices[ob.data.loops[loop].vertex_index].co
                u=offset+(pt[a]-p[a])*.87
                v=band+(pt[b]-p[b])*min(3,.42/size[b])
                uv.data[loop].uv=(u,1-(stripe+v)/4)
        return ob
    walls=[]
    for title in ('Perico','Cantina'):
        wall=mat(title+' wall',(1,1,1))
        mapped(wall,sheets[title])
        walls.append(wall)
    # The first object supplies the active UV layer to the joined club.
    table_uv(box('Floor',(0,0,-.03),(6.2,6.2,.05),dark))
    box('Ceiling',(0,0,3.045),(6.2,6.2,.10),dark)
    for i in range(-8,9):
        # Break the long floor runs at staggered joints.
        cut=.96*sin(i*1.57)
        for a,b in [(-3,cut),(cut,3)]:
            plank('Floorboards',(i*.355,(a+b)/2,-.012),(.35,b-a-.008,.024),wood)
        if i%2: plank('Rafter',(0,i*.355,2.93),(6,.082,.13),wood)
    for side in range(4):
        def pt(x,y,z):
            for _ in range(side): x,y=y,-x
            return (x,y,z)
        def board(x,y,z,w,d,h,m,bevel=0):
            return plank('Joinery',pt(x,y,z),(d,w,h) if side%2 else (w,d,h),m,bevel)
        def pole(x,y,z,r0,r1,h,m):
            return tube('Spindle',pt(x,y,z),pt(x,y,z+h),r0,r1,m,14)
        part='Plaster'
        # Keep the wall print registered around the open reveal.
        for x0,x1,z0,z1 in [(-3,.8,0,3),(2.26,3,0,3),(.8,2.26,0,.823),(.8,2.26,2.065,3)]:
            rect=[(x0,z0),(x1,z0),(x1,z1),(x0,z1)]
            wall=mesh('Printed wall',[pt(x,3,z) for x,z in rect],[(0,1,2,3)],walls[side%2])
            uv=wall.data.uv_layers.new(name='Wall')
            for i,(x,z) in enumerate(rect): uv.data[i].uv=((x+3)/6,z/3)
        part='Club'
        for z,w,m in [(.045,.09,dark),(.60,.055,dark),(.644,.026,trim),(2.87,.18,wood)]:
            board(0,2.956,z,6,.088,w,m)
        board(2.92,2.92,1.5,.17,.17,3,dark)
        board(2.823,2.83,1.5,.024,.021,3,trim)
        # The raised shutter blades cast separate shadows into the recesses.
        for x in (.80,2.26):
            board(x,3.101,1.44,.08,.25,1.32,wood)
            board(x,2.952,1.44,.086,.105,1.32,dark)
            board(x,2.887,1.44,.043,.036,1.32,wood)
        for z in (.823,2.065): board(1.528,2.94,z,1.68,.20,.084,dark)
        for z in (.823,2.065): board(1.528,3.11,z,1.56,.26,.074,wood)
        board(1.528,2.879,.853,1.71,.237,.043,trim)
        board(1.528,2.902,1.872,1.44,.061,.041,dark)
        board(1.514,2.902,1.364,.028,.065,.988,dark)
        for x in (.57,2.49):
            board(x,2.888,1.46,.37,.104,1.215,dark)
            for dx in (-.166,.166): board(x+dx,2.823,1.46,.036,.052,1.22,dark)
            for i in range(12):
                z=.924+.096*i
                # A sloped face and narrow lit lip above a dark recess.
                blade=board(x,2.815,z,.30,.047,.082,teal)
                for v in blade.data.vertices:
                    v.co+=Vector(pt(0,(v.co.z-z)*.55,0))
                board(x,2.796,z-.038,.30,.053,.006,wood)
            for z in (1.05,1.88):
                dx=.128 if x<1 else -.128
                board(x+dx,2.767,z,.104,.017,.038,dark)
                tube('Brass screw',pt(x+dx,2.744,z),pt(x+dx,2.767,z),.009,.011,gold,8)
        # Mismatched pots. The leaves extend in front of the casement.
        x=1.98 if side%2 else 1.08
        pole(x,2.799,.876,.066,.091,.137,wood)
        pole(x,2.799,.989,.099,.102,.043,trim)
        pole(x,2.799,1.032,.092,.092,.003,coffee)
        pole(x,2.799,.924,.076,.078,.011,trim)
        for j in range(14):
            a=j*2.4
            length=.135+.042*(j%4)
            start=Vector(pt(x,2.80,1.03))
            end=Vector(pt(x+length*cos(a),2.74+.102*sin(a),1.184+.169*sin(j*2.1)))
            across=Vector(pt(-.044*sin(a),.038*cos(a),.021*cos(a)))
            points=[]
            for k in range(6):
                t=k/5
                ridge=sin(t*pi)
                center=start.lerp(end,t)+Vector((0,0,(.101+.061*(j%3))*ridge))
                edge=across*(ridge**1.7)
                points.extend((center-edge,center+Vector(pt(0,-.009,.017))*ridge,center+edge))
            faces=[(i,i+1,i+4,i+3) for i in range(15) if i%3!=2]
            blade=mesh('Leaf',points,faces,teal)
            blade.data.materials.append(leaf)
            for face in blade.data.polygons: face.material_index=(face.index+j)%2
        # Coffee shelf with tapered brackets, cups, saucers and a receiver.
        board(-1.46,2.80,.69,1.97,.40,.062,dark,.02)
        board(-1.46,2.591,.71,1.95,.019,.035,trim)
        board(-1.46,2.591,.684,1.95,.016,.013,wood)
        for x in (-2.18,-.78):
            tube('Brace',pt(x,2.64,.667),pt(x,2.96,.376),.033,.033,wood,5)
        if not side%2:
            # Shift the radio to the end of the shelf to clear the sign.
            first=len(parts[part])
            board(-1.86,2.756,.907,.646,.259,.364,wood,.052)
            board(-1.86,2.621,.908,.596,.025,.303,paper,.008)
            board(-1.86,2.601,.915,.567,.017,.277,red)
            board(-1.977,2.59,.913,.284,.014,.222,dark)
            for j in range(12):
                board(-2.105+.023*j,2.578,.913,.010,.013,.216,trim)
            board(-1.698,2.58,.973,.188,.018,.061,dark)
            for j in range(15):
                board(-1.776+j*.011,2.568,.975,.004,.006,.035 if j%4==0 else .017,gold)
            board(-1.659,2.562,.975,.008,.009,.042,light)
            for x in (-1.752,-1.649):
                tube('Dial',pt(x,2.545,.863),pt(x,2.604,.863),.036,.046,paper,12)
                tube('Dial bezel',pt(x,2.541,.863),pt(x,2.545,.863),.028,.029,wood,14)
                board(x,2.538,.882,.006,.006,.021,paper)
            board(-1.86,2.74,1.125,.248,.027,.024,dark,.005)
            for x in (-1.975,-1.745): board(x,2.74,1.103,.018,.023,.048,gold)
            tube('Aerial',pt(-2.071,2.74,1.088),pt(-2.25,2.74,1.56),.006,.003,dark,6)
            for ob in parts[part][first:]:
                ob.location=pt(-.225,0,0)
        else:
            for j in range(4):
                board(-1.797,2.772,.755+j*.054,.45-j*.027,.286,.050,wood if j%2 else teal)
                board(-1.797,2.622,.755+j*.054,.36,.012,.032,paper)
        for x in (-1.258,-.94):
            pole(x,2.746,.722,.066,.114,.017,paper)
            pole(x,2.746,.739,.039,.039,.012,teal)
            profile=[(.038,.75),(.05,.758),(.059,.78),(.065,.814),(.066,.823),
                     (.067,.838),(.068,.842),(.068,.848),(.067,.853),(.061,.853),(.057,.829)]
            cup=soften(ringmesh('Demitasse',[[pt(x+r*cos(a),2.746+r*sin(a),z)
                for a in (i*pi/9 for i in range(18))] for r,z in profile],paper))
            for ink in (teal,gold,coffee): cup.data.materials.append(ink)
            for face in cup.data.polygons:
                level=(face.index-1)//18
                face.material_index={3:1,5:2,10:3}.get(level,0)
                if level==10: face.use_smooth=False
            direction=1 if x> -1 else -1
            ring=[pt(x+direction*(.068+.031*cos(j*pi/6)),2.746,.796+.031*sin(j*pi/6)) for j in range(12)]
            for a,b in zip(ring,ring[1:]+ring[:1]):
                soften(tube('Handle',a,b,.008,.008,paper,5))


def hillside(sheets):
    """Stagger the rooftops, cables, ridges and evening sky behind each opening."""
    global part
    part='Valley'
    # Batch by ink, so hundreds of individual lit windows need one draw each
    # for amber and cream. Points are in metres, measured from the table.
    layers=defaultdict(list)
    # A single painted sheet supplies the sky and three washes of haze.
    # Geometry sets the silhouette and parallax for each mountain range.
    horizon=mat('Evening washes',(0,0,0))
    horizon.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value=.83
    mapped(horizon,sheets['Valley'],'Emission Color')
    iron=pigment('Cable frame','102637',.64)
    scarlet=pigment('Enamel red','c43a26',.89)
    glass=pigment('Cabin light','ffc478',.91)
    for side in range(4):
        rng=Random(3551+side)
        def turn(x,y,z):
            for _ in range(side): x,y=y,-x
            return x,y,z
        def patch(color,*points):
            layers[color].append([turn(*p) for p in points])
        def panel(color,x,y,z,w,h):
            patch(color,(x,y,z),(x+w,y,z),(x+w,y,z+h),(x,y,z+h))
        def wash(label,vertices,uvs):
            quads=[(j,j+2,j+3,j+1) for j in range(0,len(vertices)-2,2)]
            ob=mesh(label,[turn(*v) for v in vertices],quads,horizon)
            uv=ob.data.uv_layers.new(name='Horizon')
            for loop in ob.data.loops: uv.data[loop.index].uv=uvs[loop.vertex_index]
        # A warm western horizon, fading to mauve above the eastern slopes.
        west=side in (0,2)
        wash('Clouds',[(x,15,z) for x in (-1,17) for z in (.6,5.72)],
             [(u,v) for u in ((0,1.12) if west else (.38,1.27)) for v in ((.51,.988) if west else (.583,.988))])
        if west:
            patch('ffdc95',*((4.62+.353*cos(a),14.7,2.89+.353*sin(a)) for a in (j*pi/16 for j in range(32))))
        for row,depth in enumerate((12.4,10.2,8.8)):
            vertices=[]; uvs=[]
            for j in range(82):
                u=j*.014-.038
                peak=.055+.039*sin(u*14+row*1.7+side)+.009*sin(69*u+row)+.005*sin(119*u+side)
                h=1.36+depth*(peak+.047-.033*row+rng.uniform(-.006,.006))
                d=depth+rng.uniform(-.072,.072)
                for z,v in ((.12,92),(h,8+min(35,max(0,2.8-h)*27))):
                    vertices.append((u*depth,d,z))
                    uvs.append((u,1-(288+row*96+v)/576))
            wash('Folded ridge',vertices,uvs)
        # Deepest blocks are small, warm and hazy. The close roofs have
        # cornices, side walls, rooftop water tanks and antenna masts.
        for row,(y,w,colors) in enumerate([(7.65,.155,('79596a','5f5873','4b5268')),
                                          (6.15,.24,('38475a','304254','734853')),
                                          (4.56,.38,('112939','183040','452733'))]):
            x=.03
            while x<y*1.04:
                width=w*rng.uniform(.64,1.45)
                d=y+rng.uniform(-.21,.22)
                h=1.43-.231*row+.147*sin(14*x/y+side+row)+rng.uniform(-.14,.21)
                paint=rng.choice(colors)
                panel(paint,x,d,-1,width,1+h)
                patch('102637',(x,d,-1),(x,d+.35,-1),(x,d+.35,h),(x,d,h))
                patch(paint,(x,d,h),(x+width,d,h),(x+width,d+.45,h),(x,d+.45,h))
                if row:
                    panel('102637',x-.01,d-.012,h-.025,width+.022,.027)
                columns=3 if width>w*1.04 else 2
                for floor in range(4-row):
                    for col in range(columns):
                        ink=rng.choice(('102637','102637','ee9448','ffda87'))
                        left=x+width*(col+.21)/columns
                        sill=h-w*(.42+floor*.49)
                        panel(ink,left,d-.004,sill,.42*width/columns,.219*w)
                        if row==2 and ink!='102637':
                            panel('102637',left+.19*width/columns,d-.007,sill,.013,.224*w)
                if rng.random()<.35:
                    panel(paint,x+.12*width,d+.033,h,.45*width,.24*w)
                if row>0 and rng.random()<.36:
                    panel('102637',x-.008,d-.026,h-w*.54,width+.017,.042*w)
                    panel('102637',x-.008,d-.026,h-w*.92,width+.017,.042*w)
                if row==2:
                    if rng.random()<.42:
                        panel('102637',x+.055,d+.05,h,.13,.15)
                        panel('102637',x+.045,d+.045,h+.149,.151,.015)
                    if rng.random()<.55:
                        panel('102637',x+.17,d+.02,h,.008,.25)
                        for j in range(2): panel('102637',x+.111,d+.02,h+.192+j*.045,.124,.008)
                x+=width+.012
        if side%2==0:
            # The cableway passes between the closest roofs and the valley.
            # Each end of the traverse is hidden by the masonry.
            def track(x): return 1.612+.133*x
            d=5.69
            patch('102637',(0,d,track(0)),(6.4,d,track(6.4)),(6.4,d,track(6.4)+.009),(0,d,track(0)+.009))
            part='Teleferico'+str(side)
            def cabin(x,y,z,w,b,h,paint):
                box('Cabin',(x if side==0 else -x,(d+y) if side==0 else -(d+y),track(0)+z),(w,b,h),paint)
            cabin(0,0,-.045,.013,.015,.093,iron)
            cabin(0,0,-.158,.186,.13,.145,iron)
            cabin(0,0,-.188,.177,.135,.068,scarlet)
            cabin(0,0,-.092,.204,.137,.016,scarlet)
            for x in (-.044,.044): cabin(x,-.068,-.125,.071,.008,.042,glass)
            part='Valley'
        # Two slack service drops just outside the shutters, in front of
        # the far hillside. Offset their anchor heights and sag.
        for j,y in enumerate([3.52,3.79]):
            def line(t): return (t*3.45,y,2.38-.31*t-.49*(4*t*(1-t))+j*(.16-.12*t))
            for k in range(24):
                a=line(k/24); b=line((k+1)/24)
                patch('102637',a,b,(*b[:2],b[2]+.009),(*a[:2],a[2]+.009))
    for color,polygons in layers.items():
        points=[]; faces=[]
        for polygon in polygons:
            start=len(points)
            points.extend(polygon)
            faces.append(tuple(range(start,len(points))))
        ink=pigment('Dusk '+color,color,1.16 if color in ('ffda87','ffdc95') else .68)
        mesh('City lights',points,faces,ink)


def room():
    global part
    reset()
    sheets=print_sheets()
    timber=pigment('Caoba','7e3728')
    ink=pigment('Lacquer edge','401930')
    felt=mat('Bottle green baize',(.028,.18,.09),rough=.98)
    rim=pigment('Marigold inlay','b98036',.08)
    dark=pigment('Cup well','251629')
    iron=mat('Gunmetal frame',(.065,.065,.055),.65,.45)
    grain_rng=Random(8719)
    def wood_field(x,y,w,h):
        u,v=x/w,y/h
        bend=.009*sin(2*pi*u)+.004*sin(6*pi*u+3.8*sin(2*pi*v))
        t=v+bend+.0028*sin(10*pi*u+v*4*pi)
        wave=sin(54*pi*t)+.48*sin(108*pi*t)+.21*sin(216*pi*t)
        pores=max(0,sin(270*pi*t+.24*sin(8*pi*u))-.77)*19
        variation=8.0*wave-pores+3.2*sin(12*pi*u+2*pi*v)+grain_rng.uniform(-1.7,1.7)
        return (100+variation,55+variation*.72,34+variation*.46)
    mapped(timber,tabletop_texture('Redwood',384,192,wood_field))
    mapped(felt,sheets['Felt'])
    room_uv(box('Felt playing surface',(0,0,.731),(1.204,1.204,.058),felt,.012),
            (1/1.204,0,0),(0,1/1.204,0),(.5,.5))
    def turn(x,y,n):
        for _ in range(n): x,y=-y,x
        return x,y
    for i in range(4):
        def section(points,z0,z1,m,name):
            return table_uv(ringmesh(name,[[(*turn(x,y,i),z) for x,y in points] for z in (z0,z1)],m),i,.14*i,1.7)
        yo,yi=-.668,-.600
        section([(-.668,yo),(.668,yo),(.60,yi),(-.60,yi)],.685,.774,timber,'Miter rail')
        section([(-.740,-.766),(.740,-.766),(.749,-.762),(.758,-.758),(.641,-.641),(-.641,-.641),(-.758,-.758),(-.749,-.762)],.666,.688,timber,'Wide lower ledge')
        for x in [-.27,.27]:
            xy=turn(x,-.686,i)
            table_uv(box('Rail cleat',(*xy,.72),((.024,.04,.066) if i%2==0 else (.04,.024,.066)),timber,.003),i,.12+i*.1,1.7)
        section([(-.27,-.735),(.27,-.735),(.27,-.70),(-.27,-.70)],.688,.70,timber,'Tile rest')
        cx,cy=turn(.697,-.697,i)
        # Revolve the holder as one shell. Its open center stays below the lip.
        count=16
        profile=[(.057,.688),(.061,.694),(.064,.747),(.063,.797),(.061,.802),(.052,.802),(.050,.795),(.049,.710)]
        rows=[[(cx+r*cos(j*2*pi/count),cy+r*sin(j*2*pi/count),z) for j in range(count)] for r,z in profile]
        faces=[]
        for row in range(len(rows)-1):
            for j in range(count):
                a=row*count+j
                b=row*count+(j+1)%count
                faces.append((a,b,b+count,a+count))
        barrel=mesh('Cup holder',sum(rows,[]),faces,timber)
        barrel.data.materials.append(rim)
        barrel.data.materials.append(dark)
        for face in barrel.data.polygons:
            level=face.index//count
            face.material_index=0 if level<3 else 1 if level<6 else 2
        table_uv(barrel,offset=.12*i,barrel=(cx,cy))
        tube('Cup bottom',(cx,cy,.706),(cx,cy,.710),.049,.049,dark,16)
        for z,r in [(.72,.0634),(.764,.0644)]:
            for j in range(count):
                aa=j*2*pi/count; ab=(j+1)*2*pi/count
                mesh('Burnished hoop',[(cx+r*cos(a),cy+r*sin(a),h) for a,h in [(aa,z),(ab,z),(ab,z+.005),(aa,z+.005)]],[(0,1,2,3)],rim)
        def inlay(coords,material,z=.7742):
            mesh('Inlaid wood',[(*turn(x,y,i),z) for x,y in coords],[tuple(range(len(coords)))],material)
        for y,w,material in [(-.667,.005,ink),(-.66,.003,rim),(-.611,.003,rim),(-.605,.004,ink)]:
            inlay([(y,y),(-y,y),(-y-w,y+w),(y+w,y+w)],material)
        for x in (-.51,0,.51):
            for width,height,m,z in [(.027,.012,ink,.7743),(.019,.008,rim,.7745)]:
                inlay([(x-width,-.634),(x,-.634-height),(x+width,-.634),(x,-.634+height)],m,z)
            for sign in (-1,1):
                px,py=turn(x+.049*sign,-.634,i)
                mesh('Brass pin',[(px+.0034*cos(a),py+.0034*sin(a),.7745)
                                  for a in (j*pi/4 for j in range(8))],[tuple(range(8))],rim)
        ax,ay=turn(0,-.633,i)
        table_uv(box('Skirt',(ax,ay,.672),((1.27,.045,.08) if i%2==0 else (.045,1.27,.08)),timber),i,.07*i,1.7)
    # Folding trestles cross below the apron.
    for x in (-.49,.49):
        for sign in (-1,1):
            a=Vector((x+sign*.019,sign*.48,.036))
            b=Vector((x+sign*.019,-sign*.48,.661))
            length=(b-a).length
            rail=box('Oak trestle',(0,0,0),(.032,.052,length),timber,.004)
            rot=(b-a).to_track_quat('Z','Y').to_matrix()
            for vertex in rail.data.vertices:
                vertex.co=rot@vertex.co+(a+b)*.5
            table_uv(rail,1,.19*sign,1.7)
            box('Foot',(a.x,a.y,.023),(.042,.062,.022),dark,.005)
            box('Hinge plate',b,(.059,.072,.038),iron,.004)
        tube('Trestle pivot',(x-.042,0,.347),(x+.042,0,.347),.014,.014,rim,12)
    for sign in (-1,1):
        table_uv(box('Stretcher',(0,sign*.31,.15),(.99,.031,.045),timber,.003),repeat=1.7)
    club(sheets)
    hillside(sheets)
    part='Pendant'
    shade=pigment('Deep green enamel','125456',.18)
    milk=mat('Opal bulb',(1,.78,.49),0,.35,2.4)
    tube('Braided cord',(0,0,2.14),(0,0,3.20),.006,.006,dark)
    tube('Brass cap',(0,0,2.10),(0,0,2.18),.035,.023,rim,20)
    for z0,z1,r0,r1 in [(1.93,1.945,.225,.225),(1.945,2.035,.225,.108),(2.035,2.105,.108,.045)]:
        tube('Spun shade',(0,0,z0),(0,0,z1),r0,r1,shade,32)
    tube('Gilt rim',(0,0,1.929),(0,0,1.939),.227,.227,rim,32)
    tube('Light diffuser',(0,0,1.927),(0,0,1.931),.216,.216,milk,32)
    for label,objects in parts.items():
        group=merge(label,objects)
        if label.startswith('Teleferico'):
            # Equally spaced samples keep the cabin at cable speed across
            # the visible span. The loop turns over well beyond the jamb.
            for i in range(9):
                group.location=((1 if label=='Teleferico0' else -1)*i*.8,0,i*.8*.133)
                group.keyframe_insert(data_path='location',frame=1+192*i)
            group.animation_data.action.name=label+'Crossing'
    bpy.context.scene.frame_end=1537
    bpy.context.scene.frame_set(441)
    sys.path.insert(0,str(SRC))
    from room_light import bake_room
    bake_room(STATIC)
    # Keep the lossless swatches packed in Blender. Opaque room textures can
    # travel as JPEGs inside the GLB without another browser request.
    save('room',export_image_format='JPEG',export_image_quality=80)



# Card-space coordinates in millimetres. Height runs up the print and depth
# points toward the seated player. Both thumb pads straddle the grip markers.
PAPER_UP=Vector((0,-sin(.40),cos(.40)))
PAPER_FRONT=Vector((0,cos(.40),sin(.40)))
PAPER_ORIGIN=Vector((0,-372,899))
FOREARM_ROLL=('Roll1','Roll2','Roll3')
# Positive-X side of the character, in metres. Tailoring and the skeleton
# share these landmarks so the cuffs stay square to the humerus.
SHOULDER=Vector((.177,-.012,1.040))
ELBOW=Vector((.220,-.047,.760))
WRIST=Vector((.121,-.274,.850))
ARM_AXIS=(ELBOW-SHOULDER).normalized()
FOREARM_AXIS=(WRIST-ELBOW).normalized()

def on_card(x,height,depth):
    return PAPER_ORIGIN+Vector((x,0,0))+PAPER_UP*height+PAPER_FRONT*depth


def model_hand(side, sign, skin, nail, add_bone):
    """Loft the forearm, metacarpals and five distinct flexed digit chains."""
    import bmesh
    from math import exp
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    global bone_for
    bone_for=None
    surfaces=[]
    centre_lines={}
    left=side=='L'

    def ease(t):
        t=max(0,min(1,t))
        return t*t*(3-2*t)

    def sweep(label, points, reference, depth_axis=False):
        # Smooth center lines with independently authored widths and depths.
        # For the digits the short oval axis tracks the normal of the paper.
        coords=[Vector(row[:3]) for row in points]
        centers=[]; radii=[]
        for j in range(len(points)-1):
            a,b,c,d=(coords[max(j-1,0)],coords[j],coords[j+1],coords[min(j+2,len(points)-1)])
            for step in range(3):
                t=step/3
                centers.append((2*b+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)*.5)
                radii.append(tuple(points[j][i]+(points[j+1][i]-points[j][i])*t for i in (3,4)))
        centers.append(coords[-1]); radii.append(points[-1][3:5])
        rings=[]
        for i,(center,(width,depth)) in enumerate(zip(centers,radii)):
            tangent=(centers[min(i+1,len(centers)-1)]-centers[max(i-1,0)]).normalized()
            ref=reference if abs(reference.dot(tangent))<.96 else Vector((1,0,0))
            projected=(ref-ref.dot(tangent)*tangent).normalized()
            across=projected.cross(tangent) if depth_axis else projected
            normal=tangent.cross(across)
            rings.append([tuple((center+across*width*cos(a*pi/8)+normal*depth*sin(a*pi/8))*.001) for a in range(16)])
        surfaces.append(ringmesh(label,rings,skin))
        centre_lines[label]=[(p*.001,max(r)*.001) for p,r in zip(centers,radii)]

    def paper_rows(rows):
        return [(*on_card(*row[:3]),*row[3:]) for row in rows]

    # Shape the palm around the lower corner in card space. Keep the shafts
    # in their own planes from the knuckle to the pad. Bending the entire
    # mesh around the paper also bends the interphalangeal joints sideways.
    if left:
        knuckles=[(111,1,-12),(99,-14,-15),(87,-28,-16),(78,-43,-14)]
        pips=[(89,24,-11.5),(72,11,-13),(59,-6,-13.5),(56,-28,-12)]
        dips=[(73.5,36,-8.6),(54,24,-8.8),(42,6.5,-8.3),(43,-17.5,-7.5)]
        tips=[(61,43,-6),(40,32,-6),(30,14,-5.9),(33,-10,-5.3)]
        heel=(110,-48,29); palm=(104,-34,2); bridge=(98,-27,-11)
        radial=(Vector((.68,0,0))+PAPER_UP*.74).normalized()
        thumb=[(115,-46,39),(104,-24,32),(86,-9,23),(70,-2,16),
               (56,3,11.5),(46,6,8.6),(39,7,7.6),(35,7,7)]
    else:
        knuckles=[(99,2,-12),(95,-17,-15),(94,-35.5,-16),(97,-54,-14)]
        pips=[(71,17,-11.7),(61,-3.5,-13.2),(60,-24,-13.4),(72,-48,-12)]
        dips=[(52,23,-8.5),(40,2,-8.8),(41,-19,-8.5),(56,-42,-7.5)]
        tips=[(38,25,-6),(26,4,-6),(28,-17,-5.9),(44,-38,-5.3)]
        heel=(112,-49,30); palm=(106,-36,2); bridge=(100,-29,-11)
        radial=(Vector((.12,0,0))+PAPER_UP*.99).normalized()
        thumb=[(110,-45,38),(99,-24,31),(83,-10,22),(67,-5,15.5),
               (54,-1,11.5),(44,2,8.6),(37,3,7.6),(33,3,7)]

    # Round the triceps around the back of the elbow. The widest part
    # of the forearm is just beyond the crook, tapering into the tendons.
    palm_rows=[
        (188,-21,968,44,43),(196,-26,921,47,45),(201,-33,875,48,45),
        (208,-35,835,44,42),(215,-36,794,37,36),
        (219,-42,773,36,35),(218,-54,762,38,36),
        (210,-75,765,42,38),(199,-103,776,43,38),
        (183,-139,793,39,34),(166,-173,810,34,28),
        (149,-210,828,28,23),(136,-239,839,24,19),
        (121,-274,850,22,16),
        (*on_card(*heel),29,17),(*on_card(*palm),34,15),
        (*on_card(*bridge),31,11),
        (*on_card(bridge[0]-5,bridge[1]+3,bridge[2]-3),23,7)]
    sweep('Palm',palm_rows,radial)
    # Fan the four metacarpals through the palm and into their own rounded
    # knuckles. The intervening valleys and tapered web spaces stay continuous.
    for i,(x,h,d) in enumerate(knuckles):
        axis=(i-1.5)
        start=(heel[0]-axis*3,heel[1]-axis*5,heel[2]+1)
        mid=(palm[0]+(x-palm[0])*.68,palm[1]+(h-palm[1])*.71,-3)
        sweep('Metacarpal '+str(i),paper_rows([
            (*start,10,9),(*mid,12.5-i*.4,10.5),(x+2,h-2,d+2,11-i*.5,10-i*.5),
            (x-4,h+2,d,8.6-i*.5,7.5-i*.4)]),radial)
        if i:
            # A shallow, curved valley between neighbouring proximal phalanges.
            root=(Vector(knuckles[i-1])+Vector(knuckles[i]))*.5
            reach=(Vector(pips[i-1])+Vector(pips[i]))*.5
            web=root.lerp(reach,.28 if i<3 else .22)
            sweep('Web '+str(i),paper_rows([
                (*root.lerp(Vector(mid),.65),9,7),(*root,10,8),
                (*web,7,5),(*web.lerp(reach,.12),4,2.2)]),PAPER_FRONT,True)

    names=('Index','Middle','Ring','Little')
    sizes=(1,1.04,.95,.79)
    digits={}
    for i,name in enumerate(names):
        mcp,pip,dip,tip=map(Vector,(knuckles[i],pips[i],dips[i],tips[i]))
        start=mcp+(mcp-pip)*.23+Vector((0,-1,3.2))
        shaft=mcp.lerp(pip,.48); shaft.z-=1.0
        second=pip.lerp(dip,.49); second.z-=.45
        pad=dip.lerp(tip,.63); pad.z=-5.75*sizes[i]-1.7
        cap=dip.lerp(tip,.85); cap.z=-4.75*sizes[i]-1.7
        profile=[(start,9.5,8),(mcp,9.8,8.8),(shaft,8.35,7.45),
                 (pip,8.55,7.65),(second,7.25,6.55),(dip,7.45,6.65),
                 (pad,7.20,5.75),(cap,5.65,4.75),(tip,1.8,1.65)]
        digits[name]=paper_rows([(*p,w*sizes[i],d*sizes[i]) for p,w,d in profile])
    digits['Thumb']=paper_rows([(*p,w,d) for p,(w,d) in zip(thumb,
        [(14,12),(16,13),(12.5,11.5),(10.3,9.4),(10.6,8.9),(10,8),(7.8,6.5),(2.5,2)])])
    for name,points in digits.items():
        sweep(name,points,PAPER_FRONT,True)
    # Carry the ball of the thumb back into the wrist. Bridge its full
    # length to the index, thinning the web as it wraps around the card.
    if left:
        sweep('Hypothenar',paper_rows([(109,-54,31,9,10),(97,-49,14,12,10),
                                     (93,-48,-1,12,9),(80,-43,-12,9,7)]),radial)
    sweep('Thenar',paper_rows([(117,-65,51,11,10),(108,-45,34,19,16),
                              (99,-29,25,20,15),(92,-16,21,15,12),
                              (*thumb[2],10,8)]),radial)
    index=Vector(knuckles[0])
    sweep('Thumb web',paper_rows([(111,-36,28,18,12),(108,-23,19,17,13),
                                  (104,-14,10,16,11),(index.x-1,-7,0,12,9),
                                  (*index,8,6)]),radial)

    hand=merge('Hand sculpture '+side,surfaces)
    for item in surfaces: parts[part].remove(item)
    hand.data.remesh_voxel_size=.0012
    bpy.ops.object.voxel_remesh()
    def apply(kind,name,**settings):
        mod=hand.modifiers.new(name,kind)
        for key,value in settings.items(): setattr(mod,key,value)
        bpy.ops.object.modifier_apply(modifier=mod.name)
    apply('SMOOTH','Blend the webbing',factor=.68,iterations=5)
    # Round the intersections on the dense mesh before reducing it. Fade
    # out along each digit so the pads keep their contact with the paper.
    blend=hand.vertex_groups.new(name='Palm blend')
    tree=KDTree(sum(len(centre_lines[n]) for n in digits))
    chain=[]
    for name in digits:
        for j,(pt,r) in enumerate(centre_lines[name]):
            tree.insert(pt,len(chain));chain.append((name,j/3,r))
    tree.balance()
    for v in hand.data.vertices:
        if v.co.y>-.28: continue
        _,idx,dist=tree.find(v.co)
        _,t,r=chain[idx]
        tip=ease(t-1.5)*ease((r+.010-dist)/.010)
        amount=(1-tip)*ease((-.28-v.co.y)/.04)
        if amount: blend.add([v.index],amount,'REPLACE')
    apply('SMOOTH','Soften the palm',factor=.75,iterations=52,vertex_group=blend.name)
    hand.data.update()
    # A dorsal knuckle has a small ridge between two short transverse skin
    # creases. Concentrate these folds on the extensor side of each PIP.
    folds=[]
    for name,points in digits.items():
        j=4 if name=='Thumb' else 3
        center=Vector(points[j][:3])*.001
        axis=(Vector(points[j+1][:3])-Vector(points[j-1][:3])).normalized()
        face=PAPER_FRONT if name=='Thumb' else -PAPER_FRONT
        dorsal=(face-axis*face.dot(axis)).normalized()
        folds.append((center,axis,dorsal,points[j][3]*.001))
    for v in hand.data.vertices:
        for center,axis,dorsal,r in folds:
            q=v.co-center
            if q.length_squared>(r+.003)**2: continue
            a=q.dot(axis)
            facing=max(0,v.normal.dot(dorsal))
            wrinkle=.00036*exp(-(a/.0016)**2)-.00057*exp(-((abs(a)-.00255)/.00115)**2)
            v.co+=v.normal*(wrinkle*facing*facing)

    triangle_budget=3900
    hand.data.calc_loop_triangles()
    apply('DECIMATE','Game surface',ratio=min(1,triangle_budget/len(hand.data.loop_triangles)))
    # Catch a pad fused across an interdigital space, a pinhole, or a loose
    # shell left by the voxel union before exporting the production mesh.
    surface=bmesh.new()
    surface.from_mesh(hand.data)
    # Reinstate short edges through the elbow bend and the forearm.
    # Each long triangle would skip a section of the progressive roll.
    for threshold in (.029,.018):
        edges=[e for e in surface.edges if e.calc_length()>threshold and
               any(v.co.y>-.31 for v in e.verts)]
        if edges:
            bmesh.ops.subdivide_edges(surface,edges=edges,cuts=1,use_grid_fill=True)
    # Long, thin triangles can turn inside out when the forearm rolls.
    # Even out the triangulation around the axis before weighting it.
    strip=[f for f in surface.faces if -.300<f.calc_center_median().y<-.038]
    bmesh.ops.triangulate(surface,faces=strip,quad_method='SHORT_EDGE')
    strip=[f for f in surface.faces if -.300<f.calc_center_median().y<-.038]
    edges=[e for e in surface.edges if all(-.300<v.co.y<-.038 for v in e.verts)]
    bmesh.ops.beautify_fill(surface,faces=strip,edges=edges,method='AREA')
    bend=[v for v in surface.verts if v.co.y>-.294]
    for _ in range(3):
        bmesh.ops.smooth_vert(surface,verts=bend,factor=.32,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    # Smooth the transition from the oval forearm to the palm. Use a
    # lighter pass around the knuckles to keep their valleys defined.
    heel=[v for v in surface.verts if -.356<v.co.y<-.240]
    for _ in range(4):
        bmesh.ops.smooth_vert(surface,verts=heel,factor=.43,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    palm=[v for v in surface.verts if v.co.y<-.31 and v.co.x>.075]
    for _ in range(3):
        bmesh.ops.smooth_vert(surface,verts=palm,factor=.34,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    surface.normal_update()
    surface.to_mesh(hand.data)
    hand.data.update()
    pending=[next(iter(surface.verts))]
    connected=set(pending)
    while pending:
        vertex=pending.pop()
        for edge in vertex.link_edges:
            neighbor=edge.other_vert(vertex)
            if neighbor not in connected:
                connected.add(neighbor);pending.append(neighbor)
    closed=(len(connected)==len(surface.verts)
            and all(edge.is_manifold for edge in surface.edges)
            and len(surface.verts)-len(surface.edges)+len(surface.faces)==2)
    surface.free()
    if not closed:
        raise ValueError(f'{side} hand has a fused finger, loose shell or opening')
    for face in hand.data.polygons: face.use_smooth=True
    for group in list(hand.vertex_groups): hand.vertex_groups.remove(group)
    roll=('Forearm',*FOREARM_ROLL)
    sections=[n+j for n in digits for j in ('Base','Curl')]
    groups={name:hand.vertex_groups.new(name=name+'.'+side)
            for name in ('Arm',*roll,'Hand','Thumb',*sections)}
    def sided(p):
        return (sign*p.x,p.y,p.z)
    joints={}
    for name,points in digits.items():
        # The thumb has an opposable metacarpal, then two phalanges.
        # Align each pivot with the same centre line that formed its skin.
        thumb=name=='Thumb'
        a,b,c,tip=(Vector(points[i][:3])*.001 for i in ((0,2,4,-1) if thumb else (1,3,5,-1)))
        add_bone(name+'Base.'+side,sided(a),sided(b),('Hand.' if thumb else 'Fingers.')+side)
        add_bone(name+'Curl.'+side,sided(b),sided(c),name+'Base.'+side)
        if thumb: add_bone('Thumb.'+side,sided(c),sided(tip),'ThumbCurl.'+side)
        joints[name]=(a,b,c,(b-a).normalized(),(c-a).normalized(),(tip-b).normalized())
    crease=(ARM_AXIS+FOREARM_AXIS).normalized()
    for v in hand.data.vertices:
        _pt,idx,dist=tree.find(v.co)
        name,_,r=chain[idx]
        # Signed distances give continuous weights across each joint, even
        # between widely spaced samples or on the inside of a curved shaft.
        a,b,c,base_axis,curl_axis,tip_axis=joints[name]
        thumb=name=='Thumb'
        reach=(v.co-a).dot(base_axis)
        distal=ease((reach+.009)/(.042 if thumb else .024))*ease((r+.015-dist)/.012)
        wrist=ease((-.248-v.co.y)/.059)
        finger=wrist*distal
        # A continuous bend across the inside crease and the point of the
        # elbow. The upper skin and the turned cuff travel on the same bone.
        upper=ease(.5-(v.co-ELBOW).dot(crease)/.098)*(1-wrist)
        groups['Arm'].add([v.index],upper,'REPLACE')
        # Let the radius turn gradually from the elbow to the wrist.
        # Keep the watch and all the skin beneath its strap on one section.
        along=min(len(FOREARM_ROLL),max(0,((v.co-ELBOW).dot(FOREARM_AXIS)-.03)/.05))
        section=int(along)
        weight=max(0,1-wrist-upper)
        if weight:
            groups[roll[section]].add([v.index],weight*(1-(along-section)),'REPLACE')
            if along>section:
                groups[roll[section+1]].add([v.index],weight*(along-section),'REPLACE')
        groups['Hand'].add([v.index],wrist-finger,'REPLACE')
        if finger:
            curl=ease(.5+(v.co-b).dot(curl_axis)/(.031 if thumb else .022))
            end=ease(.5+(v.co-c).dot(tip_axis)/.014) if thumb else 0
            groups[name+'Base'].add([v.index],finger*(1-curl),'REPLACE')
            groups[name+'Curl'].add([v.index],finger*curl*(1-end),'REPLACE')
            if end: groups['Thumb'].add([v.index],finger*curl*end,'REPLACE')
    # Diffuse the weights along the surface of the web. Short edges need
    # closer weights than long ones or they stretch into spikes at rest.
    # Keep the pads and nails rigid, even where two tips nearly touch.
    neighbours=defaultdict(list)
    for edge in hand.data.edges:
        i,j=edge.vertices
        w=1/max((hand.data.vertices[i].co-hand.data.vertices[j].co).length_squared,1e-6)
        neighbours[i].append((j,w)); neighbours[j].append((i,w))
    weights=[{g.group:g.weight for g in v.groups if g.weight>0} for v in hand.data.vertices]
    roots=[]
    for v in hand.data.vertices:
        if v.co.y>-.302: continue
        _,idx,_=tree.find(v.co)
        name,t,_=chain[idx]
        if t>(3 if name=='Thumb' else 4): continue
        local=neighbours[v.index]
        total=sum(w for _,w in local)
        roots.append(v.index)
        neighbours[v.index]=[(j,.7*w/total) for j,w in local]
    for _ in range(16):
        softened={}
        for i in roots:
            w=defaultdict(float)
            for j,amount in neighbours[i]:
                for k,value in weights[j].items():
                    w[k]+=value*amount
            for k,value in weights[i].items(): w[k]+=value*.3
            softened[i]=w
        for i,w in softened.items(): weights[i]=w
    # The web follows the metacarpal. Fade out the thumb's phalanges
    # towards the palm before keeping the four strongest skin weights.
    thumb_base=groups['ThumbBase'].index
    thumb_curl=groups['ThumbCurl'].index
    _,mcp,_,_,axis,_=joints['Thumb']
    for i in roots:
        w=weights[i]
        if thumb_curl in w:
            shaft=ease(.5+(hand.data.vertices[i].co-mcp).dot(axis)/.034)
            w[thumb_base]+=w[thumb_curl]*(1-shaft)
            w[thumb_curl]*=shaft
        keep=sorted(w.items(),key=lambda item:-item[1])[:4]
        total=sum(weight for _,weight in keep)
        for g in list(hand.data.vertices[i].groups):
            hand.vertex_groups[g.group].add([i],0,'REPLACE')
        for group,weight in keep: hand.vertex_groups[group].add([i],weight/total,'REPLACE')
    # The dorsal knuckles are warmer than the palm. Carry the cuff shadow
    # onto the upper arm and soften the half-tone between neighbouring digits.
    tone=hand.data.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
    for v in hand.data.vertices:
        x,y,z=v.co
        cuff=ease((z-.840)/.044)*ease((y+.144)/.055)
        bend=exp(-((z-.764)/.041)**2-((y+.035)/.031)**2)
        _pt,idx,dist=tree.find(v.co)
        name,t,r=chain[idx]
        digit=ease((-y-.295)/.049)*ease((r+.008-dist)/.011)
        joint=exp(-((t-3)/1.05)**2)+.46*exp(-((t-5)/.64)**2)
        warm=.16*bend+digit*(.12+.19*joint)
        shade=(1-.59*cuff)*(1-.11*bend)*(1-.18*digit*(1-abs(v.normal.dot(PAPER_FRONT))))
        tone.data[v.index].color=(shade,shade*(1-warm),shade*(1-.78*warm),1)
    parts[part].append(hand)

    def mirror(obj):
        if sign<0:
            obj.data.transform(Matrix.Diagonal(Vector((-1,1,1,1))))
            obj.data.flip_normals()
    skin_surface=BVHTree.FromPolygons([v.co for v in hand.data.vertices],
                                      [tuple(poly.vertices) for poly in hand.data.polygons])
    mirror(hand)
    # Wide cuticles and a rounded free edge. Project each nail over the actual
    # distal pad so grazing angles see a shallow keratin plate on the skin.
    for name,points in digits.items():
        thumb=name=='Thumb'
        start=Vector(points[-4][:3]); end=Vector(points[-1][:3])
        direction=(end-start).normalized()
        face=PAPER_FRONT if thumb else -PAPER_FRONT
        normal=(face-direction*face.dot(direction)).normalized()
        across=direction.cross(normal).normalized()
        half_width={'Thumb':6.4,'Index':5.3,'Middle':5.55,'Ring':5.0,'Little':4.05}[name]
        length={'Thumb':13.0,'Index':10.6,'Middle':11.4,'Ring':10.5,'Little':8.2}[name]
        center=end-direction*(length*.59+1.7)
        outline=[(-.50,.49),(-.43,.76),(-.31,.93),(-.15,.99),(0,1),(.17,.99),(.32,.94),(.43,.76),(.50,.46)]
        columns=7
        verts=[]
        for u,w in outline:
            for col in range(columns):
                f=2*col/(columns-1)-1
                point=(center+direction*(u*length)+across*(f*w*half_width))*.001
                hit,_,_,_=skin_surface.ray_cast(point+normal*.014,-normal,.024)
                if hit is None: hit,_,_,_=skin_surface.find_nearest(point+normal*.005)
                # Use one lift direction across the nail bed. Facet normals
                # can fold the rim back across the cuticle.
                lift=.00061+.00025*(1-f*f)*(1-3.1*u*u)
                verts.append(tuple(hit+normal*lift))
        quads=[]
        for row in range(len(outline)-1):
            for col in range(columns-1):
                ix=row*columns+col
                quads.append((ix,ix+1,ix+columns+1,ix+columns))
        bone_for=('Thumb' if thumb else name+'Curl')+'.'+side
        plate=mesh(name+' nail '+side,verts,quads,nail)
        for face in plate.data.polygons: face.use_smooth=True
        mirror(plate)
    bone_for=None


def soften(ob):
    for poly in ob.data.polygons:
        poly.use_smooth=True
    return ob


def rounded(label,center,size,m,n=12):
    return soften(oval(label,center,size,m,n))


def power(v,exponent):
    return (1 if v>=0 else -1)*abs(v)**exponent


def contour(width,depth,z,offset=0,exponent=.8,n=24):
    # A softened rectangle gives the cheeks and shoulders a broad front plane.
    return [(width*power(sin(a),exponent),offset-depth*power(cos(a),exponent),z)
            for a in (j*2*pi/n for j in range(n))]


def stroke(label,points,m):
    """Taper a brush stroke over a curved surface in the portrait plane."""
    verts=[]; faces=[]
    for i,(x,y,z,w) in enumerate(points):
        x0,_,z0,_=points[max(0,i-1)]
        x1,_,z1,_=points[min(i+1,len(points)-1)]
        up=Vector((z0-z1,0,x1-x0)).normalized()*w
        p=Vector((x,y,z))
        verts.extend([tuple(p-up),tuple(p+up)])
        if i:
            k=i*2
            faces.append((k-2,k,k+1,k-1))
    return mesh(label,verts,faces,m)


def shirt_front_waves(x,z,base):
    """Pull lines from the armhole and compression folds above a seated waist."""
    side=1 if x>0 else -1
    u=abs(x)
    side_weight=min(1,(u/.091)**2)
    shoulder=z-.925-(u-.118)*.62
    waist=z-.755-.024*sin(14*x+base*1.3)-side*.051*u
    folds=.0053*exp(-(waist/.014)**2)-.0033*exp(-((waist-.024)/.019)**2)
    folds+=.0039*exp(-((waist-.052)/.014)**2)-.0023*exp(-((waist-.066)/.014)**2)
    folds+=side_weight*(.0037*exp(-(shoulder/.019)**2)-.003*exp(-((shoulder-.023)/.014)**2))
    folds+=side_weight*.0017*sin(u*161+z*9+base)*exp(-((z-.93)/.135)**2)
    return folds


def seated_trousers(cloth,leather,rubber):
    """Shape the lap against the seat and plant one foot behind the other."""
    soften(ringmesh('Trouser seat',[contour(w,d,h,.012,exponent=.78,n=20) for h,w,d in
        [(.461,.131,.095),(.476,.163,.120),(.521,.175,.134),
         (.561,.167,.125),(.595,.146,.100),(.618,.124,.083)]],cloth))
    for side in (-1,1):
        knee=.354+.012*side
        ankle=.342+.056*side
        stance=.138+.012*side
        foot=stance+.014*side
        # One continuous leg. The long section of the oval turns from
        # vertical over the thigh to fore-and-aft below the kneecap.
        rings=[]
        def section(x,y,z,width,depth,tilt=0,fold=0):
            ring=[]
            for j in range(16):
                a=j*pi/8
                u=power(cos(a),.88)
                v=power(sin(a),.88)
                tuck=fold*(.55+.45*sin(3*a+side))
                r=v*(depth+tuck)
                ring.append((side*x+u*(width+tuck),-y-r*sin(tilt),z+r*cos(tilt)))
            rings.append(ring)
        # The weight-bearing surface stays flat to the front of the chair.
        for y,z,w,d,fold in [
                (-.092,.525,.056,.040,0),(-.014,.541,.084,.079,0),
                (.093,.539,.084,.077,0),(.125,.536,.082,.074,.004),
                (.150,.535,.079,.073,-.003),(.168,.534,.078,.072,.003),
                (.199,.532,.076,.070,0),(.243,.520,.073,.069,0),
                (knee-.079,.509,.068,.064,0)]:
            x=.081+(stance-.081)*max(0,(y+.014)/(knee-.065))
            section(x,y,z,w,d,fold=fold)
        for j in range(1,6):
            a=j*pi/10
            section(stance,knee-.079+.079*sin(a),.430+.079*cos(a),.068-.001*j,.064-.001*j,a)
        for z,w,d,fold in [
                (.411,.059,.054,-.004),(.396,.058,.056,.003),(.378,.057,.054,-.002),
                (.329,.059,.062,0),(.283,.057,.057,0),(.213,.050,.049,0),
                (.151,.046,.045,0),(.123,.047,.047,.004),(.111,.046,.046,-.002),
                (.096,.049,.050,.002),(.089,.049,.050,0),(.089,.043,.044,0)]:
            t=min(1,(.430-z)/.33)
            section(stance+(foot-stance)*t,knee+(ankle-knee)*t-.012*sin(pi*t),z,w,d,pi/2,fold)
        soften(ringmesh('Pressed trousers',rings,cloth))

        # Roll the toes out slightly. The welt follows the rounded toe and
        # narrower heel, while the upper sweeps back over the instep.
        turn=.17*side+.04
        def shoe(z,toe,heel,width):
            ring=[]
            for j in range(16):
                a=j*pi/8
                forward=power(cos(a),.76)
                x=width*power(sin(a),.8)*(.91+.09*forward)
                y=(heel-toe-forward*(heel+toe))*.5
                ring.append((side*foot+x*cos(turn)-y*sin(turn),
                             -ankle+x*sin(turn)+y*cos(turn),z))
            return ring
        sole=soften(ringmesh('Welt',[shoe(0,.186,.057,.055),shoe(.006,.192,.061,.059),
                                      shoe(.021,.193,.061,.059),shoe(.025,.19,.059,.057)],rubber))
        sole.data.polygons[0].use_smooth=False
        soften(ringmesh('Leather upper',[shoe(.021,.187,.057,.056),shoe(.048,.186,.056,.056),
                                         shoe(.062,.167,.054,.054),shoe(.072,.119,.052,.051),
                                         shoe(.095,.076,.049,.047),shoe(.118,.040,.040,.04)],leather))


def wristwear(base,brass,ink,cream):
    """Fit a watch, bangles or woven cord to the forearm, clear of wrist flexion."""
    global bone_for
    k=1 if base in (0,1) else -1
    bone_for=FOREARM_ROLL[-1]+'.'+('L' if k==1 else 'R')
    center=Vector((k*.144,-.222,.832))
    axis=Vector((k*FOREARM_AXIS.x,FOREARM_AXIS.y,FOREARM_AXIS.z))
    # Work in the same section plane as the tapered forearm.
    ref=(Vector((k*.68,0,0))+PAPER_UP*.74 if k==1 else Vector((k*.12,0,0))+PAPER_UP*.99)
    u=(ref-axis*ref.dot(axis)).normalized()
    v=axis.cross(u)
    def band(name,rows,mat):
        rings=[]
        for along,thick in rows:
            p=center+axis*along
            rings.append([tuple(p+u*(.027-along*.12+thick)*cos(a)+v*(.022-along*.103+thick)*sin(a))
                          for a in (j*pi/12 for j in range(24))])
        item=soften(ringmesh(name,rings,mat))
        item.data.polygons[0].use_smooth=item.data.polygons[-1].use_smooth=False
    if base==1:
        band('Bridle strap',[(-.011,0),(-.0095,.0025),(.0095,.0025),(.011,0)],ink)
        normal=(u*.67-v*.74).normalized()
        across=axis.cross(normal)
        face=center+normal*.030
        soften(tube('Watch bezel',face-normal*.009,face,.021,.020,brass,24))
        tube('Porcelain dial',face,face+normal*.0008,.0168,.0168,cream,24)
        for j in range(4):
            a=j*pi/2
            ray=cos(a)*axis+sin(a)*across
            tip=face+ray*.015+normal*.001
            tube('Hour index',tip,tip-ray*.003,.0009,.0009,ink,5)
        for hand in (.009*axis+.006*across,-.006*axis+.012*across):
            tube('Watch hand',face+normal*.0013,face+normal*.0013+hand,.0012,.0005,ink,6)
        tube('Winder',face-normal*.002+axis*.019,face-normal*.002+axis*.022,.002,.002,brass,8)
    elif base==2:
        for mid,r in [(-.007,.0026),(.001,.0016),(.006,.0018)]:
            band('Gold bangle',[(mid-r,0),(mid-r*.7,.002),(mid,.0028),(mid+r*.7,.002),(mid+r,0)],brass)
    elif base==3:
        band('Braided cord',[(-.006,.0002),(-.005,.002),(.005,.002),(.006,.0002)],ink)
        for mid,mat in [(-.003,brass),(0,cream),(.003,brass)]:
            band('Inlaid thread',[(mid-.0009,.0022),(mid,.0027),(mid+.0009,.0022)],mat)


def ease_between(x,a,b):
    t=min(1,max(0,(x-a)/(b-a)))
    return t*t*(3-2*t)


def fit_shirt(body,base):
    """Fit the assembled garment so pleats, pocket and collar move with the cloth."""
    chest=body.vertex_groups['Chest']
    waist=body.vertex_groups.new(name='Spine')
    hips=body.vertex_groups.new(name='Pelvis')
    shoulders=[body.vertex_groups.new(name='Clavicle.'+s) for s in ('L','R')]
    breadth=[.152,.093,.118,.147][base]
    taper=[.014,-.039,.06,.025][base]
    for v in body.data.vertices:
        # Wrist accessories share the character variant but follow the radius.
        if v.groups[0].group!=chest.index: continue
        x,y,z=v.co
        # Rib cage, lumbar curve and a little fullness above a seated waist.
        ribs=exp(-((z-.955)/.118)**2)
        lap=exp(-((z-.644)/.078)**2)
        waistline=exp(-((z-.794)/.084)**2)
        armhole=ease_between(z,.9,1.024)*ease_between(abs(x),.10,.178)
        v.co.x*=1+breadth*ribs+.076*lap-taper*waistline-.075*armhole
        v.co.y*=1+.16*ribs+.18*lap+.05*waistline
        v.co.y+=.006*ribs-.009*lap-.011*exp(-((z-.765)/.12)**2)
        # Gather the shirt over the lap and pull the upper corners gently
        # towards the shoulder seams. A short, soft hem stays at the hips.
        v.co.z+=(.057+.008*sin(18*x+base)*sin(24*y))*(1-ease_between(z,.53,.72))
        v.co.z-=.009*ease_between(abs(x),.087,.18)*ease_between(z,.935,1.05)
        hip=1-ease_between(z,.575,.745)
        upper=ease_between(z,.755,.946)
        cap=upper*ease_between(abs(x),.075,.18)*ease_between(z,.883,1.034)*.83
        for group,w in [(hips,hip),(waist,1-hip-upper),(chest,upper-cap),
                        (shoulders[int(x<0)],cap)]:
            if w or group==chest: group.add([v.index],w,'REPLACE')
    body.data.update()


def tailoring(shirt,contrast,ivory,gold,skin,nail,add):
    global part,bone_for
    thread=pigment('Topstitch','edc689')
    leather=pigment('Café leather','422731')
    # The neckline and pockets follow the cloth, including its folds.
    for base,(w,d) in enumerate([(.152,.099),(.170,.113),(.144,.097),(.161,.106)]):
        part='Body'+str(base); bone_for='Chest'
        rings=[(.53,.96,.98),(.545,.99,.99),(.57,1.012,1),(.61,1.023,1.025),
               (.642,1.019,1.017),(.67,1,1),(.716,1.01,1.017),
               (.758,.971,.98),(.826,.931,.97),(.88,.974,1.01),
               (.934,1.041,1.044 if base==2 else 1.01),(.986,1.071,1),
               (1.026,1.083,.947),(1.054,1.048,.84),(1.077,.88,.68),
               (1.09,.63,.555),(1.102,.35,.43)]
        def dimensions(z):
            for (a,aw,ad),(b,bw,bd) in zip(rings,rings[1:]):
                if z<=b:
                    t=(z-a)/(b-a)
                    return w*(aw+(bw-aw)*t),d*(ad+(bd-ad)*t)
            return .35*w,.43*d
        heights=sorted({z for z,_,_ in rings}|{.697+.012*i for i in range(24)})
        def shape(z):
            rx,ry=dimensions(z)
            ring=[]
            for x,y,_ in contour(rx,ry,z,exponent=.83,n=32):
                wave=shirt_front_waves(x,z,base)
                ring.append((x*(1+wave*.9),y+wave*(y/ry),z))
            return ring
        soften(ringmesh('Guayabera',[shape(z) for z in heights],shirt))
        def front(x,z,offset=.003):
            w0,d0=dimensions(z)
            wave=shirt_front_waves(x,z,base)
            return -(d0+wave)*max(0,1-(abs(x)/(w0*(1+wave*.9)))**2.41)**(1/2.41)-offset
        def braid(name,x1,x2,lower,top,m,lift=.0027):
            levels=[lower]+[z for z in heights if lower<z<top]+[top]
            vertices=[(x,front(x,z,lift),z) for z in levels for x in (x1,x2)]
            ob=soften(mesh(name,vertices,[(j,j+1,j+3,j+2) for j in range(0,len(vertices)-2,2)],m))
            if x2<x1: ob.data.flip_normals()
            return ob
        braid('Placket',-.012,.012,.56,.991,contrast)
        braid('Folded front',-.009,.008,.56,.99,shirt,.0037)
        neckline=[(1.108,.044,.51),(1.094,.046,.71),(1.069,.038,.862),
                  (1.045,.029,.966),(1.019,.016,1.012),(.986,.0006,1.045)]
        strips=[(j,j+2,j+3,j+1) for j in range(0,10,2)]
        # Turn the exposed chest inward to the base of the neck. Close the
        # gap above the V that is visible when the player leans forward.
        chest=[]
        for z,w0,r in [(1.118,.042,.062),(1.113,.047,.285),*neckline]:
            for i in range(-4,5):
                t=i/4
                hollow=.003*exp(-(t/.36)**2)*exp(-((z-1.09)/.027)**2)
                chest.append((t*w0,-d*r-.004*(1-t*t)+hollow,z))
        quads=[(i,i+9,i+10,i+1) for i in range(len(chest)-9) if i%9!=8]
        soften(mesh('Open collar',chest,quads,skin))
        for k in (-1,1):
            outside=[(1.11,.059,.437),(1.09,.072,.665),(1.064,.087,.90),
                     (1.033,.092,.99),(1.005,.081,1.026),(.966,.065,1.052)]
            collar=[]; seam=[]; underside=[]
            for (z,x,depth),(v,u,r) in zip(neckline,outside):
                edge=Vector((k*(x-.001),-d*depth-.002,z))
                tip=Vector((k*u,-d*r-.003,v))
                mid=edge.lerp(tip,.42)-Vector((0,.008,0))
                collar.extend([edge,mid,tip])
                seam.extend([tip.lerp(mid,.111)-Vector((0,.0012,0)),tip.lerp(mid,.147)-Vector((0,.0012,0))])
                underside.extend([tip,tip+Vector((0,.003,-.0025))])
            shell=ivory if base in (0,3) else contrast
            lapel=soften(mesh('Turned collar',collar,[(j,j+3,j+4,j+1) for j in range(15) if j%3!=2],shell))
            rim=soften(mesh('Collar edge',underside,strips,contrast))
            stitch=soften(mesh('Collar seam',seam,strips,shirt if base in (0,3) else thread))
            if k<0:
                for ob in (lapel,rim,stitch): ob.data.flip_normals()
            seam=[(k*x,y,z) for x,y,z in [(.044,-d*.51,1.108),(.054,-.027,1.114),
                  (.060,.006,1.116),(.054,.041,1.114),(.035,.064,1.113),(0,.07,1.112)]]
            edge=[point for x,y,z in seam for point in [(x,y,z),(x*1.28,y*1.18,z-.036)]]
            stand=soften(mesh('Collar stand',edge,[(j,j+1,j+3,j+2) for j in range(0,10,2)],shell))
            if k<0: stand.data.flip_normals()
            for i in range([2,0,3,1][base]):
                x=k*(.044+i*.009)
                braid('Pintuck',x,x+k*.0022,.585,.975,contrast)
                braid('Pintuck ridge',x+k*.0022,x+k*.0043,.585,.975,shirt,.0043)
        for h in (.608,.693,.778,.863,.946):
            y=front(0,h,.006)
            rounded('Snap',(0,y,h),(.006,.003,.006),gold,8)
            for k in (-1,1):
                rounded('Buttonhole',(.00175*k,y-.0029,h),(.00085,.00055,.0014),contrast,5)
        if base in (0,1,3):
            # Give the patch pocket a rolled welt and a folded, stitched edge.
            x=.096
            for label,low,high,m,lift in [
                    ('Pocket shadow',.828,.912,contrast,.003),('Patch pocket',.831,.908,shirt,.005),
                    ('Welt',.903,.914,contrast,.006),('Welt seam',.910,.912,ivory,.007)]:
                rows=[]
                for j in range(11):
                    u=j/5-1; a=x+u*(.037 if label=='Patch pocket' else .039)
                    for b in (low,high):
                        z=b+(.016*abs(u) if b<.85 else 0)
                        rows.append((a,front(a,z,lift+.003*(1-u*u)),z))
                soften(mesh(label,rows,[(j,j+2,j+3,j+1) for j in range(0,20,2)],m))
            if base==1:
                a=Vector((.078,front(.078,.908,.008),.908))
                b=Vector((.072,front(.072,.959,.009),.959))
                tube('Pencil',a,b,.0045,.0045,gold,7)
                tube('Ferrule',b,b+Vector((0,0,.006)),.0047,.0047,leather,7)
                tube('Eraser',b+Vector((0,0,.006)),b+Vector((0,0,.011)),.004,.004,thread,7)
        if base==2:
            for k in (-1,1):
                pts=[(k*.048,-d*.92,1.071),(k*.039,-d*1.062,1.037),(k*.022,-d*1.098,1.01),(0,-d*1.15,.995)]
                for a,b in zip(pts,pts[1:]): tube('Chain',a,b,.0017,.0017,gold,5)
            rounded('Medal',(0,-d*1.15,.985),(.011,.004,.014),gold,10)
            rounded('Enamel',(0,-d*1.15-.003,.985),(.007,.002,.009),contrast,9)
        wristwear(base,gold,leather,thread)
    part='Arms'
    for side,k in [('L',1),('R',-1)]:
        bone_for='Arm.'+side
        # Cut a single sleeve around the actual upper-arm axis, with an
        # inset hem and piping stitched into the same rings. Leave enough
        # bare upper arm for a bent forearm to clear the hem.
        profile=[(.881,.044),(.877,.054),(.881,.059),(.889,.060),(.894,.061),
                 (.905,.061),(.908,.061),(.914,.061),(.917,.057),(.929,.062),(.941,.061),
                 (.97,.064),(.992,.067),(1.01,.068),(1.025,.067),
                 (1.041,.063),(1.055,.055),(1.066,.044),(1.074,.029),(1.078,.011)]
        rings=[]
        for z,r in profile:
            center=SHOULDER+ARM_AXIS*((z-SHOULDER.z)/ARM_AXIS.z)
            cap=ease_between(z,.993,1.078)
            ring=[]
            for j in range(20):
                a=j*pi/10
                # Taper into the seam of the shirt, with shallow folds
                # running down to the top stitching on the turned hem.
                crease=ease_between(z,.910,.945)*(1-cap)
                radius=r+crease*(.0026*cos(5*a+z*19)+.0018*sin(8*a-z*28))
                x=k*(center.x-.017*cap)+radius*cos(a)
                y=center.y+radius*(1.03+.14*ease_between(z,.921,1.017))*sin(a)
                h=z+radius*((.154-.28*cap)*k*cos(a)-.125*(1-cap)*sin(a))
                ring.append((x,y,h))
            rings.append(ring)
        sleeve=soften(ringmesh('Rolled sleeve',rings,shirt))
        # The cloth rolls over the moving shoulder while its top seam is
        # sewn to the yoke. The lower sleeve still follows the arm rigidly.
        yoke=sleeve.vertex_groups.new(name='Clavicle.'+side)
        for v in sleeve.data.vertices:
            w=ease_between(v.co.z,.944,1.079)*(1-.52*ease_between(k*v.co.x,.164,.247))
            if w:
                yoke.add([v.index],w,'REPLACE')
                sleeve.vertex_groups[bone_for].add([v.index],1-w,'REPLACE')
        for cloth in (contrast,ivory,gold): sleeve.data.materials.append(cloth)
        for face in sleeve.data.polygons:
            band=(face.index-1)//20
            face.material_index=2 if band==3 else 3 if band==5 else 1 if band<8 else 0
            face.use_smooth=band>1
        model_hand(side,k,skin,nail,add)


def sweep_detail(name,points,material,depth=.7,sides=8):
    """Oval sections along a tapered ridge, in portrait space (millimetres)."""
    path=[Vector(row[:3]) for row in points]
    rings=[]
    for i,center in enumerate(path):
        tangent=(path[min(len(path)-1,i+1)]-path[max(0,i-1)]).normalized()
        across=tangent.cross(Vector((0,-1,0))).normalized()
        normal=tangent.cross(across)
        r=points[i][3]
        rings.append([tuple((center+r*(cos(a)*across+depth*sin(a)*normal))*.001)
                      for a in (j*2*pi/sides for j in range(sides))])
    return soften(ringmesh(name,rings,material))


def tint_face(ob,idx):
    """Bake soft folds, warm highlights and beard roots into wardrobe tints."""
    attr=ob.data.color_attributes.new(name='Complexion',type='BYTE_COLOR',domain='POINT')
    for v in attr.data: v.color=(1,1,1,1)
    seen=set()
    for poly in ob.data.polygons:
        material=ob.data.materials[poly.material_index].name
        if material not in ('Skin','Lip','Ivory','Hazel'): continue
        for i in poly.vertices:
            if i in seen: continue
            seen.add(i)
            x,y,z=ob.data.vertices[i].co*1000
            x=abs(x)
            if y>0: continue
            def patch(cx,cz,rx,rz): return exp(-((x-cx)/rx)**2-((z-cz)/rz)**2)
            if material in ('Ivory','Hazel'):
                # Reflected light in the lower iris and a shadow from the upper lid.
                light=.97-.46*max(0,min(1,(z-1290)/7))
                if material=='Ivory': light-=.26*min(1,abs(x-46)/24)**2
                attr.data[i].color=(light,light,.96*light,1)
                continue
            if material=='Lip':
                value=.57+.41*patch(4,1206,28,5)
                attr.data[i].color=(value,.88*value,.92*value,1)
                continue
            cheek=patch(58,1256,37,20)
            socket=patch(46,1300,34,15)
            tip=patch(0,1248,24,13)
            fold=patch(33-.48*(z-1222),1223,6,19)
            shade=(1-.39*socket-.077*cheek-.12*patch(58,1276,24,6)
                   -.26*patch(0,1237,21,6)-.22*patch(0,1199,24,5)
                   -.18*patch(36,1215,7,6)-.14*patch(88,1234,19,19)
                   -[.06,.20,.08,.08][idx]*fold-.13*patch(99,1300,18,24))
            chin=1192+max(0,x-30)*.86+4*sin(x*.092)
            stubble=max(0,min(1,(chin+8-z)/16))*max(0,min(1,-y/38))
            shadow=stubble*[.17,.25,0,.91][idx]
            depth=shade*(1-shadow)
            attr.data[i].color=(depth,depth*(1-.29*cheek-.15*tip-.08*socket)+.015*shadow,
                                depth*(1-.16*cheek-.09*tip)+.039*shadow,1)


def portraits(skin,hair,ivory,ink,rose,gold):
    global part,bone_for
    warm=pigment('Cheek','ad5a40')
    lip=pigment('Lip','a45343')
    shade=pigment('Crease','552826')
    glint=pigment('Reflection','fffbea',.68)
    iris=pigment('Hazel','814625')
    grey=pigment('Silver hair','71645d')
    part='Features'; bone_for='Chest'
    soften(ringmesh('Neck',[contour(w,w*.93,z,.011,exponent=.96,n=20) for z,w in
                              [(1.01,.066),(1.072,.06),(1.118,.046),(1.157,.046),(1.201,.059)]],skin))
    # Width, jaw, chin, eyes, nose and smile vary independently. Keep the
    # orbital sockets on the same plane so each accessory fits all four heads.
    types=[(110,.72,1148,44,31,5),(117,.81,1146,46,36,-1),
           (106,.69,1156,43,26,8),(112,.78,1142,45,34,4)]
    for idx,(width,jaw,chin,spacing,bridge,smile) in enumerate(types):
        part='Head'+str(idx); bone_for='Head'
        # z, width, front and back extents, nose projection and half-width.
        # Extra sections around the nostrils and lips let the bridge, tip,
        # alae, philtrum and chin flow into one continuous skin surface.
        profile=[
            (chin,.14,80,-49,0,10),(chin+4,.29,100,-28,0,10),
            (chin+11,.47,110,1,0,10),(chin+23,jaw*.85,114,44,0,10),
            (1190,jaw,112,72,0,10),(1200,jaw+.03,114,84,0,10),
            (1210,jaw+.06,116,95,0,10),(1221,.93,117,103,0,10),
            (1230,.96,117,111,1,9),(1236,.97,116,116,6,8),
            (1240,.98,115,118,17,10),(1244,.99,115,120,bridge*.86,13),
            (1250,1,115,122,bridge,15),(1256,1,115,123,bridge*.87,15),
            (1264,1,115,125,bridge*.63,14),(1276,1,115,126,bridge*.47,14),
            (1291,.985,114,128,bridge*.34,15),(1302,.976,114,128,bridge*.24,15),
            (1313,.97,116,129,bridge*.10,15),(1323,.969,117,129,0,15),
            (1334,.973,118,128,0,15),(1355,.971,117,126,0,15),
            (1378,.94,111,121,0,15),(1399,.86,100,113,0,15),
            (1418,.74,82,96,0,15),(1433,.54,56,75,0,15),
            (1443,.33,30,51,0,15),(1447,.11,2,24,0,15)]
        # Keep cheek and jaw curvature independent of the closely spaced
        # sections needed to describe the underside of the nose.
        for i,(z,w,f,b,projection,r) in enumerate(profile):
            if 1190<=z<=1256:
                t=(1256-z)/66
                w=1-(1-jaw)*t**1.7
                f=115+2*sin(pi*t)-3*t*t
                profile[i]=(z,w,f,b,projection,r)
        def surface(x,row):
            z,w,f,b,lift,r=row
            ax=abs(x)
            side=min(1,ax/(w*width))
            taper=(1-side**2.35)**.5
            y=(b-f)*.5-(b+f)*.5*taper
            def bell(cx,cz,rx,rz):
                return exp(-((ax-cx)/rx)**2-((z-cz)/rz)**2)
            y+=taper*(9*bell(spacing,1291,29,16)-8*bell(spacing+11,1263,29,22)
                     -[5,7,4,6][idx]*bell(spacing,1317,30,14)-6*bell(0,1176,28,13)
                     -5*bell(0,1211,43,17)+3*bell(36,1213,8,7)
                     +4*bell(44-.5*(z-1211),1225,11,21)+5*bell(78,1225,24,24)
                     +3*bell(0,1197,25,6)-[11,13,10,15][idx]*bell(16,1246,8,7)
                     -2.3*bell(6,1228,4,9)
                     -lift*exp(-(x/r)**2))
            return y
        def front(x,z):
            for low,high in zip(profile,profile[1:]):
                if high[0]>=z:
                    t=(z-low[0])/(high[0]-low[0])
                    return surface(x,low)*(1-t)+surface(x,high)*t
            return surface(x,profile[-1])
        rings=[]
        steps=[.04,.08,.12,.155,.19,.23,.28,.34,.41,.48,.56,.64,.72,.8,.87,.93,.97,.992,1]
        for row in profile:
            z,w,f,b,_,_=row
            xs=[u*w*width for u in [-v for v in reversed(steps)]+[0]+steps]
            ring=[(x,surface(x,row),z) for x in xs]
            for j in range(1,16):
                a=j*pi/16
                ring.append((w*width*cos(a),(b-f)*.5+(b+f)*.5*sin(a),z))
            rings.append([tuple(v*.001 for v in item) for item in ring])
        for _ in range(3):
            # Smooth across rings away from the eyes and nostrils.
            old=[list(ring) for ring in rings]
            for j in range(1,len(old)-1):
                z0,z,z1=(old[h][0][2] for h in (j-1,j,j+1))
                for i,v in enumerate(old[j]):
                    if abs(v[0])<.03 and v[1]<0: continue
                    mix=.63 if z<1.25 else .28
                    middle=Vector(old[j-1][i]).lerp(Vector(old[j+1][i]),(z-z0)/(z1-z0))
                    rings[j][i]=tuple(Vector(v).lerp(middle,mix))
        soften(ringmesh('Portrait',rings,skin))

        for side,k in [('L',1),('R',-1)]:
            bone_for='Head'
            # Rounded helix, concha and tragus.
            x=width-2
            rounded('Ear',(k*x*.001,-.009,1.268),(.022,.022,.041),skin,12)
            rounded('Concha',(k*(x+3)*.001,-.028,1.266),(.011,.004,.021),warm,9)
            sweep_detail('Helix',[(k*(x+dx),-29,z,r) for dx,z,r in
                [(-4,1281,1),(1,1297,4),(12,1296,4),(16,1286,3),(14,1269,2),(9,1252,1)]],skin)
            rounded('Tragus',(k*(x-4)*.001,-.032,1.261),(.005,.004,.009),skin,8)
            if idx==2:
                cx=k*x*.001
                rounded('Stud',(cx,-.027,1.239),(.006,.005,.006),gold,8)
                sweep_detail('Hoop',[(1000*cx+12*cos(a),-25+5*sin(a),1221+16*sin(a),2.1)
                                     for a in (j*pi/9 for j in range(19))],gold,1,6)
            if idx in (1,3):
                sweep_detail('Sideburn',[(k*(x-10),-49,1349,10),(k*(x-6),-46,1311,10),
                             (k*(x-5),-42,1280,7),(k*(x-4),-39,1263 if idx==1 else 1244,3)],hair)
            nostril=15 if idx==1 else 13
            rounded('Nostril',(k*nostril*.001,front(nostril,1242)*.001,1.242),(.005,.002,.0026),shade,8)

            # Shape the globe between two arched lid margins. Attach the iris
            # and highlights to their own joint within the blink hierarchy.
            bone_for='Eye.'+side
            half=[23,24,25,24][idx]
            opened=[9.9,8.6,10.5,9.5][idx]
            tilt=[1.5,-1.2,3,1.4][idx]
            def eye_point(t,h,offset=0):
                x=spacing+half*t
                z=1291+tilt*t+h
                y=front(x,1291)-1.8-(1-t*t)*9.2+h*h*.027-offset
                return (k*x,y,z)
            arc=[(i-8)/8 for i in range(17)]
            top=[]; bottom=[]; fold=[]; sheet=[]; quads=[]
            for i,t in enumerate(arc):
                arch=(1-t*t)**.82
                high=arch*opened*(1-.21*t)
                low=-arch*opened*(.71+.13*t)
                top.append((*eye_point(t,high,1),.4+arch*(2.6 if idx==2 else 1.68)))
                bottom.append((*eye_point(t,low),.48+arch*1.45))
                x=spacing+half*t
                z=1291+tilt*t+high+arch*5.4+2.2
                fold.append((k*x,front(x,z)-2,z,.16+.96*arch))
                for j in range(5):
                    point=eye_point(t,low+(high-low)*j/4)
                    sheet.append(tuple(v*.001 for v in point))
                    if i and j:
                        n=i*5+j
                        quad=(n-6,n-1,n,n-5)
                        quads.append(quad if k>0 else tuple(reversed(quad)))
            soften(mesh('Sclera',sheet,quads,ivory))
            sweep_detail('Lower lid',bottom,skin,1.12,6)
            sweep_detail('Upper lid',[(x,y+1,z+2.3,r*1.64) for x,y,z,r in top],skin,1.23)
            sweep_detail('Lid crease',fold,warm,1,5)
            sweep_detail('Lashes',top,hair if idx==2 else shade,1,6)
            if idx==2:
                sweep_detail('Outer lashes',[(*eye_point(t,h),r) for t,h,r in
                    [(.63,6.1,1.8),(.89,3.3,1.85),(1,1.9,1.2),(1.22,4,.18)]],hair)
            bone_for='Pupil.'+side
            cx,cy,cz=eye_point(-.035,.9,.8)
            # Slope the iris with the eye socket so the far edge stays
            # behind the lids in three-quarter views.
            for label,r,offset,material in [('Limbus',9.3,0,ink),('Iris',8.1,.7,iris),('Pupil',5.55,1.6,ink)]:
                edge=[]
                for j in range(16):
                    a=j*pi/8
                    dx=r*cos(a); dz=r*.96*sin(a)
                    edge.append(((cx+dx)*.001,(cy-offset+k*.32*dx+r*r*.014)*.001,(cz+dz)*.001))
                dome=[(cx*.001,(cy-offset-1.35)*.001,cz*.001)]+edge
                soften(mesh(label,dome,[(0,j+1,(j+1)%16+1) for j in range(16)],material))
            rounded('Eye glint',((cx-3)*.001,(cy-3.7-k)*.001,1.295),(.0026,.001,.00245),glint,6)
            bone_for='Brow.'+side
            arch=[(19,1314,1.1),(25,1317,3.8),(40,1321,5),(56,1323,4.7),(69,1321,3),(81,1313,.55)]
            brow=[]
            for x,z,r in arch:
                z+=k*[1,-2,4,-3][idx]+[2,-1,5,3][idx]
                z+=(x-45)*[.016,.055,.11,-.016][idx]
                brow.append((k*x,front(x,z)-3,z,r*[1,1.35,.79,1.14][idx]))
            sweep_detail('Brow',brow,hair,1.1)
            if idx==1:
                sweep_detail('Grey brow',[(x,y-3,z+1,r*.38) for x,y,z,r in brow],grey)
            bone_for='Head'
            if idx in (1,3):
                sweep_detail('Under eye fold',[(k*a,front(a,z)-.86,z,r) for a,z,r in
                    [(37,1275,.2),(47,1274,.62),(57,1276,.81),(66,1280,.27)]],warm)
            if idx==1:
                for j in range(2):
                    sweep_detail('Smile crease',[(k*a,front(a,z)-.8,z,r) for a,z,r in
                        [(72,1284,1),(80,1282-j*4,1.2),(87,1281-j*6,.1)]],warm)
            if idx in (0,2):
                for j,(x,z) in enumerate([(47,1265),(56,1261),(65,1266),(73,1261)]):
                    z+=2*k*(j%2)
                    rounded('Freckle',(k*x*.001,(front(x,z)-1)*.001,z*.001),(.0017,.0011,.0017),warm,6)
            if idx in (1,3):
                length=1.12 if idx==1 else .91
                moustache=[(k*x*length,front(x*length,z)-4,z,r) for x,z,r in
                       [(0,1226,2),(8,1227,5.8),(18,1226,7),(28,1223,7),(36,1219,5),(43,1214,2),(46,1209,.3)]]
                sweep_detail('Moustache',moustache,hair,1.05)
                if idx==1:
                    for n in (1,3):
                        sweep_detail('Whiskers',[(x,y-.91*r,z+n,r*.15) for x,y,z,r in moustache[1:]],grey)
        if idx==2:
            rounded('Beauty spot',(-.057,(front(57,1233)-1)*.001,1.233),(.0027,.0018,.0027),shade,7)
        # A raised Cupid's bow, a narrow mouth cavity and a separate lower
        # lip allow ordinary speech as well as the two beats of a Truco call.
        upper=[]; lower=[]; opening=[]
        for i in range(-8,9):
            t=i/8
            x=t*[37,38,36,36][idx]
            z=1211+smile*t*t+[1.8,-1.1,2.8,-3][idx]*t
            y=front(x,z)-1.6+2.5*t**4
            fullness=(1-t*t)**.69
            upper.append((x,y,z+1.6+1.85*exp(-((abs(t)-.26)/.18)**2),.16+fullness*3.42))
            lower.append((x,y,z-4.35*fullness,.25+fullness*(5.4 if idx==2 else 4.1)))
            opening.append((x,y-2*fullness,z-.65,.18+fullness*1.68))
        sweep_detail('Upper lip',upper,lip,1.15)
        bone_for='Jaw'
        sweep_detail('Mouth',opening,shade,1.36)
        bone_for='LowerLip'
        sweep_detail('Lower lip',lower,lip,.98)
    part='Features'; bone_for='Tongue'
    rounded('Tongue',(0,-.132,1.205),(.017,.012,.010),rose,10)
    for style in ('HairCrop','HairWave','HairPart','HairCurly'):
        part=style; bone_for='Head'
        bob=style=='HairPart'
        curly=style=='HairCurly'
        wave=style=='HairWave'
        # A fitted lining follows the temples down behind the ears. Keep
        # it separate from the crown, which tucks under a fitted hat.
        def hairline(a):
            c=cos(a)
            temple=exp(-((c-.38)/.19)**2)
            z=1304+64*c+6*cos(3*a)-7*sin(2*a)-19*temple+1.25*sin(23*a)
            if bob: z-=177*max(0,-c)**1.5
            return z
        rings=[]
        for h,w,d in [(0,112,119),(.044,121,128),(.17,124,134),
                      (.42,123,135),(.67,114,125),(.85,93,105),(.96,61,70),(1,20,24)]:
            ring=[]
            for j in range(48):
                a=j*pi/24
                lo=hairline(a)
                z=lo+(1453-lo)*h
                ridge=sin(pi*h)*sin(15*a+4*h)*1.7
                x=(w+ridge)*power(sin(a),.96)
                y=4-(d+ridge)*power(cos(a),.95)
                ring.append((x*.001,y*.001,z*.001))
            rings.append(ring)
        soften(ringmesh('Hairline',rings,hair))
        for k in (-1,1):
            sweep_detail('Temple',[(101*k,-62,1364,10),(109*k,-49,1340,13),
                       (111*k,-44,1310,10),(110*k,-37,1287,3)],hair)
            if wave:
                for j in range(3):
                    sweep_detail('Salt and pepper',[(k*(118-j),-48+j*4,1339,.4),
                           (k*(121-j),-40+j*4,1325,1.1),(k*(118-j),-36+j*4,1304,.18)],grey)
        if bob:
            # Gather the hair around the pin with a slight twist.
            knot=[]
            for i in range(11):
                theta=pi*(.04+.92*i/10)
                ring=[]
                for j in range(36):
                    a=j*pi/18
                    r=(.077+.004*sin(8*a+theta))*sin(theta)
                    ring.append((-.03+r*cos(a),.134+r*sin(a),1.356-.085*cos(theta)))
                knot.append(ring)
            soften(ringmesh('Pinned bun',knot,hair))
            for k in (-1,1):
                sweep_detail('Tendril',[(98*k,-72,1375,8),(111*k,-57,1342,8),
                       (109*k,-53,1318,6),(102*k,-57,1293,3),(107*k,-45,1270,.4)],hair)
        bone_for='Fringe'
        if curly:
            # A single fluted mass with staggered curl clumps, then a handful
            # of finer individual coils around the forehead and temples.
            rings=[]
            for i in range(23):
                h=i/22
                ring=[]
                for j in range(80):
                    a=j*pi/40
                    phase=13*a+2.3*sin(3*a)+3*sin(5*h)
                    ruffle=cos(phase)*sin(15*h+sin(6*a))+cos(27*a+17*h)*.32
                    radius=sin((.16+.832*h)*pi)**.56
                    width=radius*(135+7*ruffle+5*sin(8*a+7*h))
                    z=1325+149*h+cos(a)*(57-54*h)+7*radius*ruffle
                    ring.append(((width*sin(a)-12*h)*.001,(1-width*1.04*cos(a))*.001,z*.001))
                rings.append(ring)
            soften(ringmesh('Textured curls',rings,hair))
            for j in range(15):
                a=(j-7)*.168
                points=[]
                for i in range(11):
                    t=i/10
                    b=a+.11*cos(t*5.4+j*.49)
                    r=115+21*sin(t*pi)+3*sin(4*j)
                    z=1395-34*a*a+13*sin(3.6*j)+12*sin(t*5.4+j*.49)
                    points.append((r*sin(b),-r*cos(b),z,.7+8*sin(pi*t)))
                sweep_detail('Coil',points,hair,1,6)
        elif style=='HairCrop':
            # Short, feathered crop, brushed forward over the temple.
            for j in range(13):
                path=[]
                for i in range(12):
                    t=i/11
                    a=(j-6)*.16-.54+.66*t+.04*sin(t*pi)
                    d=58+77*sin(pi*t*.696)
                    z=1436-72*t+12*sin(t*pi)+7*sin(1.6*j)-19*a*a
                    path.append((.92*d*sin(a),-d*cos(a),z,.7+14*sin(t*pi)**.65))
                sweep_detail('Brushed crop',path,hair,1.1,7)
        else:
            # Ribbon-like locks flow out of an off-centre part over the
            # forehead. The roots and tips sink into the lining.
            for direction in (-1,1):
                for j in range(5):
                    path=[]
                    for i in range(21):
                        t=i/20
                        arch=sin(pi*t)
                        start=(.21 if bob else -.54)-.096*direction
                        end=direction*(1.82+.17*j)
                        a=start+(end-start)*t
                        large=direction<0 if bob else direction>0
                        height=1379+10*j-58*t
                        lift=(65 if wave else 30) if large else 22
                        z=height+lift*arch+8*arch*sin(2*pi*t+j*.73)
                        if bob: z+=16*cos(t*pi)-13*arch
                        r=115+9*arch-2.5*j-15*t*t
                        x=r*sin(a)
                        y=-(1.12 if bob else 1.09)*r*cos(a)
                        radius=(1+22*arch**.63)*(1-.075*j)
                        path.append((x,y,z,radius))
                    sweep_detail('Swept lock',path,hair,1.06,8)
            if bob:
                sweep_detail('Fringe curl',[(-42,-135,1382,3),(-68,-127,1367,4),
                    (-88,-109,1351,3),(-91,-94,1334,2),(-83,-92,1317,.2)],hair)
            if wave:
                sweep_detail('Forelock',[(39,-140,1423,8),(59,-136,1410,8),
                    (77,-119,1393,6),(82,-111,1381,3),(83,-95,1371,.5)],hair)


def dress_shading(ob,arms=False):
    """Dye seams and occluded folds into the cloth. Keep the grain anchored
    to the garment in bind space through the whole range of arm poses."""
    from math import atan2
    uv=ob.data.uv_layers.new(name='Linen',do_init=False)
    tint=ob.data.color_attributes.get('Pigment')
    if not tint:
        tint=ob.data.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
    # Joined meshes can retain a layer with no active index. The glTF
    # exporter would then put plain white in COLOR_0 and our dye in COLOR_1.
    ob.data.color_attributes.active_color_index=0
    ob.data.color_attributes.render_color_index=0
    for face in ob.data.polygons:
        cloth=ob.data.materials[face.material_index].name
        for loop in face.loop_indices:
            i=ob.data.loops[loop].vertex_index
            x,y,z=ob.data.vertices[i].co
            if arms and cloth=='Skin': continue
            tint.data[i].color=(1,1,1,1)
            if cloth not in ('Shirt','Piping','Ivory','Skin'): continue
            rx=abs(x)
            if arms:
                center=SHOULDER+ARM_AXIS*((z-SHOULDER.z)/ARM_AXIS.z)
                dx=rx-center.x
                dy=y-center.y
                # Keep the texture break inside the sleeve seam.
                u=atan2(dy,dx)*.055
                seam=exp(-((z-.914-.154*dx+.125*dy)/.007)**2)
                shade=1-.3*seam-.42*min(1,max(0,-dx/.051))**2
            else:
                u=atan2(x,-y*1.32)*.139
                collar=exp(-((rx-.06)/.044)**2-((z-1.002)/.053)**2)
                armpit=exp(-((rx-.15)/.033)**2-((z-.96)/.081)**2)
                depth=min(1,max(0,(.984-z)/.28))
                shade=1-.42*armpit-.24*depth-.32*collar*(cloth=='Shirt')
                if cloth=='Skin':
                    shade=.97-.18*exp(-((z-1.095)/.036)**2)-.2*min(1,rx/.05)
            uv.data[loop].uv=(u*5.3,z*5.3)
            tint.data[i].color=(shade,shade*.992,shade*.976,1)


def player():
    global bone_for,part
    reset()
    nail=mat('Nail',(.75,.474,.383),rough=.50)
    skin=pigment('Skin','ce774d'); hair=pigment('Hair','171c2b')
    shirt=pigment('Shirt','27746b'); contrast=pigment('Piping','173442'); trouser=pigment('Trousers','283145')
    sole=mat('Boot leather',(.105,.064,.045)); chair=pigment('Chair','753e30')
    eye=pigment('Ivory','faebd6',.13); pupil=pigment('Ink','161826'); rose=pigment('Tongue pink','f24b62')
    brass=pigment('Buttons','f7ad3e',.28); hat=pigment('Panama','d89d5e')
    bones={}
    def add(name,a,b,parent=None): bones[name]=(a,b,parent)
    add('Pelvis',(0,0,.46),(0,0,.60))
    add('Spine',(0,0,.60),(0,0,.855),'Pelvis')
    add('Chest',(0,0,.855),(0,0,1.115),'Spine')
    add('Head',(0,0,1.15),(0,0,1.43),'Chest')
    add('Fringe',(0,0,1.36),(0,0,1.48),'Head')
    add('Jaw',(0,-.139,1.213),(0,-.139,1.227),'Head')
    add('LowerLip',(0,-.117,1.207),(0,-.117,1.221),'Head')
    add('Tongue',(0,-.096,1.205),(0,-.14,1.205),'Head')
    for side,k in [('L',1),('R',-1)]:
        # The client closes each eye by scaling the bone along its length.
        add('Eye.'+side,(k*.057,-.121,1.291),(k*.057,-.121,1.321),'Head')
        add('Pupil.'+side,(k*.055,-.141,1.291),(k*.055,-.141,1.303),'Eye.'+side)
        add('Brow.'+side,(k*.05,-.108,1.332),(k*.065,-.120,1.333),'Head')
        shoulder,elbow,wrist=((k*p.x,p.y,p.z) for p in (SHOULDER,ELBOW,WRIST))
        add('Clavicle.'+side,(k*.026,0,1.043),shoulder,'Chest')
        add('Arm.'+side,shoulder,elbow,'Clavicle.'+side)
        add('Forearm.'+side,elbow,wrist,'Arm.'+side)
        for section in FOREARM_ROLL:
            add(section+'.'+side,elbow,wrist,'Forearm.'+side)
        add('Hand.'+side,wrist,(k*.061,-.353,.885),'Forearm.'+side)
        add('Grip.'+side,(k*.045,-.372,.899),(k*.045,-.383,.931),'Hand.'+side)
        add('Fingers.'+side,(k*.077,-.354,.875),(k*.045,-.382,.900),'Hand.'+side)
    part='Chair'; bone_for=None
    # The bent back rail curves away from the shoulder blades. Turned legs,
    # barrel-shaped spindles and brass pegs echo the joinery at the window.
    box('Seat',(0,.012,.438),(.45,.42,.05),chair,.027)
    for k in (-1,1):
        for j in (-1,1):
            soften(tube('Stile',(k*.215,j*.20,.012),(k*.183,j*.157,.44 if j<0 else .88),.018,.021,chair,10))
        for z in (.53,.792,.819):
            p=(k*(.215-z*.036),.2-z*.049,z)
            rounded('Turned post',p,(.023,.022,.008),chair,10)
        rounded('Post cap',(k*.183,.157,.895),(.021,.022,.019),chair,12)
        rounded('Dowel',(k*.183,.128,.857),(.006,.004,.006),brass,8)
    for i in range(-2,3):
        x=i*.059
        soften(ringmesh('Spindle',[[(x+r*cos(a),.186-x*x+.9*r*sin(a),z) for a in
                       (j*pi/4 for j in range(8))] for z,r in
                       [(.46,.011),(.497,.014),(.566,.01),(.73,.008),(.779,.014),(.852,.012)]],chair))
    for h,r in [(.85,.038),(.886,.007),(.762,.014)]:
        rings=[]
        for i in range(-9,10):
            x=.0224*i
            rings.append([(x,.187-x*x*.9+.021*power(cos(a),.56),
                           h+.019*(1-(x/.204)**2)+r*power(sin(a),.56))
                          for a in (j*pi/6 for j in range(12))])
        soften(ringmesh('Shaped ash rail',rings,chair))
    part='Clothing'; bone_for='Pelvis'
    seated_trousers(trouser,sole,pupil)
    tailoring(shirt,contrast,eye,brass,skin,nail,add)
    portraits(skin,hair,eye,pupil,rose,brass)
    bone_for='Head'
    felt=pigment('Mulberry felt','85314b')
    for style in ['HatCap','HatBeret','HatBrim']:
        part=style
        if style=='HatCap':
            soften(ringmesh('Six panels',[contour(r,r*.97,z,exponent=.95) for z,r in
                [(1.382,.164),(1.393,.179),(1.435,.171),(1.47,.149),(1.498,.086),(1.503,.020)]],contrast))
            rounded('Bill',(0,-.145,1.387),(.139,.117,.014),contrast,20)
            rounded('Button',(0,0,1.502),(.013,.013,.009),brass,8)
            mesh('Badge',[(x,-y,z) for x,y,z in [(0,.157,1.46),(.025,.17,1.43),(0,.179,1.40),(-.025,.17,1.43)]],[(0,1,2,3)],brass)
        if style=='HatBeret':
            profile=[(1.385,.166,0),(1.408,.175,0),(1.421,.203,.015),
                     (1.454,.204,.019),(1.482,.171,.024),(1.499,.085,.026),(1.501,.03,.026)]
            soften(ringmesh('Beret',[[(x+dx,y,z-.18*x) for x,y,z in contour(r,r*.92,z,exponent=.96)]
                                    for z,r,dx in profile],felt))
            rounded('Knot',(.025,0,1.50),(.012,.012,.014),felt,8)
            rounded('Brooch',(.084,-.171,1.418),(.014,.008,.015),brass,8)
        if style=='HatBrim':
            rounded('Brim',(0,0,1.397),(.237,.221,.016),hat,24)
            soften(ringmesh('Straw crown',[contour(r,r*.95,z,exponent=.91) for z,r in
                [(1.392,.171),(1.429,.17),(1.493,.153),(1.508,.144),(1.489,.107)]],hat))
            tube('Hat band',(0,0,1.406),(0,0,1.442),.18,.178,contrast,24)
            rounded('Hat pin',(.11,-.139,1.424),(.013,.011,.013),brass,8)
    for style in ['GlassesSun','GlassesRound']:
        part=style
        for k in (-1,1):
            x=k*.046
            if style=='GlassesSun':
                rounded('Tinted lens',(x,-.141,1.29),(.037,.008,.03),pupil,14)
                stroke('Reflection',[(x-.03,-.15,1.283,.001),(x-.009,-.15,1.313,.004)],contrast)
            for j in range(16):
                a=j*pi/8; b=(j+1)*pi/8
                tube('Rim',(x+.037*cos(a),-.143,1.29+.030*sin(a)),(x+.037*cos(b),-.143,1.29+.030*sin(b)),.0035,.0035,brass,5)
            tube('Temple',(k*.083,-.143,1.29),(k*.120,.008,1.295),.0035,.0035,brass,5)
        tube('Bridge',(-.017,-.143,1.295),(.017,-.143,1.295),.0035,.0035,brass)
    # Match the fitted crowns and bands to the head dimensions, keeping
    # clearance for the curls tucked underneath the cap.
    for hat_part in ('HatCap','HatBrim','HatBeret'):
        for hat_mesh in parts[hat_part]:
            for vertex in hat_mesh.data.vertices:
                vertex.co.x*=.827
                vertex.co.y*=.91
                vertex.co.z-=.01
    meshes={label:merge(label,objs) for label,objs in parts.items()}
    for idx in range(4):
        tint_face(meshes['Head'+str(idx)],idx)
        fit_shirt(meshes['Body'+str(idx)],idx)
        dress_shading(meshes['Body'+str(idx)])
    dress_shading(meshes['Arms'],True)
    # Occlusion under the chin, continuing into the open shirt.
    neck=meshes['Features'].data
    tones=neck.color_attributes.new(name='Pigment',type='BYTE_COLOR',domain='POINT')
    for v in neck.vertices:
        x,y,z=v.co
        shade=1-.39*exp(-((z-1.157)/.036)**2)-.15*exp(-((z-1.10)/.02)**2)
        tones.data[v.index].color=(shade,shade*.96,shade*.944,1)
    # Resize the whole portrait around the base of the skull. Apply the
    # identical transform to the expression pivots, jewellery and hats.
    def portrait_point(p): return (p[0]*.82,p[1]*.84,1.147+(p[2]-1.15)*.86)
    for label,ob in meshes.items():
        if label.startswith(('Hat','Hair','Head','Glasses','Features')):
            for v in ob.data.vertices:
                if label!='Features' or ob.vertex_groups[v.groups[0].group].name=='Tongue':
                    v.co=portrait_point(v.co)
    for name,(a,b,parent) in bones.items():
        if name=='Head' or parent=='Head' or (parent and parent.startswith('Eye.')):
            bones[name]=(portrait_point(a),portrait_point(b),parent)
    arm=bpy.data.armatures.new('Player skeleton')
    rig=bpy.data.objects.new('PlayerRig',arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(a,b,parent) in bones.items():
        bone=arm.edit_bones.new(name); bone.head=a; bone.tail=b
        if parent: bone.parent=arm.edit_bones[parent]
        if 'Curl.' in name or 'Base.' in name or name.startswith('Thumb.'): bone.align_roll(PAPER_FRONT)
    bpy.ops.object.mode_set(mode='OBJECT')
    for label,ob in meshes.items():
        if label!='Chair':
            mod=ob.modifiers.new('Pose','ARMATURE'); mod.object=rig; ob.parent=rig
    actions={
        'idle':(2,-2,0,1,0,2), 'shuffle':(-24,16,-22,-3,10,2), 'cut':(-19,-7,-13,7,-13,4),
        'deal':(-46,16,-4,-14,15,4), 'draw':(-34,-14,4,-6,-11,7), 'fan':(-11,-18,-26,2,13,-4),
        'inspect':(-28,-27,-33,1,-14,12), 'select':(-32,9,-12,4,-15,8), 'play':(-55,9,-4,-4,19,7),
        'bid':(-45,-24,3,7,15,-8), 'accept':(-14,-4,-2,3,0,15), 'decline':(-16,22,-4,14,-12,-6),
        'fold':(-26,24,-20,-6,18,12), 'win':(-82,-26,-75,-8,15,-13), 'lose':(9,5,4,6,0,18),
        'look':(0,0,0,30,0,-3)}
    rig.animation_data_create()
    for name,(right,bend,left,yaw,roll,nod) in actions.items():
        action=bpy.data.actions.new(name); action.use_fake_user=True; rig.animation_data.action=action
        # Rotation axes live in armature space, so each joint works across rest rolls.
        def angle(bone,axis,deg):
            pb=rig.pose.bones[bone]
            rest=arm.bones[bone].matrix_local.to_quaternion()
            pb.rotation_quaternion=rest.inverted() @ Quaternion(axis,radians(deg)) @ rest
        duration=96 if name=='idle' else (54 if name in ['shuffle','inspect','win'] else 36)
        for frame,weight in [(1,0),(duration//3,.82),(duration//2,1),(int(duration*.72),.8),(duration,0)]:
            def key(bone,axis,value):
                angle(bone,axis,value*weight)
                rig.pose.bones[bone].keyframe_insert(data_path='rotation_quaternion',frame=frame,group=bone)
            key('Arm.R',(1,0,0),right*.58)
            key('Forearm.R',(1,0,0),right*.38)
            key('Hand.R',(0,1,0),bend)
            # Open the pinch on the releasing hand. The support hand retains
            # its curved fingers and keeps the remaining fan above the table.
            release={'deal':1,'play':1,'fold':.9,'cut':.45,'shuffle':.28,'win':.75}.get(name,0)
            for joint,degrees in [('ThumbBase',8),('ThumbCurl',8),('Thumb',5),
                                  ('IndexBase',-16),('MiddleBase',-14),
                                  ('RingBase',-12),('LittleBase',-9)]:
                bone=joint+'.R'
                key(bone,arm.bones[bone].x_axis,degrees*release)
            key('Arm.L',(1,0,0),left*.60)
            key('Forearm.L',(1,0,0),left*.37)
            key('Hand.L',(0,0,1),-bend*.4)
            key('Chest',(0,0,1),roll*.34)
            key('Head',(.7 if nod else 0,0,1 if yaw else .01),nod if abs(nod)>abs(yaw) else yaw)
    rig.animation_data.action=None
    for pb in rig.pose.bones: pb.matrix_basis=Matrix.Identity(4)
    # Keep variants available in exported glTF. Set their initial visibility in client.
    save('player',export_vertex_color='ACTIVE')



def deck():
    # An editable print sheet in Blender. Every physical card carries the same
    # back and its own face, and uses the same layout as the browser atlas.
    reset()
    atlas=bpy.data.images.load(str(STATIC/'cards.webp'))
    atlas.name='Original Retruco baraja'
    atlas.pack()
    ink=mat('Card printing',(1,1,1),0,.72)
    texture=ink.node_tree.nodes.new('ShaderNodeTexImage');texture.image=atlas
    ink.node_tree.links.new(texture.outputs['Color'],ink.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    edge=mat('Cardstock edge',(.81,.78,.67))
    w,h,r=.032,.048,.003
    outline=[]
    for x,y,start in [(w-r,h-r,0),(-w+r,h-r,90),(-w+r,-h+r,180),(w-r,-h+r,270)]:
        for j in range(5):
            a=radians(start+j*90/4)
            outline.append((x+r*cos(a),y+r*sin(a)))
    n=len(outline)
    for idx in range(40):
        s,rk=divmod(idx,10)
        label=['Oros','Copas','Espadas','Bastos'][s]+' '+str([1,2,3,4,5,6,7,10,11,12][rk])
        verts=[(x,y,z) for z in (-.0002,.0002) for x,y in outline]
        faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        o=mesh(label,verts,faces,ink)
        o.data.materials.append(edge)
        o.location=((rk-4.5)*.070,(1.5-s)*.101,0)
        uv=o.data.uv_layers.new(name='Print registration')
        for poly in o.data.polygons:
            if poly.index>1:
                poly.material_index=1
                continue
            tile=40 if poly.index==0 else idx
            for loop_index in poly.loop_indices:
                x,y,_=verts[o.data.loops[loop_index].vertex_index]
                u=(x/w+1)*.5
                if poly.index==0: u=1-u
                v=(y/h+1)*.5
                uv.data[loop_index].uv=((tile%8*256+4+u*248)/2048,1-(tile//8*384+4+(1-v)*376)/2304)
    bpy.ops.object.camera_add(location=(0,0,.65))
    cam=bpy.context.object;cam.rotation_euler=(0,0,0);cam.data.type='ORTHO';cam.data.ortho_scale=.73
    scene=bpy.context.scene;scene.camera=cam
    scene.render.resolution_x=1400;scene.render.resolution_y=860;scene.render.resolution_percentage=100
    bpy.ops.object.light_add(type='AREA',location=(0,0,1));light=bpy.context.object
    light.data.energy=22;light.data.shape='DISK';light.data.size=1.1
    bpy.ops.object.select_all(action='DESELECT')
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_perspective='CAMERA'
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.shading.color_type='TEXTURE'
    bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'deck.blend'),compress=True)


builders={'room':room,'player':player,'deck':deck}
selected=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else list(builders)
for target in selected:
    builders[target]()
