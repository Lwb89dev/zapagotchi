"""Build, pose and render the Zapagotchi character without a .blend source."""
import argparse
import json
import math
import random
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Quaternion, Vector

TAU = math.tau
SIDES = ("near", "far")
C = {
    "body": "702390", "belly": "4c1a73", "neck": "8028a1", "chin": "9a3bb5",
    "head": "8b27ae", "temple": "63188c", "wing": "411563", "lash": "2d183e",
    "feather": "752592", "featherLight": "9444a6", "featherDark": "542178",
    "ivory": "f6decc", "lavender": "c4a6d6", "bone": "a481b0",
    "beak": "ef9c3e", "beakShade": "ce5a26", "feet": "de7e38", "toe": "f3aa52",
    "iris": "542d73", "pupil": "1c102e", "spark": "fff4d9", "nostril": "773944",
}
AXIS_Y = Vector((0, 1, 0))
AXIS_X = Vector((1, 0, 0))
AXIS_Z = Vector((0, 0, 1))


def vector(value):
    return Vector(value)


def linear(code):
    rgb = [int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb)


def material(name, color):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*linear(color), 1)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = item.diffuse_color
    shader.inputs["Roughness"].default_value = .86 if name != "pupil" else .5
    shader.inputs["Specular IOR Level"].default_value = .03 if name in ("pupil", "iris", "lash") else .19
    if name == "spark":
        shader.inputs["Emission Color"].default_value = item.diffuse_color
        shader.inputs["Emission Strength"].default_value = .46
    return item


class Geometry:
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.shades = []
        self.binding = []

    def loft(self, rings, shade, binding):
        base = len(self.vertices)
        size = len(rings[0])
        for index, ring in enumerate(rings):
            self.vertices.extend(ring)
            self.binding.extend([binding(index)] * size)
        for row in range(len(rings) - 1):
            start = base + row * size
            indices = [shade(row, i) if callable(shade) else shade for i in range(size)]
            for i in range(size):
                a = start + i
                b = start + (i + 1) % size
                self.faces.append((a, b, b + size, a + size))
                self.shades.append(indices[i])
        end = base + (len(rings) - 1) * size
        self.faces.extend([tuple(reversed(range(base, base + size))), tuple(range(end, end + size))])
        self.shades.extend([indices[0]] * 2)

    def hull(self, profiles, shade, bone, sides=32, roughness=0):
        rings = []
        for index, (x, y, z, width, height) in enumerate(profiles):
            rings.append([
                (x, y + width * math.cos(a), z + height * math.sin(a) *
                 (1 + roughness * math.sin(a * 5 + index * .54)))
                for a in (i * TAU / sides for i in range(sides))
            ])
        self.loft(rings, shade, lambda _: {bone: 1})

    def tube(self, nodes, shade, bindings, sides=18):
        rings = []
        for i, (center, width, thick) in enumerate(nodes):
            center = vector(center)
            direction = vector(nodes[min(i + 1, len(nodes) - 1)][0]) - vector(nodes[max(0, i - 1)][0])
            direction.normalize()
            across = AXIS_Y - direction * AXIS_Y.dot(direction)
            if across.length < .01:
                across = AXIS_X - direction * AXIS_X.dot(direction)
            across.normalize()
            radial = direction.cross(across).normalized()
            rings.append([center + across * (width * math.cos(j * TAU / sides))
                          + radial * (thick * math.sin(j * TAU / sides)) for j in range(sides)])
        self.loft(rings, shade, lambda index: bindings(index) if callable(bindings) else {bindings: 1})

    def feather(self, root, tip, width, orient, shade, bone, bend=.065, side_curve=.055, barb=.11):
        root, tip, surface = vector(root), vector(tip), vector(orient).normalized()
        direction = (tip - root).normalized()
        across = surface.cross(direction).normalized()
        surface = direction.cross(across)
        rings = []
        for row in range(13):
            t = row / 12
            arch = math.sin(math.pi * t)
            center = root.lerp(tip, t) + (surface * bend + across * side_curve) * arch
            profile = width * (.035 + arch ** .72 * (.63 + t * .45))
            rings.append([
                center + across * (math.cos(j * TAU / 16) * profile *
                                   (1 + barb * math.sin(row * 3.2 + j * .45))) +
                surface * (math.sin(j * TAU / 16) * profile * .33)
                for j in range(16)
            ])
        self.loft(rings, shade, lambda _: {bone: 1})

    def lens(self, center, direction, width, height, depth, shade, bone):
        center, normal = vector(center), vector(direction).normalized()
        across = AXIS_Z.cross(normal).normalized()
        up = normal.cross(across)
        rings = []
        for row in range(11):
            a = (row + .02) * math.pi / 10.04
            rings.append([
                center + normal * (math.cos(a) * depth) +
                (across * (math.cos(j * TAU / 24) * width) +
                 up * (math.sin(j * TAU / 24) * height)) * math.sin(a)
                for j in range(24)
            ])
        self.loft(rings, shade, lambda _: {bone: 1})

    def make(self, rig, palette):
        mesh = bpy.data.meshes.new("Feather clusters and continuous skin")
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new("Zapagotchi", mesh)
        bpy.context.collection.objects.link(obj)
        for entry in palette.values():
            mesh.materials.append(entry)
        indices = {name: i for i, name in enumerate(palette)}
        for face, shade in zip(mesh.polygons, self.shades):
            face.use_smooth = True
            face.material_index = indices[shade]
        groups = {bone.name: obj.vertex_groups.new(name=bone.name) for bone in rig.data.bones}
        for index, weights in enumerate(self.binding):
            for bone, weight in weights.items():
                if weight > 0:
                    groups[bone].add([index], weight, 'REPLACE')
        deform = obj.modifiers.new("Continuous rig skin", 'ARMATURE')
        deform.object = rig
        deform.use_deform_preserve_volume = True
        # Recalculate outward normals for lofts including the eye's polar lenses.
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        obj.select_set(False)


