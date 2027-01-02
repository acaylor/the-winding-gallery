"""Build the gallery's balloon, mill and aqueduct. Metres, Z up.
blender -b --factory-startup --python scripts/build-sky-landmarks.py
"""

import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from sky_balloon import gondola
from sky_islands import headland
from sky_masonry import BRONZE, IRON, LIME, SLATE, Building, panel, polar
from sky_mesh import Mesh, surface, tint

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
copper = surface("Verdigris copper", 0.47, 0.62)
stone = surface("Chalk and slate", rough=0.91)
rock = surface("Basalt", rough=0.95)
grove = surface("Mountain forest", rough=0.96)
grove.use_backface_culling = False
linen = surface("Dyed linen", rough=0.94)
willow = surface("Willow", rough=0.93)
canvas = surface("Sailcloth", rough=0.95)
canvas.use_backface_culling = False
linen.use_backface_culling = False
light = surface("Lamplight")
ivory = (0.98, 0.76, 0.43)
ochre = (0.86, 0.39, 0.07)
indigo = (0.035, 0.066, 0.16)
red = (0.64, 0.083, 0.042)
amber = (1, 0.47, 0.16)


def balloon():
    """Fluted gores, scalloped collar, woven basket and a suspended burner."""
    silk = Mesh()
    profile = [
        (1.95, 0.63),
        (2.18, 0.72),
        (2.3, 0.74),
        (2.46, 0.81),
        (3.15, 1.25),
        (4.3, 2.27),
        (5.2, 2.86),
        (5.37, 2.94),
        (6.16, 3.23),
        (6.88, 3.32),
        (7.48, 3.28),
        (7.63, 3.25),
        (8.42, 2.96),
        (9.07, 2.49),
        (9.61, 1.76),
        (9.96, 0.88),
        (10.05, 0.06),
    ]
    # The fabric billows between the load tapes. Rings following the same
    # profile keep the woven diamonds flush even on the curved shoulders.
    count = 24
    for i in range(count):

        def cloth(u, k, lift=0, i=i):
            z, r = profile[k]
            puff = 1 + 0.022 * sin(pi * u) + 0.0019 * sin(5 * pi * u + k) * sin(pi * u)
            if k in (6, 7):
                z -= 0.27 * sin(pi * u)
                r -= 0.14 * sin(pi * u)
            return polar(r * puff + lift, tau * (i + u) / count, z)

        # Sew the gold triangles into the two edges of the indigo band.
        # Moving the boundary in the shared cross-section avoids raised,
        # overlapping patches at the join.
        def panel(u, k):
            if k not in (7, 10):
                return cloth(u, k)
            tip = 8 if k == 7 else 9
            return Vector(cloth(u, k)).lerp(Vector(cloth(u, tip)), 0.94 * (1 - abs(2*u-1)))

        for low, high, color in [
            (0, 1, ochre), (1, 2, indigo), (2, 3, ochre),
            (3, 6, [red, ivory, red, indigo][i % 4]),
            (6, 7, ochre), (7, 10, indigo), (10, 11, ochre),
            (11, 15, [red, ivory, red, indigo][i % 4]), (15, 16, ochre)
        ]:
            prev = None
            for k in range(low, high + 1):
                row = []
                for j in range(9):
                    u = j / 8
                    shade = (0.58 + 0.45 * sin(pi*u)**0.6) * (0.85 + 0.15*cos(0.36*k+0.73))
                    row.append(silk.point(panel(u, k), tint(color, shade)))
                if prev:
                    for j in range(8):
                        silk.faces.append((prev[j], prev[j+1], row[j+1], row[j]))
                prev = row
        for k in range(2, len(profile) - 1):
            silk.beam(cloth(0, k, 0.011), cloth(0, k + 1, 0.011), 0.014, (0.41, 0.22, 0.082), 4)
        # A gilt compass rose on every second panel.
        if i % 2 == 0:
            a = (i + 0.5) * tau / count
            pts = []
            for k in range(8):
                theta = k * pi / 4
                r = 0.27 if k % 2 == 0 else 0.079
                pts.append(
                    polar(3.396, a + r * cos(theta) / 3.4, 6.59 + 1.24 * r * sin(theta))
                )
            silk.face(pts, ivory)
            silk.beam(cloth(0, 5), polar(0.641, i * tau / count, 0.94), 0.019, (0.27, 0.15, 0.069))
            silk.beam(
                cloth(0, 5), polar(0.641, (i + 2) * tau / count, 0.94), 0.013, indigo
            )
    silk.turn(0, 0, [(10, 0.69), (10.14, 0.33), (10.41, 0.024)], ochre)
    gondola(willow, copper, light)
    # The burner shines up the lower folds, fading before the blue band.
    for i, (_, _, z) in enumerate(silk.points):
        if 1.95 <= z < 5.2:
            r, g, b, alpha = silk.colors[i]
            glow = (5.2 - z) / 3.25
            silk.colors[i] = (
                min(1, r + 0.67 * glow),
                min(1, g + 0.21 * glow),
                b,
                alpha,
            )
    silk.finish("balloon", linen, project_uv=True, smooth=True, tile=1.4)


