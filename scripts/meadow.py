"""Meter-scale sedges and harebells. Both detail levels use the same seeded layout."""
from math import cos, sin, tau
from random import Random

from mathutils import Vector
from sky_mesh import Mesh, tint

UP = Vector((0, 0, 1))


def radial(a):
    return Vector((cos(a), sin(a), 0))


def blade(mesh, base, az, height, spread, width, twist, color, broad=False, *, far):
    """Twist about the midrib as the leaf bends out under its own weight."""
    out = radial(az)
    prev = []
    steps = [0, 0.22, 0.42, 0.59, 0.75, 0.89, 1] if broad else [0, 0.29, 0.54, 0.74, 0.89, 1]
    if far:
        steps = [0, 0.53, 1]
        broad = False
    for t in steps:
        center = base + UP * (height * t - spread * 0.84 * t**3) + out * spread * t**1.7
        tangent = (UP * (height - spread * 2.52 * t*t) + out * (1.7 * spread * t**0.7)).normalized()
        side = UP.cross(out)
        side = side * cos(twist * t) + tangent.cross(side) * sin(twist * t)
        w = width * (0.36 + sin(t * 3.4) * 0.69 if broad else 1 - 0.84 * t**1.5)
        c = tint(color, 0.23 + 1.05 * t)
        if t == 1:
            tip = mesh.point(center, c)
            for i in range(1, len(prev)):
                mesh.faces.append((prev[i-1], prev[i], tip))
            break
        row = [mesh.point(center - side * w, c)]
        if broad:
            row.append(mesh.point(center + tangent.cross(side) * w * 0.31, tint(c, 1.49)))
        row.append(mesh.point(center + side * w, tint(c, 0.72)))
        for i in range(1, len(prev)):
            mesh.faces.append((prev[i-1], prev[i], row[i], row[i-1]))
        prev = row


def bell(mesh, base, az, tilt, size, color, bud, far):
    """A veined corolla flares into five recurved lobes around the style."""
    axis = (radial(az) * cos(tilt) + UP * sin(tilt))
    side = UP.cross(radial(az))
    across = axis.cross(side)
    prev = None
    sections = 10 if bud else 20
    profile = [(0, 0.12, 0.32), (0.19, 0.40, 0.51), (0.46, 0.48, 0.75),
               (0.73, 0.53, 0.99), (0.92, 0.58, 1.19), (1, 0.61, 1.42)]
    if far:
        # Keep all five lobes and their notches at the rim. The narrow
        # throat needs just one point and a pentagon below that rim.
        throat = mesh.point(base, tint(color, 0.32))
        profile = [profile[2], profile[5]]
    for t, width, shade in profile:
        if far:
            sections = 5 if t < 1 or bud else 10
        ring = []
        for i in range(sections):
            a = i * tau / sections
            vein = 0.5 + 0.5 * cos(5 * a)
            lobe = (1 - vein) * (0.86 + 0.14*sin(a - az)) * t**5
            r = width + 0.19 * lobe - 0.029 * vein
            if bud:
                r = width * (0.69 - 0.68 * t**3)
            p = base + size * (axis * (t + 0.163 * lobe + 0.033 * t * sin(a*3 + az)) +
                               (side * cos(a) + across * sin(a)) * r)
            ring.append(mesh.point(p, tint(color, shade * (0.69 + 0.31 * vein))))
        if far and not prev:
            for i in range(5):
                mesh.faces.append((throat, ring[i], ring[i-1]))
        elif far and not bud:
            for i in range(5):
                a, b = prev[i-1], prev[i]
                left, tip, right = ring[2*i-2], ring[2*i-1], ring[2*i]
                mesh.faces.extend([(a, b, tip), (a, tip, left), (b, right, tip)])
        elif prev:
            mesh.bridge(prev, ring)
        else:
            mesh.faces.append(tuple(reversed(ring)))
        prev = ring
    if not bud and not far:
        pollen = base + axis * size * 1.08
        mesh.beam(base, pollen, 0.0015, (0.79, 0.52, 0.25), 4)
        for j in range(3):
            offset = side * cos(tau*j/3) + across * sin(tau*j/3)
            mesh.beam(pollen, pollen + (offset + axis) * 0.004, 0.0016, (1, 0.77, 0.33), 3)