NECK = [
    ((.32, 0, 1.24), .26, .27), ((.47, 0, 1.42), .204, .23),
    ((.61, 0, 1.61), .15, .17), ((.63, 0, 1.79), .12, .136),
    ((.59, 0, 1.97), .104, .114), ((.56, 0, 2.14), .109, .114),
    ((.60, 0, 2.31), .13, .13), ((.69, 0, 2.43), .147, .152),
]
NECK_BONES = ["body", "body", "neck-low", "neck-low", "neck-mid", "neck-mid", "neck-upper", "head"]


def leg_points(side):
    sign = -1 if side == "near" else 1
    return [vector(p) for p in ((-.24, sign * .25, 1.16), (-.36 + sign * .050, sign * .275, .63),
                                (-.23 + sign * .12, sign * .285, .13), (-.04 + sign * .12, sign * .29, .066))]


def create_rig():
    defs = {
        "root": ((0, 0, 0), (0, 0, .34), None),
        "body": ((-.30, 0, 1.13), (.35, 0, 1.31), "root"),
        "neck-low": (NECK[1][0], NECK[3][0], "body"),
        "neck-mid": (NECK[3][0], NECK[5][0], "neck-low"),
        "neck-upper": (NECK[5][0], NECK[7][0], "neck-mid"),
        "head": (NECK[7][0], (1.04, 0, 2.55), "neck-upper"),
        "jaw": ((.80, 0, 2.39), (1.19, 0, 2.40), "head"),
        "crest": ((.58, 0, 2.68), (.40, 0, 2.99), "head"),
        "tail": ((-.68, 0, 1.24), (-1.18, 0, 1.63), "body"),
    }
    for side in SIDES:
        sign = -1 if side == "near" else 1
        h, k, foot, toe = leg_points(side)
        defs.update({
            f"thigh-{side}": (h, k, "body"),
            f"shin-{side}": (k, foot, f"thigh-{side}"),
            f"foot-{side}": (foot, toe, f"shin-{side}"),
            f"toe-{side}": (toe, toe + vector((.15, 0, 0)), f"foot-{side}"),
            f"wing-{side}": ((.13, .34 * sign, 1.30), (-.59, .57 * sign, 1.20), "body"),
            f"eye-{side}": ((.78, sign * .237, 2.56), (.78, sign * .34, 2.56), "head"),
        })
    armature = bpy.data.armatures.new("ZAE skeletal rig")
    rig = bpy.data.objects.new("Zapagotchi rig", armature)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail, parent) in defs.items():
        bone = armature.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.select_set(False)
    return rig


