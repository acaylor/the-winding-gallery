"""Build the gallery's balloon, mill and aqueduct. Metres, Z up.
blender -b --factory-startup --python scripts/build-sky-landmarks.py
"""

import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from sky_mesh import Mesh, surface, tint

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
rand = Random(736).uniform
stone = surface("Chalk and slate", rough=0.91)
linen = surface("Dyed linen", rough=0.94)
canvas = surface("Sailcloth", rough=0.95)
canvas.use_backface_culling = False
linen.use_backface_culling = False
light = surface("Lamplight")
ivory = (0.98, 0.76, 0.43)
ochre = (0.86, 0.39, 0.07)
indigo = (0.035, 0.066, 0.16)
teal = (0.024, 0.28, 0.29)
red = (0.64, 0.083, 0.042)
slate = (0.13, 0.17, 0.29)
chalk = (0.78, 0.69, 0.59)
amber = (1, 0.47, 0.16)


def polar(r, a, h):
    return (r * cos(a), r * sin(a), h)


def balloon():
    """Fluted gores, scalloped collar, woven basket and a suspended burner."""
    silk, flame = Mesh(), Mesh()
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
            puff = 1 + 0.017 * sin(pi * u)
            if k in (6, 7):
                z -= 0.27 * sin(pi * u)
                r -= 0.14 * sin(pi * u)
            return polar(r * puff + lift, tau * (i + u) / count, z)

        for k in range(len(profile) - 1):
            color = [red, ivory, red, indigo][i % 4]
            if k in (0, 2, 6, 10, 15):
                color = ochre
            elif k in (1, 7, 8, 9):
                color = indigo
            for j in range(4):
                u, v = j / 4, (j + 1) / 4
                shade = 0.72 if j in (0, 3) else 1
                silk.face(
                    [cloth(u, k), cloth(v, k), cloth(v, k + 1), cloth(u, k + 1)],
                    tint(color, shade),
                )
        for j in range(4):
            u, v = j / 4, (j + 1) / 4
            # Gilt points on either side of the equatorial band.
            for k, tip in [(7, 8), (10, 9)]:
                silk.face(
                    [cloth(u, k, 0.024), cloth(v, k, 0.024), cloth(0.5, tip, 0.04)],
                    ochre,
                )
        # A gilt compass rose on every second panel.
        if i % 2 == 0:
            a = (i + 0.5) * tau / count
            pts = []
            for k in range(8):
                theta = k * pi / 4
                r = 0.27 if k % 2 == 0 else 0.079
                pts.append(
                    polar(3.42, a + r * cos(theta) / 3.4, 6.59 + 1.24 * r * sin(theta))
                )
            silk.face(pts, ivory)
            silk.beam(cloth(0, 5), polar(0.61, i * tau / count, 0.91), 0.027, ochre)
            silk.beam(
                cloth(0, 5), polar(0.61, (i + 2) * tau / count, 0.91), 0.019, indigo
            )
    silk.turn(
        0, 0, [(0, 0.41), (0.08, 0.52), (0.83, 0.65), (0.95, 0.62)], (0.37, 0.13, 0.055)
    )
    for h in [0.11, 0.48, 0.82, 0.96]:
        silk.turn(
            0, 0, [(h - 0.04, 0.56 + h * 0.14), (h + 0.04, 0.56 + h * 0.14)], ochre
        )
    silk.turn(0, 0, [(10, 0.69), (10.14, 0.33), (10.41, 0.024)], ochre)
    flame.turn(0, 0, [(0.98, 0.15), (1.46, 0.37), (2.19, 0.25)], amber)
    for i in range(8):
        x, y, _ = polar(0.73, tau * i / 8, 0)
        flame.turn(x, y, [(0.39, 0.012), (0.58, 0.107), (0.75, 0.06)], amber, 6)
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
    silk.finish("balloon", linen)
    flame.finish("burner", light)