def groundcover(leaves, *, far):
    """Low rosettes with a folded midrib and lighter new growth."""
    rand = Random(3928).uniform
    patch = Mesh()
    for i in range(18):
        root = Vector((rand(-0.18, 0.18), rand(-0.62, 0.62), -0.042))
        size = rand(0.084, 0.16)
        green = (rand(0.039, 0.11), rand(0.11, 0.213), rand(0.028, 0.077))
        for j in range(5):
            out = radial(i + j*2.4)
            side = UP.cross(out)
            length = size * rand(0.69, 1.12)
            tip = root + out*length*(1-j*0.12) + UP*length*(0.49+j*0.132)
            width = length*rand(0.118, 0.217)
            lean = side*rand(-0.1, 0.1) + UP*rand(0.15, 0.28)
            twist = rand(-0.91, 0.91)
            color = tint(green, rand(0.58, 1.16)+j*0.067)
            base = patch.point(root, tint(color, 0.09))
            prev = None
            rows = [(0.62, 1)] if far else [(0.36, 0.44), (0.63, 1), (0.86, 0.67)]
            for t, w in rows:
                centre = root.lerp(tip, t) + lean * (4*t*(1-t)*length)
                wing = (side*cos(t*twist) + UP*sin(t*twist)) * (w*width)
                c = tint(color, t**0.7)
                left = patch.point(centre-wing, tint(c, 0.77))
                right = patch.point(centre+wing, c)
                if far:
                    # One diamond follows the same contour without the crease.
                    end = patch.point(tip, tint(color, 1.25))
                    patch.faces.extend([(base, left, right), (left, end, right)])
                    continue
                vein = patch.point(centre-UP*width*0.25, tint(c, 1.54))
                if prev:
                    a, b, v = prev
                    patch.faces.extend([(a, left, vein, v), (v, vein, right, b)])
                else:
                    patch.faces.extend([(base, left, vein), (base, vein, right)])
                prev = left, right, vein
            if not far:
                end = patch.point(tip, tint(color, 1.25))
                patch.faces.extend([(left, end, vein), (vein, end, right)])
            patch.bend(root, 0.084, length)
    prefix = "far-" if far else ""
    patch.finish(prefix+"groundcover-0", leaves, smooth=True, project_uv=True, tile=0.3)


def meadow(variant, leaves, flowers, *, far):
    rng = Random(1864 + variant)
    rand = rng.uniform
    patch, petals = Mesh(), Mesh()
    # Young blades in the centre of each tussock stand more upright.
    for i in range(25):
        root = Vector((rand(-0.2, 0.2), rand(-0.66, 0.66), -0.072))
        green = rng.choice([(0.064, 0.20, 0.052), (0.14, 0.24, 0.069),
                            (0.045, 0.18, 0.124), (0.20, 0.27, 0.085)])
        height = rand(0.32, 0.66)
        for j in range(10):
            a = j * 2.4 + i
            spread = height * (0.06 + j * rand(0.035, 0.077))
            foot = root + radial(a) * (0.005 * j)
            blade(patch, foot, a, height * rand(0.78, 1.21),
                  spread, rand(0.005, 0.014), rand(-1.4, 1.4), tint(green, rand(0.6, 1.33)), far=far)
            patch.bend(foot, 0.32 + 0.055*sin(a), height)
        for j in range(3):
            blade(patch, root, i+j*2.1, height * rand(0.71, 1.22), rand(0.11, 0.25),
                  rand(0.013, 0.026), rand(-0.87, 0.87), tint(green, 0.81), True, far=far)
            patch.bend(root, 0.24, height)
        if i % 4 == 1:
            tip = root + radial(i) * 0.18 + UP * (height + 0.12)
            patch.beam(root, tip, 0.002, green, 3)
            end = tip + UP * 0.086 + radial(i) * 0.049
            patch.beam(tip, end, 0.0012, green, 3)
            for k in range(8):
                p = tip.lerp(end, k / 8)
                u = radial(2.4*k)
                q = p + u * 0.009 + (end-tip)*0.24
                w = UP.cross(u)*0.0027
                patch.face([p, q - w, p.lerp(q, 1.64), q + w],
                           tint((0.48, 0.37, 0.14), rand(0.7, 1.5)))
            patch.bend(root, 0.27, height+0.12)

    for i in range(9):
        root = Vector((rand(-0.19, 0.19), rand(-0.64, 0.64), -0.056))
        height = rand(0.48, 0.94)
        lean = radial(rand(0, tau)) * rand(0.046, 0.26)
        stem = (0.068, 0.185, 0.044)
        color = rng.choice([(0.23, 0.105, 0.57), (0.41, 0.20, 0.62),
                            (0.25, 0.26, 0.70), (0.78, 0.69, 0.72)])
        prev = root
        flex = 0.13 + 0.09*height
        for j in range(1, 11):
            t = j / 10
            a = i + j * 2.4
            p = root + lean * t**2.6 + UP * (height * t)
            # The stem ends join other geometry. Omit the hidden caps in the distance.
            petals.beam(prev, p, 0.0049 - t * 0.0028, stem, 3 if far else 4, caps=not far)
            prev = p
            if j < 5:
                blade(petals, p, a, 0.21 - 0.025*j, 0.105, rand(0.017, 0.029),
                      rand(-0.83, 0.83), tint(stem, 1.32), True, far=far)
            petals.bend(root, flex, height)
            if j < 5:
                continue
            tilt = rand(-1.19, -0.29) + (1.62 if j == 10 else 0)
            base = p + (0.072 - 0.046 * t) * radial(a) + UP * 0.021
            elbow = base - radial(a) * 0.016 - UP * (0.012 * sin(tilt))
            if far:
                petals.beam(p, base, 0.002, stem, 3, caps=False)
            else:
                petals.beam(p, elbow, 0.0021, stem, 3)
                petals.beam(elbow, base, 0.002, stem, 3)
            size = rand(0.043, 0.059) * (1.58 - 0.9*t)
            bell(petals, base, a, tilt, size, color, j == 10, far)
            petals.bend(root, flex*t)
    prefix = "far-" if far else ""
    patch.finish(f"{prefix}foliage-{variant}", leaves, smooth=True, project_uv=True, tile=0.37)
    petals.finish(f"{prefix}petals-{variant}", flowers, smooth=True, project_uv=True, tile=0.37)