def build_mesh(rig, seed, feather_density):
    art = Geometry()
    randomizer = random.Random(seed)
    art.hull(
        [(-.92, 0, 1.19, .016, .046), (-.84, 0, 1.20, .22, .23),
         (-.68, 0, 1.18, .385, .348), (-.48, 0, 1.17, .476, .407),
         (-.21, 0, 1.19, .492, .42), (.07, 0, 1.22, .432, .391),
         (.29, 0, 1.274, .331, .32), (.46, 0, 1.32, .218, .225),
         (.57, 0, 1.36, .035, .080)],
        lambda _, j: "belly" if 19 < j < 30 else "body", "body", roughness=.035)
    art.tube(NECK, lambda _, j: "chin" if 11 <= j <= 15 else "neck",
             lambda i: {NECK_BONES[i]: 1} if i == 0 or NECK_BONES[i - 1] == NECK_BONES[i]
             else {NECK_BONES[i]: .7, NECK_BONES[i - 1]: .3}, sides=28)

    art.hull(
        [(.31, 0, 2.49, .019, .039), (.365, 0, 2.526, .134, .158),
         (.48, 0, 2.551, .224, .228), (.60, 0, 2.567, .264, .245),
         (.74, 0, 2.557, .253, .214), (.87, 0, 2.521, .201, .156),
         (.961, 0, 2.464, .129, .096), (.995, 0, 2.459, .071, .038)],
        lambda _, j: "temple" if 19 < j < 26 else "head", "head")
    art.hull([(.82, 0, 2.439, .102, .04), (.934, 0, 2.461, .168, .084),
              (1.045, 0, 2.428, .137, .061), (1.154, 0, 2.410, .094, .041),
              (1.193, 0, 2.395, .051, .025), (1.213, 0, 2.389, .009, .006)],
             lambda _, j: "beakShade" if 17 <= j <= 30 else "beak", "head")
    art.hull([(.853, 0, 2.406, .08, .008), (.942, 0, 2.399, .139, .021),
              (1.057, 0, 2.386, .107, .022), (1.166, 0, 2.384, .05, .01),
              (1.198, 0, 2.387, .007, .004)], "beakShade", "jaw")

    for i in range(5):
        side_y = (i - 2) * .046
        art.feather((.55 - i * .026, side_y, 2.738), (.28 + .105 * i, side_y * 1.4, 2.95 - i * .027),
                    .054 + i * .004, (0, -1, .3), "featherLight" if i % 2 else "head",
                    "crest", bend=.022, side_curve=.08)

    # Stagger the cream primaries around a broad rear-facing fan.
    for i in range(10):
        t = i / 9
        theta = -.38 + t * 2.08
        lateral = (t - .52) * .54
        reach = .57 + .16 * math.sin(math.pi * t)
        tip = (-.70 - reach * math.cos(theta), lateral, 1.39 + reach * math.sin(theta))
        art.feather((-.62, lateral * .42, 1.30 + t * .18), tip,
                    .115 + randomizer.random() * .019, (.15, -.94, .35),
                    ("ivory", "lavender", "ivory", "ivory", "bone")[i % 5], "tail",
                    bend=.084, side_curve=(t - .5) * .13)
    for i in range(8):
        t = i / 7
        theta = -.39 + t * 1.83
        art.feather((-.59, -.18 + t * .20, 1.27), (-.68 - .43 * math.cos(theta),
                    -.26 + t * .21, 1.38 + .48 * math.sin(theta)),
                    .117, (.1, -.93, .34), "featherLight" if i % 2 else "featherDark", "tail",
                    bend=.044, side_curve=.045)

    for side in SIDES:
        sign = -1 if side == "near" else 1
        normal = (.26, sign * .96, .13)
        eye = vector((.746, sign * .236, 2.552))
        art.lens(eye, normal, .154, .168, .042, "lash", f"eye-{side}")
        face = eye + vector(normal) * .035
        art.lens(face, normal, .124, .142, .015, "ivory", f"eye-{side}")
        inner = face + vector(normal) * .025 + vector((.025, 0, -.009))
        art.lens(inner, normal, .101, .123, .018, "iris", f"eye-{side}")
        dark = inner + vector(normal) * .014 + vector((.013, 0, 0))
        art.lens(dark, normal, .082, .108, .022, "pupil", f"eye-{side}")
        art.lens(dark + vector(normal) * .022 + vector((-.037, 0, .047)), normal,
                 .027, .035, .007, "spark", f"eye-{side}")
        art.lens(dark + vector(normal) * .022 + vector((.032, 0, -.043)), normal,
                 .013, .014, .006, "lavender", f"eye-{side}")
        art.feather((.63, sign * .202, 2.706), (.875, sign * .179, 2.676),
                    .027, normal, "temple", "head", bend=.013, side_curve=.036, barb=0)
        art.lens((1.061, sign * .094, 2.460), (.21, sign * .45, .8),
                 .025, .016, .007, "nostril", "head")

        wing_bone = f"wing-{side}"
        art.hull([(-.71, .44 * sign, 1.14, .021, .032), (-.54, .45 * sign, 1.163, .105, .16),
                  (-.30, .442 * sign, 1.20, .165, .238), (-.07, .407 * sign, 1.241, .161, .248),
                  (.13, .361 * sign, 1.281, .119, .165), (.24, .341 * sign, 1.30, .034, .046)],
                 "wing", wing_bone)
        for row in range(4):
            count = (8, 8, 7, 4)[row]
            for i in range(round(count * feather_density)):
                fraction = i / max(1, round(count * feather_density) - 1)
                x = -.57 + fraction * .66
                z = 1.12 + row * .115 + fraction * .075
                y = sign * (.50 + .070 * math.sin(fraction * math.pi) + (.013 if row < 3 else -.028))
                length = randomizer.uniform(.91, 1.08) * (.42 - row * .052)
                art.feather((x + .18, y, z + .105),
                            (x + .17 - length, y + sign * .052, z - .135 + fraction * (.11 + row * .032)),
                            (.086 if row < 2 else .066) + randomizer.uniform(-.017, .019),
                            (.05, sign, .3), ("feather", "featherDark", "featherLight")[randomizer.randrange(3)],
                            wing_bone, bend=.034, side_curve=.027)
        # The bib wraps the chest with two exposed rows of short down feathers.
        for row in range(3):
            for j in range(7):
                t = j / 6
                art.feather((.47 - .15 * t + .04 * row, sign * (.05 + t * .32), 1.43 + row * .077 - .04 * t),
                            (.48 - .29 * t + .037 * row, sign * (.07 + t * .39), 1.28 + .091 * row - .02 * t),
                            .067 - row * .006, (.55, sign * .76, .29),
                            "ivory" if row == 2 or j % 3 else "lavender",
                            "neck-low" if row == 2 else "body", bend=.06, side_curve=.04)

        h, k, f, toe = leg_points(side)
        art.tube([(h + vector((0, 0, .09)), .11, .114), (h, .132, .136),
                  (h.lerp(k, .54), .109, .091), (h.lerp(k, .79), .071, .071),
                  (h.lerp(k, .89), .055, .048), (k, .049, .058)],
                 lambda row, j: "feet" if row > 3 or row == 3 and j % 3 == 1 else "belly",
                 f"thigh-{side}")
        art.tube([(k - vector((.008, 0, .036)), .047, .05), (k, .055, .057),
                  (k.lerp(f, .22), .046, .045), (k.lerp(f, .42), .038, .038),
                  (k.lerp(f, .77), .033, .029), (f, .049, .041)],
                 "feet", f"shin-{side}")
        art.tube([(f - vector((.057, 0, .022)), .012, .015), (f, .059, .045),
                  (f.lerp(toe, .5), .058, .039), (toe, .084, .034)],
                 "beak", f"foot-{side}")
        for digit, delta in enumerate((-.079, .018, .089)):
            base = toe + vector((0, delta * .51, 0))
            tip = toe + vector((.19 - digit * .036, 1.32 * delta, -.029))
            art.tube([(base, .041, .035), (base.lerp(tip, .47) + vector((0, 0, .007)), .029, .026),
                      (base.lerp(tip, .82), .022, .019), (tip, .012, .013)],
                     "toe" if digit < 2 else "feet", f"toe-{side}")
            art.tube([(tip - vector((.027, 0, .002)), .016, .014),
                      (tip + vector((.035, 0, -.009)), .005, .006)], "beakShade", f"toe-{side}", sides=10)

    art.make(rig, {name: material(name, color) for name, color in C.items()})


