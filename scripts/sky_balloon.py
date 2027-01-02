"""Open basket, suspension fittings and lamps for the gallery balloon (Z up)."""
from math import cos, sin, tau
from random import Random

from sky_masonry import BRONZE, IRON, polar
from sky_mesh import Mesh, tint


def hoop(mesh, profile, color, count=40):
    """Roll a band around the opening, leaving the centre hollow."""
    prev = None
    for z, radius, light in profile:
        ring = [mesh.point(polar(radius, tau*i/count, z), tint(color, light)) for i in range(count)]
        if prev:
            mesh.bridge(prev, ring)
        prev = ring


def gondola(willow, metal, light):
    cane, fittings, flame = Mesh(), Mesh(), Mesh()
    rand = Random(691).uniform
    leather = (0.10, 0.041, 0.024)
    oak = (0.183, 0.073, 0.029)
    reed = (0.373, 0.169, 0.059)

    # Skids and a slatted floor are visible as the balloon passes overhead.
    cane.turn(0, 0, [(0.034, 0.485), (0.066, 0.531), (0.12, 0.531)], oak, 40)
    for i in range(-5, 6):
        y = i*0.088
        x = (0.497**2 - (abs(y)+0.029)**2)**0.5
        cane.beam((-x, y, 0.05), (x, y, 0.05), 0.054, tint(oak, rand(0.65, 1.38)), 4)
    for sign in (-1, 1):
        x = sign*0.25
        cane.beam((x, -0.427, 0.003), (x, 0.427, 0.003), 0.043, leather, 6)
        for y in (-0.35, 0, 0.35):
            fittings.turn(x, y, [(-0.043, 0.015), (-0.03, 0.021)], BRONZE, 6)

    # Each course passes alternately in front of and behind the uprights.
    # Darken the reed at the crossings and where the next course bears on it.
    stakes = 32
    for i in range(stakes):
        a = tau*i/stakes
        cane.beam(polar(0.512, a, 0.073), polar(0.628, a, 0.91), 0.019, tint(reed, 0.84), 5)
    for row in range(20):
        z = 0.077 + row*0.04
        tone = tint(reed, rand(0.69, 1.18))
        prev = None
        for dz, lip, shade in [(0, 0, 0.39), (0.019, 0.008, 1), (0.041, 0, 0.62)]:
            ring = []
            for j in range(stakes*2):
                weave = cos(tau*j/4)*(-1 if row % 2 else 1)
                r = 0.515 + 0.143*(z+dz) + 0.018*weave + lip
                ring.append(cane.point(polar(r, tau*j/(stakes*2), z+dz),
                                       tint(tone, shade*(1+0.31*weave))))
            if prev:
                cane.bridge(prev, ring)
            prev = ring
    # An inner liner, bound rim and leather bands carry the load ropes.
    hoop(cane, [(0.91, 0.605, 0.76), (0.12, 0.474, 0.19)], leather)
    for z, r, h in [(0.068, 0.56, 0.061), (0.39, 0.607, 0.025), (0.88, 0.683, 0.054)]:
        hoop(cane, [(z-h, r-0.04, 0.6), (z-h*0.7, r, 0.82), (z+h*0.67, r, 1.29),
                    (z+h, r-0.027, 1.88), (z+h, r-0.089, 1.2), (z-h, r-0.089, 0.38)], leather)
    for i in range(12):
        a = tau*i/12
        cane.beam(polar(0.544, a, 0.056), polar(0.672, a, 0.896), 0.032, leather, 6)
        x, y, _ = polar(0.641, a, 0)
        fittings.turn(x, y, [(0.88, 0.047), (0.942, 0.05), (0.961, 0.029)], BRONZE, 8)
        for z in (0.14, 0.75):
            fittings.beam(polar(0.568+z*0.15, a, z), polar(0.577+z*0.15, a, z), 0.016, BRONZE, 8)

    # Four little oil lamps are held away from the willow by hooked brackets.
    for i in range(4):
        a = tau*(i+0.5)/4
        x, y, _ = polar(0.761, a, 0)
        fittings.beam(polar(0.636, a, 0.897), (x, y, 0.866), 0.018, BRONZE)
        fittings.turn(x, y, [(0.448, 0.025), (0.49, 0.094), (0.519, 0.086)], IRON)
        fittings.turn(x, y, [(0.716, 0.083), (0.738, 0.11), (0.771, 0.055),
                              (0.815, 0.034), (0.866, 0.016)], BRONZE)
        for j in range(4):
            dx, dy, _ = polar(0.088, tau*j/4+a, 0)
            fittings.beam((x+dx, y+dy, 0.503), (x+dx, y+dy, 0.735), 0.008, IRON, 4)
        start = len(flame.points)
        flame.turn(x, y, [(0.51, 0.063), (0.57, 0.085), (0.625, 0.085),
                          (0.686, 0.067), (0.732, 0.058)], reed, 12)
        for j in range(start, len(flame.points)):
            heat = max(0, 1-abs(flame.points[j][2]-0.61)*9)
            flame.colors[j] = (0.39+0.61*heat, 0.081+0.61*heat, 0.018+0.27*heat**2, 1)

    # Steel uprights carry the burner on a square yoke under the throat.
    corners = [polar(0.47, tau*i/4, 1.44) for i in range(4)]
    for i, p in enumerate(corners):
        fittings.beam(polar(0.595, tau*i/4, 0.873), p, 0.026, IRON)
        fittings.beam(corners[i-1], p, 0.025, BRONZE)
        fittings.beam(p, (0, 0, 1.42), 0.019, IRON)
    fittings.turn(0, 0, [(1.246, 0.086), (1.3, 0.135), (1.412, 0.147),
                          (1.45, 0.125), (1.524, 0.129)], IRON, 20)
    for i in range(4):
        z = 1.335+i*0.049
        hoop(fittings, [(z, 0.143, 0.37), (z+0.012, 0.169, 0.85),
                        (z+0.029, 0.165, 1.4), (z+0.035, 0.122, 1)], BRONZE, 20)

    # The flared jet starts blue at the nozzle. The hot core is recessed
    # behind the uneven amber tongues licking into the envelope.
    prev = None
    for h, r, color in [(0, 0.115, (0.094, 0.23, 0.87)), (0.09, 0.148, (0.46, 0.65, 1)),
                        (0.206, 0.17, (1, 0.92, 0.53)), (0.482, 0.21, (1, 0.47, 0.08)),
                        (0.74, 0.15, (0.61, 0.118, 0.024)), (1.17, 0.008, (0.46, 0.07, 0.018))]:
        ring = []
        for j in range(24):
            a = tau*j/24
            f = 0.5+0.5*cos(7*a+1.3*h)
            ring.append(flame.point(polar(r*(1+0.27*f), a, 1.51+h*(0.85+0.4*f)),
                                    tint(color, 0.75+0.4*f)))
        if prev:
            flame.bridge(prev, ring)
        prev = ring

    cane.finish("basket", willow, smooth=True, project_uv=True, tile=0.44)
    fittings.finish("basket-metal", metal, project_uv=True, tile=0.56)
    flame.finish("burner", light)
