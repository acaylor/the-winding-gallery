"""Build three fractured limestone masses with shared surfaces and cheap LODs."""
import random
import runpy
import sys
from pathlib import Path

import bpy
from mathutils import Vector, noise

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'scripts'))
from sky_islands import ivy, thicket
from sky_mesh import Mesh, surface

OUT, SOURCE = ROOT/'public/assets', ROOT/'assets/blender'
stone = runpy.run_path(str(ROOT/'scripts/gallery-stone.py'))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version = 0
mat = stone['limestone'](.48)
leaves = surface("Mountain forest", rough=.96)
leaves.use_backface_culling = False

# Individual footprints, shear directions and fractures: a broad mesa,
# a wind-cut prow and a squat buttress. No shared concentric ledge profile.
DESIGNS = [
    ([(-1.8,-.8),(-.6,-1.5),(.7,-1.35),(1.9,-.6),(1.45,.1),(1.85,.8),(.65,1.35),(-.7,1.1),(-1.95,.4)],
     [(0,.24),(.48,.49),(1.05,.80),(1.62,.94),(2.16,1.03),(2.63,.91)], (.48,-.24)),
    ([(-2.1,-.55),(-1.35,-1.0),(.25,-.83),(2.25,-.30),(1.45,.55),(.35,.90),(-.8,.65),(-1.65,.8)],
     [(0,.34),(.76,.57),(1.16,.74),(1.86,.79),(2.27,1.05),(2.66,.95)], (-.75,.1)),
    ([(-1.6,-1.2),(-.2,-1.0),(.55,-1.5),(1.6,-.55),(1.7,.65),(.55,1.5),(-.4,.95),(-1.65,.55)],
     [(0,.43),(.43,.70),(1.08,.88),(1.43,.81),(2.10,1.0),(2.58,.90)], (.2,.48)),
]