def euler(x=0, y=0, z=0):
    return Quaternion(AXIS_X, x) @ Quaternion(AXIS_Y, y) @ Quaternion(AXIS_Z, z)


def leg_pose(rig, desired, side, stride, lift, crouch):
    h, k, f, _ = leg_points(side)
    thigh = f"thigh-{side}"
    shin = f"shin-{side}"
    foot = f"foot-{side}"
    body = desired["body"] @ rig.data.bones["body"].matrix_local.inverted()
    hip = body @ h
    target = f + vector((stride, 0, lift))
    offset = target - hip
    axis = offset.normalized()
    upper, lower = (k - h).length, (f - k).length
    distance = min(offset.length, upper + lower - .002)
    mid = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance)
    backwards = vector((-1, 0, 0))
    bend = (backwards - axis * backwards.dot(axis)).normalized()
    knee = hip + axis * mid + bend * math.sqrt(max(0, upper ** 2 - mid ** 2))
    ankle = hip + axis * distance
    for name, start, end in ((thigh, hip, knee), (shin, knee, ankle)):
        rest = rig.data.bones[name]
        rotation = (rest.tail_local - rest.head_local).rotation_difference(end - start)
        desired[name] = Matrix.Translation(start) @ (rotation @ rest.matrix_local.to_quaternion()).to_matrix().to_4x4()
    desired[foot] = Matrix.Translation(ankle) @ (euler(y=-lift * 1.1 + crouch * .10) @
                                                 rig.data.bones[foot].matrix_local.to_quaternion()).to_matrix().to_4x4()