def windmill():
    house = Building(736)
    mill, metal, glass = house.wall, house.metal, house.glass
    crag, treeline = Mesh(), Mesh()
    # Keep a strip of low shrubs under the sails. Leave space for the
    # branches of the adjacent firs as well as the pitch of the blades.
    headland(crag, treeline, 1732, 0, 5.6, 8.9,
             tree_limit=lambda foot: 0 if abs(foot.y+3.4) < 0.98 else 4)
    crag.finish("mill-crag", rock, project_uv=True, tile=3.2)
    treeline.finish("mill-grove", grove, smooth=True)
    house.courses(0, 0, 3.79, -0.82, 0.38, 26, 3, SLATE)
    house.cornice(0, 0, 3.82, 0.39, 32)
    house.courses(0, 0, 2.51, 0.44, 1.29, 20, 3)
    house.arcade(0, 0, 2.37, 1.26, 3.18, 14)
    house.cornice(0, 0, 2.43, 1.27, 28)
    house.courses(0, 0, 2.28, 3.14, 3.71, 20, 2, SLATE)
    house.courses(0, 0, 2.04, 3.65, 4.91, 18, 4)
    house.arcade(0, 0, 1.91, 4.89, 6.56, 12)
    house.cornice(0, 0, 1.93, 4.91, 24)
    house.courses(0, 0, 1.79, 6.53, 8.59, 16, 6)
    house.cornice(0, 0, 1.82, 6.56, 24)
    house.cornice(0, 0, 1.85, 8.55, 24)

    # A timber working gallery. The outer rail sits behind the full sweep
    # of the sails, including the twist in the outboard edge of the cloth.
    oak = (0.226, 0.111, 0.055)
    mill.turn(0, 0, [(3.55, 3.06), (3.74, 3.06), (3.78, 3.01)], oak, 36)
    for i in range(24):
        a, b = i*tau/24, (i+1)*tau/24
        mill.beam(polar(2.31, a, 2.98), polar(2.97, a, 3.63), 0.103, oak, 4)
        mill.beam(polar(2.96, a, 3.56), polar(2.96, a, 4.55), 0.069, oak, 4)
        for u, v in [(3.79, 4.47), (4.47, 3.79), (4.49, 4.49)]:
            mill.beam(polar(2.96, a, u), polar(2.96, b, v), 0.055 if u == v else 0.034, oak, 4)
        metal.turn(*polar(2.96, a, 0)[:2], [(4.48, 0.09), (4.6, 0.051)], BRONZE, 6)
    house.roof(0, 0, [(8.71, 2.31), (8.91, 2.12), (9.54, 1.66),
                       (10.31, 0.81), (11.35, 0.156)], 20)
    metal.turn(0, 0, [(11.1, 0.34), (11.49, 0.16), (11.61, 0.23),
                      (11.79, 0.072), (12.44, 0.015)], BRONZE)
    metal.beam((0, 0, 7.8), (0, -3.3, 7.8), 0.27, IRON, 16)
    for y, r in [(-1.84, 0.62), (-2.02, 0.46), (-2.94, 0.39)]:
        metal.beam((0, y, 7.8), (0, y-0.18, 7.8), r, BRONZE, 20)
    mill.finish("mill", stone, project_uv=True, tile=1.6)
    metal.finish("mill-copper", copper, project_uv=True, tile=1.55)
    glass.finish("mill-windows", light)

    # Local origin is the axle. The spars hold each corner of the fabric
    # while the curved middle bows out between battens.
    sails = Mesh()
    sails.beam((0, 0.38, 0), (0, -0.48, 0), 0.46, oak, 16)
    for y, radius, color in [(-0.47, 0.48, ochre), (-0.58, 0.34, indigo), (-0.69, 0.19, ochre)]:
        sails.beam((0, y, 0), (0, y-0.12, 0), radius, color, 16)
    for i in range(4):
        a = i*pi/2

        def blade(u, r, bow=0, a=a):
            return (u*cos(a)-r*sin(a), 0.16*u-bow, u*sin(a)+r*cos(a))

        sails.beam(blade(0, 0), blade(0, 7.02), 0.098, oak, 6)
        sails.beam(blade(1.12, 1.74), blade(1.12, 6.96), 0.052, oak)
        sails.beam(blade(0, 0.52), blade(1.12, 1.94), 0.041, oak)
        for j in range(9):
            h = 1.94 + j*0.61
            sails.beam(blade(-0.29, h), blade(1.28, h), 0.045, oak)
            if j == 8:
                break
            prev = []
            for t in (0, 0.5, 1):
                row = []
                for k in range(5):
                    u = k/4
                    billow = sin(pi*u)*(0.088*sin(pi*t) + 0.026)
                    shade = (0.69 + 0.29*sin(pi*t))*(0.82 + 0.18*sin(pi*u))
                    c = tint(red if j in (0, 6) else ivory, shade)
                    row.append(sails.point(blade(u*1.12, h+t*0.61, billow), c))
                if prev:
                    for k in range(4):
                        sails.faces.append((prev[k], prev[k+1], row[k+1], row[k]))
                prev = row
    sails.finish("sails", canvas, project_uv=True, tile=0.86)