def garden(mesh, x, radius, drop):
    """Broken basalt buttresses beneath a rim of moss and columnar trees."""

    def shard(x, y, z, r, depth, sides):
        prev = None
        base = [rand(0.78, 1.16) for _ in range(sides)]
        for h, w, shade in [
            (-1, 0.08, 0.32),
            (-0.61, 0.62, 0.55),
            (-0.21, 1, 0.92),
            (-0.05, 0.96, 1),
            (0, 0.84, 1.3),
        ]:
            ring = []
            for j, k in enumerate(base):
                dx, dy, dz = polar(
                    w * r * k, tau * j / sides, h * depth + rand(-0.18, 0.18)
                )
                ring.append(
                    mesh.point(
                        (x + dx + h * r * 0.33, y + dy, z + dz),
                        tint(slate, shade * rand(0.6, 1.45)),
                    )
                )
            if prev:
                mesh.bridge(prev, ring)
            prev = ring
        mesh.faces.append(tuple(prev))

    shard(x, 0, -0.16, radius, drop, 15)
    for i in range(21):
        a = i * tau / 21
        dx, y, z = polar(radius * rand(0.7, 0.93), a, rand(-1.36, -0.18))
        shard(x + dx, y, z, radius * rand(0.13, 0.33), drop * rand(0.28, 0.91), 6)
    mesh.turn(
        x,
        0,
        [
            (-1, radius * 0.68),
            (-0.4, radius),
            (-0.12, radius * 0.93),
            (0, radius * 0.72),
        ],
        (0.12, 0.29, 0.18),
        28,
    )
    for i in range(60):
        dx, y, _ = polar(radius * rand(0.65, 0.91), i * tau / 60, 0)
        h = rand(0.47, 1.42) * (2.65 if i % 4 == 0 and y > -0.36 * radius else 1)
        w = rand(0.27, 0.64)
        mesh.turn(
            x + dx,
            y,
            [(-rand(0.65, 2.6), 0.04), (-0.28, w), (0.42 * h, w * 0.95), (h, 0.04)],
            tint((0.048, 0.29, 0.19), rand(0.35, 1.25)),
            6,
        )


def lancets(glass, x, y, z, radius, height, n):
    for i in range(n):
        a = (i + 0.5) * tau / n
        w = min(0.23, radius * 0.81 / n * 2)
        poly = [(-w, 0), (w, 0), (w, 0.74 * height), (0, height), (-w, 0.74 * height)]
        dx, dy, _ = polar(radius * cos(pi / n) + 0.03, a, 0)
        glass.face(
            [(x + dx - u * sin(a), y + dy + u * cos(a), z + v) for u, v in poly],
            tint(amber, rand(0.33, 1)),
        )


def windmill():
    mill, glass, sails = Mesh(), Mesh(), Mesh()
    garden(mill, 0, 5.6, 11)
    mill.turn(0, 0, [(-0.6, 3.9), (0.12, 4.26), (0.38, 4.26), (0.55, 3.9)], slate, 24)
    mill.turn(
        0,
        0,
        [(0.54, 2.65), (1, 2.65), (1.1, 2.34), (3.4, 2.34), (3.7, 1.97), (8.8, 1.6)],
        chalk,
        16,
    )
    lancets(glass, 0, 0, 1.55, 2.34, 1.29, 16)
    lancets(glass, 0, 0, 5.42, 1.85, 1.06, 16)
    mill.turn(0, 0, [(3.1, 2.35), (3.57, 3.05), (3.73, 3.05)], indigo, 24)
    for h in [1.14, 3.73, 4.38, 8.19]:
        r = 2.39 if h < 2 else 1.74 if h > 8 else 3.07
        mill.turn(0, 0, [(h - 0.06, r), (h + 0.06, r)], ochre, 24)
    for i in range(24):
        x, y, _ = polar(2.97, tau * i / 24, 0)
        mill.turn(x, y, [(3.68, 0.06), (4.48, 0.05)], indigo, 5)
    mill.turn(
        0,
        0,
        [(8.5, 1.7), (8.78, 2.26), (9.17, 1.89), (10.47, 0.57), (11.8, 0.06)],
        teal,
        24,
    )
    mill.turn(0, 0, [(10.35, 0.69), (10.56, 0.64), (11.89, 0.09), (12.6, 0.012)], ochre)
    mill.beam((0, 0, 7.8), (0, -3.3, 7.8), 0.26, indigo, 10)
    mill.finish("mill", stone, project_uv=True)
    glass.finish("mill-windows", light)
    # The pivot stays at the local origin for rotation in the browser.
    sails.beam((0, 0.38, 0), (0, -0.48, 0), 0.46, ochre, 12)
    sails.beam((0, -0.47, 0), (0, -0.73, 0), 0.27, indigo, 12)
    for i in range(4):
        a = i * pi / 2

        def blade(u, r, a=a):
            return (u * cos(a) - r * sin(a), 0.16 * u, u * sin(a) + r * cos(a))

        sails.beam(blade(0, 0), blade(0, 6.95), 0.093, indigo)
        sails.beam(blade(1.12, 1.85), blade(1.12, 6.88), 0.048, indigo)
        for j in range(9):
            h = 1.94 + j * 0.61
            sails.beam(blade(-0.29, h), blade(1.28, h), 0.041, ochre)
            if j < 8:
                sails.face(
                    [
                        blade(0, h),
                        blade(1.12, h),
                        blade(1.12, h + 0.61),
                        blade(0, h + 0.61),
                    ],
                    red if j in (0, 6) else ivory,
                )
    sails.finish("sails", canvas)