def animate(rig, channels):
    desired = {}
    for bone in rig.pose.bones:
        name = bone.name
        rest = bone.bone.matrix_local
        parent = bone.parent
        predicted = (desired[parent.name] @ parent.bone.matrix_local.inverted() @ rest) if parent else rest
        if name.startswith("thigh-"):
            side = name.split("-")[1]
            leg_pose(rig, desired, side, channels.get(f"stride-{side}", 0),
                     channels.get(f"lift-{side}", 0), channels.get("crouch", 0))

        if name not in desired:
            translation, rotation, scale = channels.get(name, ((0, 0, 0), euler(), (1, 1, 1)))
            local_rotation = predicted.to_quaternion().inverted() @ rotation @ predicted.to_quaternion()
            desired[name] = Matrix.Translation(vector(translation)) @ predicted @ local_rotation.to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))
        bone.matrix_basis = predicted.inverted() @ desired[name]
    bpy.context.view_layer.update()


def pose(clip, t):
    phase = TAU * t
    wave = math.sin(phase)
    pulse = math.sin(math.pi * t) ** 2
    transforms = {}

    def set_bone(name, *, x=0, z=0, pitch=0, yaw=0, roll=0, scale=(1, 1, 1)):
        transforms[name] = ((x, 0, z), euler(roll, pitch, yaw), scale)

    set_bone("body", z=.016 * wave)
    set_bone("neck-mid", pitch=.044 * math.sin(phase - .55))
    set_bone("head", pitch=-.047 * math.sin(phase - .55))
    set_bone("tail", pitch=.065 * math.sin(phase - .94))
    set_bone("crest", pitch=.07 * math.sin(phase - .5))
    blink = 1 - .91 * (max(0, 1 - abs(t - .69) / .13) ** 1.3)
    for side in SIDES:
        set_bone(f"eye-{side}", scale=(1, 1, blink))

    if clip in ("walk", "run"):
        run = clip == "run"
        length = .45 if run else .26
        bob = math.sin(phase * 2)
        set_bone("body", z=(.065 if run else .033) * bob - .012, pitch=.08 if run else .025)
        set_bone("neck-low", pitch=.17 if run else .075)
        set_bone("head", pitch=-(.23 if run else .08) - bob * .06)
        set_bone("tail", pitch=.13 * math.sin(2 * phase - .65))
        for i, side in enumerate(SIDES):
            u = (t + .5 * i) % 1
            if u < .58:
                stride = length * (1 - 2 * u / .58)
                lift = 0
            else:
                flight = (u - .58) / .42
                stride = length * (-math.cos(math.pi * flight))
                lift = math.sin(math.pi * flight) ** 1.5 * (.26 if run else .152)
            transforms[f"stride-{side}"] = stride
            transforms[f"lift-{side}"] = lift
    elif clip in ("peck", "sleep", "sniff"):
        settle = pulse if clip != "sleep" else .93 + .07 * wave
        transforms["crouch"] = settle
        if clip == "sleep":
            set_bone("body", z=-.67 * settle, pitch=-.085)
            set_bone("neck-low", pitch=-.91, yaw=.32)
            set_bone("neck-mid", pitch=-.95, yaw=-.28)
            set_bone("neck-upper", pitch=-1.13)
            set_bone("head", pitch=-.8)
            for side in SIDES:
                set_bone(f"eye-{side}", scale=(1, 1, .07))
        else:
            level = .9 if clip == "peck" else .65
            set_bone("body", z=-(.41 if clip == "peck" else .25) * settle, pitch=.24 * settle)
            set_bone("neck-low", pitch=.64 * level * settle)
            set_bone("neck-mid", pitch=.98 * level * settle)
            set_bone("neck-upper", pitch=.87 * level * settle)
            set_bone("head", pitch=-.46 * settle)
            set_bone("jaw", pitch=.23 * pulse ** 4)
    elif clip in ("wing-touch", "foot-touch", "jump", "shake", "cheer", "tuck"):
        level = pulse
        if clip in ("wing-touch", "cheer"):
            set_bone("wing-near", roll=-.78 * level, yaw=1.49 * level, pitch=.28 * level)
            set_bone("wing-far", roll=.61 * level, yaw=-.91 * level, pitch=.19 * level)
            set_bone("jaw", pitch=.45 * level)
        elif clip == "foot-touch":
            transforms["stride-near"] = .42 * level
            transforms["lift-near"] = .15 * level
            set_bone("body", pitch=-.12 * level)
        elif clip in ("jump", "tuck"):
            for side in SIDES:
                transforms[f"stride-{side}"] = -.18 * level
                transforms[f"lift-{side}"] = .32 * level
            set_bone("body", z=-.17 * level, pitch=.15 * level)
            set_bone("tail", pitch=-.25 * level)
            if clip == "tuck":
                set_bone("neck-low", pitch=-.22 * level)
                set_bone("neck-mid", pitch=-.74 * level)
                set_bone("neck-upper", pitch=-.73 * level)
                set_bone("head", pitch=-.56 * level)
                set_bone("tail", pitch=.36 * level)
        else:
            flutter = math.sin(phase * 3) * level
            set_bone("body", roll=.14 * flutter)
            set_bone("head", roll=-.34 * flutter, yaw=.20 * flutter)
            set_bone("wing-near", yaw=-.32 * level, roll=.35 * flutter)
            set_bone("wing-far", yaw=.32 * level, roll=-.35 * flutter)
    return transforms