def aqueduct():
    house = Building(451)
    span, metal, glass = house.wall, house.metal, house.glass
    crag, treeline = Mesh(), Mesh()
    for x, seed, depth, height in [(-13.5, 780, 9.9, 7.86), (13.5, 451, 8.7, 6.42)]:
        headland(crag, treeline, seed, x, 4.4, depth)
        house.courses(x, 0, 3.31, -0.78, 0.61, 24, 4, SLATE)
        house.turret(x, 0, 1.92, height)
        house.turret(x-1.99, 1.5, 0.78, 4.26)
        house.turret(x+1.93, 1.71, 0.68, 3.17)
        house.cornice(x, 0, 2.14, 1.9, 24)
        # Carry the deck from the last pier to the tower wall.
        abutment = -1 if x > 0 else 1
        for sign in (-1, 1):
            for k in range(5):
                points = [Vector((x+abutment*u, sign*0.95, 0.41+0.29*(k+v)))
                          for u, v in [(1.4,0), (3.01,0), (3.01,1), (1.4,1)]]
                if sign == abutment:
                    points.reverse()
                panel(span, points, 0.091, Vector((0, sign*0.026, 0)), SLATE)
        for i in range(12):
            a = i*tau/12
            dx, dy, _ = polar(1.92, a, 0)
            span.turn(x+dx, dy, [(0.49, 0.33), (1.99, 0.24), (2.69, 0.14),
                                 (height*0.79, 0.087), (height-0.44, 0.24)], SLATE, 6)

    # The skewbacks bear on the piers. Each cut wedge wraps under the
    # vault, with a raised face and a deeper keystone on both elevations.
    for x in (-7, 0, 7):
        for i in range(21):
            a, b = i*pi/21, (i+1)*pi/21
            inner = 2.81 if i == 10 else 2.93
            outer = 3.57 if i == 10 else 3.37

            def point(angle, y, r, x=x):
                return Vector((x+r*cos(angle), y, -2.67+1.09*r*sin(angle)))

            span.face([point(a,-1,inner), point(b,-1,inner), point(b,1,inner), point(a,1,inner)], SLATE)
            if i == 10:
                # Close the two exposed end faces of the projecting key.
                for u in (a, b):
                    face = [point(u,-1,inner), point(u,-1,2.93), point(u,1,2.93), point(u,1,inner)]
                    span.face(face if u == b else face[::-1], LIME)
            for sign in (-1, 1):
                points = [point(a,sign,inner), point(a,sign,outer),
                          point(b,sign,outer), point(b,sign,inner)]
                if sign > 0:
                    points.reverse()
                panel(span, points, 0.13, Vector((0, sign*0.104, 0)),
                      tint(LIME, house.rand(0.72, 1.06)))
                low = [point(u, sign*0.98, 2.94) for u in (a,b)]
                top = [Vector((p.x, sign*0.98, 1.79)) for p in low]
                # Widen the upper edge to the midpoint of the next pier.
                top[0].x, top[1].x = x+3.5*cos(a), x+3.5*cos(b)
                face = [low[0], top[0], top[1], low[1]]
                span.face(face if sign < 0 else face[::-1], tint(SLATE, 1.42))
                metal.beam(point(a,sign*1.08,3.29), point(b,sign*1.08,3.29), 0.046, BRONZE, 4)

        # Stone oculi in the spandrels, repeated on the far elevation.
        for cx in (x-2.31, x+2.31):
            for sign in (-1, 1):
                span.beam((cx, sign*0.95, 0.81), (cx, sign, 0.81), 0.39, IRON, 20)
                span.arc(cx, sign*1.03, 0.81, 0.38, 0.066, LIME, steps=24)
                for j in range(4):
                    a = j*pi/2
                    metal.beam((cx, sign*1.017, 0.81),
                               (cx+0.35*cos(a), sign*1.017, 0.81+0.35*sin(a)), 0.038, BRONZE, 4)

    for x in (-10.5, -3.5, 3.5, 10.5):
        span.turn(x, 0, [(-4.81, 0.058), (-4.12, 0.49), (-3.56, 0.58),
                        (-2.93, 1.18), (-2.76, 1.18), (-2.62, 0.95), (1.86, 0.9)], SLATE, 12)
        house.cornice(x, 0, 1.09, -2.68, 12)
        for y in (-1.05, 1.05):
            house.courses(x, y, 0.44, -2.72, 1.91, 8, 10)
            house.cornice(x, y, 0.46, 1.87, 8, 0.76)
            span.turn(x, y, [(1.94, 0.39), (2.21, 0.32), (2.81, 0.23), (2.91, 0.36)], SLATE, 8)
            metal.turn(x, y, [(2.89, 0.32), (3.02, 0.34), (3.11, 0.25)], BRONZE, 8)
            glass.turn(x, y, [(3.06, 0.22), (3.42, 0.245), (3.76, 0.213)], amber, 8)
            for j in range(6):
                dx, dy, _ = polar(0.241, j*tau/6, 0)
                metal.turn(x+dx, y+dy, [(3.08, 0.026), (3.79, 0.022)], IRON, 4)
            metal.turn(x, y, [(3.72, 0.29), (3.79, 0.345), (4.01, 0.11),
                              (4.41, 0.018)], BRONZE, 8)

    for y in (-0.98, 0.98):
        for h, radius, color in [(1.61, 0.16, SLATE), (1.85, 0.145, LIME), (2.64, 0.093, LIME)]:
            span.beam((-13.5, y, h), (13.5, y, h), radius, color, 8)
        for j in range(-24, 25):
            span.turn(j/2, y, [(1.88, 0.117), (2.08, 0.071), (2.19, 0.095),
                              (2.51, 0.05), (2.61, 0.11)], LIME, 6)
    span.face([(-13,-1,1.88), (13,-1,1.88), (13,1,1.88), (-13,1,1.88)], SLATE)
    crag.finish("aqueduct-crag", rock, project_uv=True, tile=3.2)
    treeline.finish("aqueduct-grove", grove, smooth=True)
    span.finish("aqueduct", stone, project_uv=True, tile=1.6)
    metal.finish("aqueduct-copper", copper, project_uv=True, tile=1.55)
    glass.finish("beacons", light)


