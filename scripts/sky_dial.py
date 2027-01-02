"""Star dial and the smaller compass jewel above the observatory."""
from math import cos, pi, sin, tau

from mathutils import Vector
from sky_mesh import Mesh, tint
from sky_masonry import BRONZE, COPPER, IRON, SLATE, Building

HUB = 7.2
CENTRE = Vector((0, 0, HUB))
FRONT = Vector((0, -1, 0))
GILT = (0.79, 0.481, 0.162)


def radial(a):
    return Vector((cos(a), 0, sin(a)))


def compass(mount, crystal, centre, scale):
    """Eight cut rays under a raised jewel. Mirror the setting on both sides."""
    for i in range(8):
        a = tau*i/8
        out, side = radial(a), radial(a+pi/2)
        length = (1.36 if i % 2 else 2.58 if i % 4 else 2.18)*scale
        width = (0.164 if i % 2 else 0.302)*scale
        for facing in (1, -1):
            front = FRONT*facing
            prev = None
            for d, w, light in [(0.35*scale, 1, 0.81), (0.39*length, 0.74, 1.19),
                                (0.82*length, 0.18, 0.69), (length, 0.008, 0.28)]:
                p = centre + out*d
                rim = side*(w*width*facing)
                facet = [crystal.point(p-rim, tint((0.38, 0.097, 0.023), light)),
                         crystal.point(p+front*w*width*1.52, tint((0.93, 0.71, 0.32), light)),
                         crystal.point(p+rim, tint((0.69, 0.28, 0.056), light))]
                if prev:
                    for j in range(2):
                        crystal.faces.append((prev[j], facet[j], facet[j+1], prev[j+1]))
                prev = facet
            mount.beam(centre+out*0.41*scale+side*width*facing, centre+out*length,
                       0.021*scale, BRONZE, 5)
    mount.beam(centre-FRONT*0.36*scale, centre+FRONT*0.36*scale, 0.595*scale, GILT, 24)
    for facing in (1, -1):
        prev = None
        for r, d, c in [(0.528, 0.353, (0.26, 0.076, 0.031)), (0.47, 0.46, (1, 0.46, 0.09)),
                        (0.245, 0.62, (1, 0.83, 0.52)), (0.004, 0.69, (1, 1, 1))]:
            ring = []
            for j in range(16):
                p = centre + (radial(tau*j*facing/16)*r + FRONT*d*facing)*scale
                ring.append(crystal.point(p, tint(c, 1 if j % 2 else 0.72)))
            if prev:
                crystal.bridge(prev, ring)
            prev = ring
        crystal.faces.append(tuple(prev))


def band(mesh, centre, radius, width, depth, color, count=96):
    """Hollow rolled brass band, with bright edges either side of a recessed face."""
    profile = [(-1, -0.8, 0.58), (-0.84, -1, 1.5), (0.84, -1, 0.83), (1, -0.8, 1.53),
               (1, 0.8, 0.72), (0.84, 1, 1.54), (-0.84, 1, 0.76), (-1, 0.8, 1.4)]
    prev = None
    for dr, dz, shade in profile + profile[:1]:
        row = [mesh.point(centre + radial(i*tau/count)*(radius+dr*width) + FRONT*dz*depth,
                          tint(color, shade)) for i in range(count)]
        if prev:
            mesh.bridge(prev, row)
        prev = row


def star_dial(stone, brass, light):
    # A vaulted stone drum supports the meridian. The central bearing
    # passes through the drum cap at the lowest point of the outer ring.
    drum = Building(612)
    mount, crystal = drum.metal, drum.glass
    drum.courses(0, 0, 4.82, -0.83, 0.54, 32, 3, SLATE)
    drum.cornice(0, 0, 4.86, 0.56, 48)
    drum.arcade(0, 0, 3.84, 0.62, 1.65, 24, wide=True)
    drum.cornice(0, 0, 3.9, 1.63, 48)
    drum.wall.turn(0, 0, [(1.69, 2.96), (1.84, 2.96), (1.9, 2.82)], SLATE, 48)
    mount.turn(0, 0, [(1.88, 1.86), (1.97, 1.86), (2.01, 1.59),
                     (2.27, 1.39), (2.34, 1.52), (2.42, 1.44)], BRONZE, 32)
    band(mount, CENTRE, 4.99, 0.179, 0.129, BRONZE)
    band(mount, CENTRE, 4.52, 0.063, 0.12, GILT)
    for i in range(60):
        a = i*tau/60
        out = radial(a)
        hour = i % 5 == 0
        bearing = CENTRE+out*4.98
        mount.beam(bearing-out*(0.69 if hour else 0.49), bearing-out*0.11,
                   0.054 if hour else 0.024, GILT, 6)
        if hour:
            mount.beam(bearing-FRONT*0.181, bearing+FRONT*0.181, 0.16, IRON, 10)
            crystal.beam(bearing-FRONT*0.19, bearing+FRONT*0.19, 0.089, (0.91, 0.54, 0.17), 8)
    # The wheel rotates about its own X axis at the centre of the fixed dial.
    wheel = Mesh()
    origin = Vector()
    band(wheel, origin, 3.87, 0.095, 0.078, COPPER)
    band(wheel, origin, 3.62, 0.038, 0.06, GILT)
    for i in range(24):
        out = radial(i*tau/24)
        wheel.beam(out*3.62, out*3.89, 0.037, BRONZE, 5)
        if i % 6 == 3:
            point = out*3.75
            wheel.beam(point-FRONT*0.112, point+FRONT*0.112, 0.225, BRONZE, 16)
            wheel.beam(point-FRONT*0.145, point+FRONT*0.145, 0.144, GILT, 12)
    for sign in (-1, 1):
        axis = Vector((sign, 0, 0))
        mount.beam(CENTRE+axis*3.54, CENTRE+axis*5.32, 0.086, BRONZE, 12)
        for x, r in [(4.18, 0.181), (4.47, 0.139), (5.29, 0.17)]:
            mount.beam(CENTRE+axis*(x-0.078), CENTRE+axis*(x+0.078), r, GILT, 12)
    compass(mount, crystal, CENTRE, 1)
    drum.wall.finish("orbit-stone", stone, project_uv=True, tile=1.6)
    mount.finish("orbit", brass, project_uv=True, tile=0.56)
    wheel.finish("orbit-wheel", brass, project_uv=True, tile=0.56)
    crystal.finish("orbit-star", light)