def setup(size, seed, direction, device, threads):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.seed = seed % 2147483647
    scene.cycles.max_bounces = 4
    if device != "CPU":
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = device
        prefs.refresh_devices()
        devices = [item for item in prefs.devices if item.type == device]
        if not devices:
            raise RuntimeError(f"No Cycles {device} device")
        for item in prefs.devices:
            item.use = item.type == device
        scene.cycles.device = 'GPU'
    if threads:
        scene.render.threads_mode = 'FIXED'
        scene.render.threads = threads
    scene.render.resolution_x = size * 2
    scene.render.resolution_y = size * 2
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .25

    camera = bpy.data.objects.new("Orthographic field camera", bpy.data.cameras.new("ZAE Camera"))
    bpy.context.collection.objects.link(camera)
    target = vector((.13, 0, 1.46))
    camera.location = target + vector((3.05, -9, 1.70) if direction == "east" else (3.05, 9, 1.70))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 4.05
    scene.camera = camera
    bpy.context.view_layer.update()

    def area(name, point, aim, energy, color, width):
        light = bpy.data.lights.new(name, 'AREA')
        light.energy = energy
        light.shape = 'DISK'
        light.size = width
        light.color = color
        fixture = bpy.data.objects.new(name, light)
        bpy.context.collection.objects.link(fixture)
        fixture.location = point
        fixture.rotation_euler = (vector(aim) - vector(point)).to_track_quat('-Z', 'Y').to_euler()

    side = -1 if direction == "east" else 1
    area("Golden key", (-3, side * 4, 7), (0, 0, 1.3), 925, (1, .86, .74), 1.85)
    area("Lavender reflectance", (4, side * 3.5, 3.5), (.1, 0, 1.1), 235, (.59, .68, 1), 3.0)
    area("Canopy rim", (1.4, side * -3, 5), (0, 0, 1.6), 780, (1, .72, .94), 1.8)
    world = bpy.data.worlds.new("Dim sky")
    world.use_nodes = True
    world.node_tree.nodes.get("Background").inputs[0].default_value = (.24, .19, .36, 1)
    world.node_tree.nodes.get("Background").inputs[1].default_value = .28
    scene.world = world
    anchor = world_to_camera_view(scene, camera, vector((0, 0, 0)))
    return scene, (round(anchor.x * size, 4), round((1 - anchor.y) * size, 4))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--animation", default="idle")
    parser.add_argument("--frames", type=int, default=8)
    parser.add_argument("--size", type=int, default=128)
    parser.add_argument("--seed", type=int, default=21000000)
    parser.add_argument("--direction", choices=("east", "west"), default="east")
    parser.add_argument("--device", choices=("CPU", "CUDA", "OPTIX", "HIP", "ONEAPI", "METAL"), default="CPU")
    parser.add_argument("--threads", type=int, default=6)
    parser.add_argument("--feather-density", type=float, default=1)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
    args.output.mkdir(parents=True, exist_ok=True)
    scene, pivot = setup(args.size, args.seed, args.direction, args.device, args.threads)
    rig = create_rig()
    build_mesh(rig, args.seed, args.feather_density)

    for i in range(args.frames):
        loop = args.animation in ("idle", "walk", "run", "sleep")
        sample = i / max(1, args.frames - (0 if loop else 1))
        animate(rig, pose(args.animation, sample))
        scene.render.filepath = str(args.output / f"{i:03}.png")
        bpy.ops.render.render(write_still=True)
    (args.output / "render.json").write_text(json.dumps({
        "pivot": pivot, "size": args.size, "backend": bpy.app.version_string,
        "device": args.device, "direction": args.direction, "frames": args.frames,
    }))


if __name__ == "__main__":
    main()