def aqueduct():
    span, glass = Mesh(), Mesh()
    for x in (-13.5, 13.5):
        garden(span, x, 4.4, rand(9, 14))
        # Paired waystations with smaller lookout turrets.
        for j, (dx, y, radius) in enumerate(
            [(0, 0, 1.8), (-1.97, 1.5, 0.78), (1.9, 1.75, 0.65)]
        ):
            h = rand(6, 9) if j == 0 else rand(2, 5)
            cx = x + dx
            span.turn(
                cx,
                y,
                [
                    (-0.56, 1.34 * radius),
                    (0.7, 1.15 * radius),
                    (1, radius),
                    (h - 0.62, radius),
                    (h - 0.45, 1.19 * radius),
                    (h, 1.19 * radius),
                ],
                chalk,
                10,
            )
            for z, w in [(h * 0.41, 1.045), (h - 0.49, 1.205)]:
                span.turn(
                    cx, y, [(z - 0.069, radius * w), (z + 0.069, radius * w)], ochre, 10
                )
            lancets(glass, cx, y, h * 0.48, radius, h * 0.29, 10)
            span.turn(
                cx,
                y,
                [
                    (h - 0.12, 1.34 * radius),
                    (h + 0.24, radius),
                    (h + 2 * radius, 0.19 * radius),
                ],
                indigo,
                10,
            )
            span.turn(
                cx,
                y,
                [(h + 1.91 * radius, 0.25 * radius), (h + 2.85 * radius, 0.02)],
                ochre,
                8,
            )
    # Three open, voussoired arches and a cornice seen from either bank.
    for x in (-7, 0, 7):

        def section(i, side, top, x=x):
            a = i * pi / 20
            return (x + 3.5 * cos(a), side * 0.95, 1.89 if top else -2.6 + 3.7 * sin(a))

        for i in range(20):
            span.face(
                [
                    section(i, -1, False),
                    section(i + 1, -1, False),
                    section(i + 1, 1, False),
                    section(i, 1, False),
                ],
                slate,
            )
            for side in (-1, 1):
                points = [
                    section(i, side, False),
                    section(i, side, True),
                    section(i + 1, side, True),
                    section(i + 1, side, False),
                ]
                span.face(
                    points if side < 0 else points[::-1], tint(chalk, rand(0.55, 0.86))
                )
        for side in (-1, 1):
            span.arc(x, side * 0.97, -2.6, 3.57, 0.13, ivory, 0, pi, 28)
    for x in (-10.5, -3.5, 3.5, 10.5):
        span.turn(
            x,
            0,
            [(-3.99, 0.06), (-2.75, 1.18), (-2.44, 1.27), (-2.25, 1.14), (1.9, 1.04)],
            slate,
            8,
        )
        for y in (-0.96, 0.96):
            span.turn(x, y, [(1.8, 0.32), (2.9, 0.15), (3.14, 0.26)], indigo, 6)
            glass.turn(x, y, [(3.13, 0.21), (3.51, 0.25), (3.88, 0.025)], amber, 6)
    for y in (-0.96, 0.96):
        for h in (1.87, 2.43):
            span.beam((-13.5, y, h), (13.5, y, h), 0.11, ochre)
        for x in range(-12, 13):
            span.beam((x, y, 1.89), (x, y, 2.43), 0.062, slate, 4)
    span.face([(-13, -1, 1.88), (13, -1, 1.88), (13, 1, 1.88), (-13, 1, 1.88)], slate)
    span.finish("aqueduct", stone, project_uv=True)
    glass.finish("beacons", light)


balloon()
windmill()
aqueduct()
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/assets/sky-landmarks.glb"),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
)

# Assemble the local parts in an editable studio after the runtime export.
scene = bpy.context.scene
for obj in scene.objects:
    if obj.name in ("mill", "mill-windows", "sails"):
        obj.location.x = -24
    if obj.name == "sails":
        obj.location.yz = (-3.4, 7.8)
        obj.rotation_euler.y = 0.55
    if obj.name in ("balloon", "burner"):
        obj.location = (23, 0, 1.5)
        obj.scale *= 1.32
for mat in (linen, canvas, stone, light):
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