def crag(variant, footprint, profile, shear):
    rng = random.Random(481 + variant)
    # Fractures run from the rim to the toe. Give the cracks a deeply
    # recessed corner and a narrow projecting edge on the other side.
    outline = []
    for i, point in enumerate(footprint):
        p = Vector(point)
        q = Vector(footprint[(i+1) % len(footprint)])
        t = rng.uniform(.32, .66)
        outline.extend([p, p.lerp(q, t)*rng.uniform(.81, .97), p.lerp(q, t+.14)*1.06])
    footprint = outline
    n = len(footprint)
    verts, faces = [], []
    fault = [rng.uniform(-.083, .083) for _ in footprint]
    beds = []
    for level, (z, radius) in enumerate(profile):
        if level in (2, 4):
            beds.extend([(z-.175, radius*.89), (z-.081, radius*.84), (z-.034, radius*1.02)])
        beds.append((z, radius))
    for level, (z, radius) in enumerate(beds):
        t = z / profile[-1][0]
        for i, (x, y) in enumerate(footprint):
            wear = rng.uniform(-.034,.034)
            lift = .14*x + .07*y + fault[i] + rng.uniform(-.013,.013)
            verts.append((x*(radius+wear)+shear[0]*(1-t),
                          y*(radius+wear)+shear[1]*(1-t), z+lift))
    for level in range(len(beds)-1):
        for i in range(n):
            j = (i+1)%n
            faces.append((level*n+i, level*n+j, (level+1)*n+j, (level+1)*n+i))
    faces.append(tuple(reversed(range(n))))
    center = len(verts)
    verts.append((0,0,profile[-1][0]+.04))
    for i in range(n):
        faces.append(((len(beds)-1)*n+i,(len(beds)-1)*n+(i+1)%n,center))
    mesh = bpy.data.meshes.new(f'Crag {variant}')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(f'island-{variant}-near', mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bevel = obj.modifiers.new('Chipped fracture edges', 'BEVEL')
    bevel.width = .022
    bevel.segments = 1
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    # Erode the broad hewn planes with fissures at two scales. Coherent
    # displacement along the rock axes keeps adjacent bevels joined.
    subdiv = obj.modifiers.new('Weathering samples', 'SUBSURF')
    subdiv.subdivision_type = 'SIMPLE'
    subdiv.levels = 1
    bpy.ops.object.modifier_apply(modifier=subdiv.name)
    for v in obj.data.vertices:
        p = v.co
        bed = Vector((p.x, p.y, p.z * 1.85)) + Vector((variant, 0, 0))
        p += noise.noise_vector(bed * 1.47) * .129 + noise.noise_vector(bed * 5.7) * .043
    obj.data.update()
    stone['stone_uvs'](obj, (variant*.37, variant*.61), 1.17)
    for face in obj.data.polygons:
        face.use_smooth = True
    normal = obj.modifiers.new('Preserve broad rock planes', 'WEIGHTED_NORMAL')
    normal.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=normal.name)
    obj.select_set(False)
    # Attach sparse shrubs and ivy to the displaced upper lip. Only the
    # near mesh carries the plants, so they never affect surface raycasts.
    plants = Mesh()
    for i in range(0, n, 3):
        lip = Vector(verts[center-n+i])
        out = Vector((lip.x, lip.y, 0)).normalized()
        start = lip - out*.13 + Vector((0, 0, 1))
        hit, p, _, _ = obj.ray_cast(start, (0, 0, -1))
        if hit and p.z > lip.z-.31:
            thicket(plants, rng.uniform, p, rng.uniform(.12, .29), (.084, .213, .055))
            if rng.random() < .63:
                ivy(plants, rng.uniform, p + out*.12, out, rng.uniform(.42, 1.03))
    growth = plants.finish(f'island-{variant}-growth', leaves, smooth=True)
    far = obj.copy()
    far.data = obj.data.copy()
    far.name = f'island-{variant}-far'
    bpy.context.collection.objects.link(far)
    bpy.context.view_layer.objects.active = far
    decimate = far.modifiers.new('Distant silhouette', 'DECIMATE')
    decimate.ratio = .085
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    return obj, far, growth


# Preserve the original erosion and the ledges used to anchor shrubs and ivy.
# Blender's noise generator has its own seed, independent of random.Random.
noise.seed_set(1798507171)
objects = []
for variant, design in enumerate(DESIGNS, 1):
    objects.extend(crag(variant, *design))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=str(OUT/'gallery-islands.glb'), export_format='GLB',
                          export_yup=True, export_attributes=True, export_vertex_color='ACTIVE',
                          export_meshopt_compression_enable=True)
palette = leaves.node_tree.nodes.new('ShaderNodeVertexColor')
palette.layer_name = 'COLOR_0'
leaves.node_tree.links.new(palette.outputs['Color'], leaves.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
for o in objects:
    o.location.x = (int(o.name.split('-')[1])-2)*5.5
    o.hide_render = o.name.endswith('far')
    o.hide_set(o.hide_render)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'gallery-islands.blend'))
scene = bpy.context.scene
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.10,.14,.20,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .35
for loc,power,color in [((1,-8,10),2300,(1,.80,.60)),((-6,4,7),2600,(.5,.7,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    o=bpy.context.object
    o.data.energy=power; o.data.color=color; o.data.shape='DISK'; o.data.size=7
    o.rotation_euler=(Vector((0,0,1.4))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(8,-20,8))
scene.camera=bpy.context.object
scene.camera.rotation_euler=(Vector((0,0,1.3))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.type='ORTHO'; scene.camera.data.ortho_scale=18
scene.render.engine='CYCLES'; scene.cycles.samples=32; scene.cycles.use_denoising=True
scene.render.resolution_x=1800; scene.render.resolution_y=900; scene.render.resolution_percentage=100
scene.render.filepath=str(SOURCE/'islands-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'islands-studio.blend'))
bpy.ops.render.render(write_still=True)