balloon()
windmill()
aqueduct()
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/assets/sky-landmarks.glb"),
    export_format="GLB",
    export_yup=True,
    export_attributes=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
)

# Assemble the local parts in an editable studio after the runtime export.
scene = bpy.context.scene
for obj in scene.objects:
    if obj.name in ("mill", "mill-copper", "mill-crag", "mill-grove", "mill-windows", "sails"):
        obj.location.x = -24
    if obj.name == "sails":
        obj.location.yz = (-3.4, 7.8)
        obj.rotation_euler.y = 0.55
    if obj.name in ("balloon", "basket", "basket-metal", "burner"):
        obj.location = (23, 0, 1.5)
        obj.scale *= 1.32
for mat in (linen, willow, canvas, stone, copper, rock, grove, light):
    nodes = mat.node_tree.nodes
    palette = nodes.new("ShaderNodeVertexColor")
    palette.layer_name = "COLOR_0"
    bsdf = nodes["Principled BSDF"].inputs
    mat.node_tree.links.new(palette.outputs["Color"], bsdf["Base Color"])
    if mat == light:
        mat.node_tree.links.new(palette.outputs["Color"], bsdf["Emission Color"])
        bsdf["Emission Strength"].default_value = 3
scene.world = bpy.data.worlds.new("Evening")
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (
    0.018,
    0.032,
    0.095,
    1,
)
for pos, energy, color in [
    ((-21, -26, 22), 22000, (1, 0.74, 0.53)),
    ((25, -21, 8), 15500, (0.64, 0.76, 1)),
    ((3, 12, 19), 28000, (0.68, 0.82, 1)),
]:
    bpy.ops.object.light_add(type="AREA", location=pos)
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.color, lamp.data.size = energy, color, 22
    lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
bpy.ops.object.camera_add(location=(9, -90, 19))
scene.camera = bpy.context.object
scene.camera.rotation_euler = (
    (Vector((-1, 0, 1)) - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
)
scene.camera.data.type = "ORTHO"
scene.camera.data.ortho_scale = 63
scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 3840, 2160
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 94
scene.render.filepath = "//sky-landmarks-preview.webp"
bpy.ops.wm.save_as_mainfile(
    filepath=str(root / "assets/blender/sky-landmarks.blend"), compress=True
)
bpy.ops.render.render(write_still=True)
