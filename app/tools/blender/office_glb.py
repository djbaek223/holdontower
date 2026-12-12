"""
사옥 GLB(삼성전자·SK하이닉스)를 Blender(bpy)로 만든다. 조명·그림자·간접광을 텍스처에 구워(bake) 넣는다.

    python office_glb.py --building samsung  --out ../../public/models/samsung_office.glb  [--size 2048] [--samples 64] [--preview preview.png]
    python office_glb.py --building skhynix --out ../../public/models/skhynix_office.glb

  - 모양과 크기는 게임 속 빌딩(src/scene/OfficeBuilding.tsx 의 samsungParts·skParts + frontParts)과 같다.
    바닥 10×10, 정문 +Z(게임 좌표). 마을 충돌 영역·입구 위치가 그대로 맞는다.
  - 단단한 부분(벽·창틀·차양·계단·화단·가로등·옥상)은 모서리를 둥글린 뒤 한 덩어리로 합쳐
    Cycles 로 COMBINED(직사광 + 간접광 + 발광)를 한 장의 텍스처에 굽는다. 게임에서는 조명 없이(Unlit) 그대로 보여 준다.
  - 유리(내부가 비치는 투명 유리)와 간판은 굽지 않고 원래 그림(tex/*.png, 게임 텍스처를 뽑은 것)을 그대로 쓴다.
  - 외벽 타일은 Blender 절차적 벽돌 텍스처(줄눈)로 만든다.

좌표: 게임(three.js)은 Y 위, Blender 는 Z 위. game(x, y, z) → blender(x, -z, y). glTF 로 내보내면 다시 게임 좌표가 된다.
"""
import argparse
import math
import os
import sys

import bpy  # bpy 를 먼저 불러와야 bmesh 를 쓸 수 있다
import bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, 'tex')

ap = argparse.ArgumentParser()
ap.add_argument('--building', choices=['samsung', 'skhynix'], required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--size', type=int, default=2048)
ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--preview', default='')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
B = args.building

# ---------------------------------------------------------------- 치수 (OfficeBuilding.tsx 와 같다)
W = D = 10.0
FRONT = D / 2
RIGHT = W / 2
LOBBY_H = 5.0
FLOORS = 4
FLOOR_H = 2.4
GLASS_Y0 = LOBBY_H + 0.6
GLASS_Y1 = LOBBY_H + FLOORS * FLOOR_H - 0.4
GLASS_H = GLASS_Y1 - GLASS_Y0
TOP = LOBBY_H + FLOORS * FLOOR_H + 2.4
# 삼성전자
CURTAIN = (-4.3, 2.1, 5)  # x0, x1, cols
SIDE = (-3.1, 1.5, 2)  # z0, z1, cols
# SK하이닉스
SK_RIBBON = (-4.4, 4.4, 8)  # x0, x1, cols
SK_SIDE = (2.3, 3.7)  # z0, z1
floor_line = lambda f: GLASS_Y0 + GLASS_H / FLOORS * f
MX, MZ = 4.8, FRONT + 3.15

# ---------------------------------------------------------------- 장면 초기화
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb(h):
    """#rrggbb → 선형 RGBA"""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, 1.0)


def g2b(p):
    """게임 좌표 → Blender 좌표"""
    x, y, z = p
    return Vector((x, -z, y))


_mats = {}


def color_mat(hexc, rough=0.7):
    key = ('c', hexc)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'c{hexc}')
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = srgb(hexc)
    bsdf.inputs['Roughness'].default_value = rough
    _mats[key] = m
    return m


def emit_mat(hexc, strength=2.0):
    key = ('e', hexc, strength)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'e{hexc}')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = srgb(hexc)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs[0])
    _mats[key] = m
    return m


def tile_mat(c1='#f7f9fc', c2='#edf1f6', mortar='#d3d9e2', size=0.62):
    """타일 외벽: 면 방향에 맞춰 벽돌 텍스처(줄눈 격자)를 투영. 기본은 흰 타일"""
    key = ('tile', c1, size)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f'tile{c1}')
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes
    bsdf = n['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.75
    tc = n.new('ShaderNodeTexCoord')
    geo = n.new('ShaderNodeNewGeometry')
    sep = n.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    sepn = n.new('ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Normal'], sepn.inputs[0])

    def comb(a, b):
        c = n.new('ShaderNodeCombineXYZ')
        nt.links.new(sep.outputs[a], c.inputs[0])
        nt.links.new(sep.outputs[b], c.inputs[1])
        return c

    front, side, top = comb('X', 'Z'), comb('Y', 'Z'), comb('X', 'Y')

    def is_axis(o):
        ab = n.new('ShaderNodeMath')
        ab.operation = 'ABSOLUTE'
        nt.links.new(sepn.outputs[o], ab.inputs[0])
        gt = n.new('ShaderNodeMath')
        gt.operation = 'GREATER_THAN'
        nt.links.new(ab.outputs[0], gt.inputs[0])
        gt.inputs[1].default_value = 0.5
        return gt

    mix1 = n.new('ShaderNodeMix')
    mix1.data_type = 'VECTOR'
    nt.links.new(is_axis('X').outputs[0], mix1.inputs['Factor'])
    nt.links.new(front.outputs[0], mix1.inputs[4])
    nt.links.new(side.outputs[0], mix1.inputs[5])
    mix2 = n.new('ShaderNodeMix')
    mix2.data_type = 'VECTOR'
    nt.links.new(is_axis('Z').outputs[0], mix2.inputs['Factor'])
    nt.links.new(mix1.outputs[1], mix2.inputs[4])
    nt.links.new(top.outputs[0], mix2.inputs[5])
    brick = n.new('ShaderNodeTexBrick')
    brick.offset = 0.0  # 엇갈리지 않은 격자 타일
    brick.inputs['Scale'].default_value = 1.0
    brick.inputs['Brick Width'].default_value = size
    brick.inputs['Row Height'].default_value = size
    brick.inputs['Mortar Size'].default_value = 0.025
    brick.inputs['Mortar Smooth'].default_value = 0.3
    brick.inputs['Color1'].default_value = srgb(c1)
    brick.inputs['Color2'].default_value = srgb(c2)
    brick.inputs['Mortar'].default_value = srgb(mortar)
    nt.links.new(mix2.outputs[1], brick.inputs['Vector'])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])
    _mats[key] = m
    return m


solid = []  # 구울 단단한 부분


def box(p, s, mat, bevel=0.04):
    """게임 좌표 중심 p, 크기 s 의 상자 (모서리 둥글림)"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=g2b(p))
    o = bpy.context.active_object
    o.scale = (s[0], s[2], s[1])
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if bevel > 0:
        b = o.modifiers.new('bevel', 'BEVEL')
        b.width = min(bevel, min(s) * 0.45)
        b.segments = 2
        b.limit_method = 'ANGLE'
    solid.append(o)
    return o


def cyl(p, r, h, mat, seg=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=h, location=g2b(p))
    o = bpy.context.active_object
    o.data.materials.append(mat)
    solid.append(o)
    return o


def sphere(p, r, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r, location=g2b(p))
    o = bpy.context.active_object
    o.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    solid.append(o)
    return o


# ---------------------------------------------------------------- 공통 재질
WHITE = tile_mat()
STONE = color_mat('#c5cad2')
DARK = color_mat('#2b2f36', 0.5)
LEAF = [color_mat('#4caf50', 0.9), color_mat('#5cbf4a', 0.9), color_mat('#43a047', 0.9)]


def roof_rim():
    """옥상 바닥과 흰 난간. 앞뒤 난간은 전체 폭, 좌우 난간은 그 사이만 (모서리에서 겹치면 구울 때 검은 점이 생긴다)"""
    box((0, TOP + 0.05, 0), (W, 0.1, D), color_mat('#6b7078'), 0)
    for x, z, sx, sz in [(0, FRONT - 0.15, W, 0.3), (0, -FRONT + 0.15, W, 0.3), (RIGHT - 0.15, 0, 0.3, D - 0.6), (-RIGHT + 0.15, 0, 0.3, D - 0.6)]:
        box((x, TOP + 0.35, z), (sx, 0.6, sz), color_mat('#f3f4f6'), 0)


def build_samsung():
    """삼성전자 몸체 (samsungParts): 흰 타일, 파란 유리 커튼월, 파란 간판대·세로 띠, 각진 회색 표지석"""
    MULLION = color_mat('#1f3657', 0.4)
    BLUE = color_mat('#1e4fd6', 0.5)
    box((0, 0.2, 0), (W + 0.6, 0.4, D + 0.6), STONE, 0.06)
    box((0, (0.4 + TOP) / 2, 0), (W, TOP - 0.4, D), WHITE, 0.08)

    # 정면 커튼월 창틀
    cw = (CURTAIN[1] - CURTAIN[0]) / CURTAIN[2]
    for i in range(CURTAIN[2] + 1):
        box((CURTAIN[0] + i * cw, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.08), (0.14, GLASS_H + 0.14, 0.14), MULLION, 0.02)
    for f in range(FLOORS + 1):
        y = GLASS_Y0 + GLASS_H / FLOORS * f
        box(((CURTAIN[0] + CURTAIN[1]) / 2, y, FRONT + 0.08), (CURTAIN[1] - CURTAIN[0] + 0.14, 0.14, 0.14), MULLION, 0.02)
    # 오른쪽 면 유리 기둥 창틀
    sw = (SIDE[1] - SIDE[0]) / SIDE[2]
    for i in range(SIDE[2] + 1):
        box((RIGHT + 0.08, (GLASS_Y0 + GLASS_Y1) / 2, SIDE[0] + i * sw), (0.14, GLASS_H + 0.14, 0.14), MULLION, 0.02)
    for f in range(FLOORS + 1):
        y = GLASS_Y0 + GLASS_H / FLOORS * f
        box((RIGHT + 0.08, y, (SIDE[0] + SIDE[1]) / 2), (0.14, 0.14, SIDE[1] - SIDE[0] + 0.14), MULLION, 0.02)
    box((RIGHT + 0.05, (LOBBY_H + TOP) / 2, SIDE[1] + 0.5), (0.12, TOP - LOBBY_H, 0.35), BLUE, 0.03)  # 파란 세로 띠
    box((-1.0, TOP - 1.2, FRONT + 0.2), (8.5, 2.2, 0.55), BLUE, 0.06)  # 파란 간판대

    # 지붕: 바닥, 난간, 펜트하우스, 실외기, 안테나
    roof_rim()
    box((0.4, TOP + 0.9, -1), (4.6, 1.7, 3.8), color_mat('#d9dde3'), 0.06)
    box((0.4, TOP + 1.85, -1), (4.9, 0.22, 4.1), color_mat('#5d636c'), 0.04)
    box((-3, TOP + 0.45, 2.2), (1.2, 0.7, 1.2), color_mat('#b4bac2'), 0.05)
    cyl((3.4, TOP + 1.9, -2.4), 0.08, 3.8, color_mat('#c9ced6', 0.4), 8)
    sphere((3.4, TOP + 3.95, -2.4), 0.25, emit_mat('#ff4a3d', 3.0))

    # 표지석
    box((MX, 1.2, MZ - 0.25), (2.3, 1.6, 0.5), color_mat('#8d939b'), 0.06)
    box((MX, 2.03, MZ - 0.25), (2.4, 0.08, 0.56), color_mat('#7a8088'), 0.02)

def build_skhynix():
    """SK하이닉스 몸체 (skParts): 회색 석재 1층, 띠 유리와 흰 선반, 흰 간판대, 오른쪽 면 작은 창·주황/빨강 띠·회색 루버, 짙은 기계실, 둥근 흰 표지석"""
    MULLION = color_mat('#2c5784', 0.4)
    RED = color_mat('#e8253d', 0.5)
    ORANGE = color_mat('#f47a20', 0.5)
    box((0, 0.2, 0), (W + 0.6, 0.4, D + 0.6), STONE, 0.06)
    box((0, (0.4 + TOP) / 2, 0), (W, TOP - 0.4, D), WHITE, 0.08)
    # 1층 회색 석재 (조금 두껍게 감싼다, 큰 타일)
    box((0, (0.4 + LOBBY_H + 0.2) / 2, 0), (W + 0.14, LOBBY_H - 0.2, D + 0.14), tile_mat('#b3b9c1', '#aab1ba', '#8e959e', 0.8), 0.05)
    # 정면 띠 유리 창틀 + 층마다 튀어나온 흰 선반
    cw = (SK_RIBBON[1] - SK_RIBBON[0]) / SK_RIBBON[2]
    for i in range(SK_RIBBON[2] + 1):
        box((SK_RIBBON[0] + i * cw, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.07), (0.1, GLASS_H, 0.1), MULLION, 0.015)
    for f in range(FLOORS + 1):
        box((0, floor_line(f), FRONT + 0.28), (W * 0.94, 0.2, 0.56), color_mat('#fbfbfc'), 0.04)
    box((0, 4.72, FRONT + 0.22), (4.8, 0.7, 0.36), color_mat('#33373e', 0.5), 0.04)  # 차양 위 짙은 간판판
    box((0, TOP - 1.25, FRONT + 0.15), (W + 0.1, 2.3, 0.5), color_mat('#fdfdfe'), 0.06)  # 맨 위 흰 간판대
    # 오른쪽 면: 좁은 유리 기둥 창틀, 작은 네모 창, 주황·빨강 세로 띠, 회색 루버
    for z in SK_SIDE:
        box((RIGHT + 0.07, (GLASS_Y0 + GLASS_Y1) / 2, z), (0.12, GLASS_H + 0.12, 0.12), MULLION, 0.02)
    for f in range(FLOORS + 1):
        box((RIGHT + 0.07, floor_line(f), (SK_SIDE[0] + SK_SIDE[1]) / 2), (0.12, 0.12, SK_SIDE[1] - SK_SIDE[0] + 0.12), MULLION, 0.02)
    for f in range(FLOORS):
        y = (floor_line(f) + floor_line(f + 1)) / 2
        box((RIGHT + 0.05, y, 0.5), (0.08, 0.95, 1.1), MULLION, 0.02)
        box((RIGHT + 0.07, y, 0.5), (0.06, 0.75, 0.9), color_mat('#4d8fdc', 0.3), 0.01)
    mid = (LOBBY_H + TOP) / 2 + 0.6
    box((RIGHT + 0.08, (mid + TOP - 0.3) / 2, -1.7), (0.14, TOP - 0.3 - mid, 0.6), ORANGE, 0.03)
    box((RIGHT + 0.08, (LOBBY_H + 0.2 + mid) / 2, -1.7), (0.14, mid - LOBBY_H - 0.2, 0.6), RED, 0.03)
    box((RIGHT + 0.08, (LOBBY_H + TOP) / 2, -1.15), (0.12, TOP - LOBBY_H - 0.4, 0.18), RED, 0.02)
    box((RIGHT + 0.03, (LOBBY_H + TOP) / 2, -3.45), (0.06, TOP - LOBBY_H - 0.4, 2.3), color_mat('#7c838c'), 0.01)
    for i in range(8):
        box((RIGHT + 0.1, (LOBBY_H + TOP) / 2, -4.5 + i * 0.3), (0.14, TOP - LOBBY_H - 0.4, 0.08), color_mat('#5b626b', 0.5), 0.015)
    # 옥상: 흰 난간, 짙은 기계실, 실외기(그릴), 안테나
    roof_rim()
    box((-0.6, TOP + 1.05, -0.6), (5.8, 1.9, 4.8), color_mat('#6b717a'), 0.06)
    box((-0.6, TOP + 2.05, -0.6), (6.1, 0.2, 5.1), color_mat('#4f555d'), 0.04)
    box((3.1, TOP + 0.75, 1.9), (1.8, 1.3, 1.5), color_mat('#c3c8cf'), 0.05)
    for i in range(4):
        box((4.02, TOP + 0.45 + i * 0.22, 1.9), (0.04, 0.06, 1.3), color_mat('#7d848d'), 0)
    cyl((3.4, TOP + 2.0, -2.6), 0.08, 4.0, color_mat('#c9ced6', 0.4), 8)
    sphere((3.4, TOP + 4.15, -2.6), 0.25, emit_mat('#ff4a3d', 3.0))
    # 표지석: 둥근 흰 돌
    box((MX, 1.15, MZ - 0.25), (2.6, 1.5, 0.55), color_mat('#eceef1'), 0.22)


(build_samsung if B == 'samsung' else build_skhynix)()

# 정문: 유리문 창틀, 차양, 계단, 발판
for x in (-2.4, -1.2, 0, 1.2, 2.4):
    box((x, 2.0, FRONT + 0.07), (0.12, 3.2, 0.12), DARK, 0.02)
box((0, 3.55, FRONT + 0.07), (4.9, 0.14, 0.14), DARK, 0.02)
box((0, 4.0, FRONT + 0.95), (5.8, 0.45, 1.9), DARK, 0.05)
box((0, 0.12, FRONT + 1.05), (5.2, 0.24, 1.3), color_mat('#cfd3d9'), 0.03)
box((0, 0.3, FRONT + 0.6), (5.2, 0.2, 0.6), color_mat('#dadde2'), 0.03)
box((0, 0.42, FRONT + 0.35), (2.4, 0.03, 0.45), color_mat('#3a3f47'), 0)
box((RIGHT + 0.09, 4.25, -0.8), (0.12, 0.14, 4.4), DARK, 0.02)
for z in (-3, -0.8, 1.4):
    box((RIGHT + 0.09, 2.45, z), (0.12, 3.6, 0.12), DARK, 0.02)


def bush(x, z, wx, wz, y, seed):
    nx = max(1, round(wx / 0.55))
    nz = max(1, round(wz / 0.55))
    for i in range(nx):
        for j in range(nz):
            h = ((i * 7 + j * 13 + seed) % 5) / 5
            box((x - wx / 2 + (i + 0.5) * (wx / nx), y + 0.25 + h * 0.15, z - wz / 2 + (j + 0.5) * (wz / nz)),
                (wx / nx + 0.02, 0.5 + h * 0.3, wz / nz + 0.02), LEAF[(i + j + seed) % 3], 0.06)


# 양옆 화단, 표지석 받침과 생울타리, 가로등
for sx in (-1, 1):
    box((sx * 3.6, 0.45, FRONT + 0.75), (2.2, 0.9, 1.3), STONE, 0.06)
    bush(sx * 3.6, FRONT + 0.75, 2.0, 1.1, 0.85, 3 if sx > 0 else 1)
box((MX, 0.22, MZ), (3.2, 0.44, 1.7), color_mat('#d2d6dc'), 0.05)
bush(MX, MZ + 0.55, 3.0, 0.5, 0.4, 2)
bush(MX - 1.25, MZ - 0.25, 0.5, 1.0, 0.4, 4)
bush(MX + 1.25, MZ - 0.25, 0.5, 1.0, 0.4, 5)
LAMP = color_mat('#2a2e35', 0.5)
for sx in (-1, 1):
    cyl((sx * 6.3, 1.55, FRONT + 1.2), 0.1, 3.1, LAMP, 8)
    box((sx * 6.3, 3.62, FRONT + 1.2), (0.72, 0.12, 0.72), LAMP, 0.03)
    box((sx * 6.3, 0.1, FRONT + 1.2), (0.5, 0.2, 0.5), LAMP, 0.03)
    box((sx * 6.3, 3.3, FRONT + 1.2), (0.5, 0.55, 0.5), emit_mat('#ffe7a8', 2.5), 0.05)
box((0, 3.76, FRONT + 1.6), (4.2, 0.05, 0.25), emit_mat('#fff3c4', 2.0), 0)
for dx, dz in ((-1.45, 0.75), (1.45, 0.75), (-1.45, -0.75), (1.45, -0.75)):
    box((MX + dx, 0.5, MZ + dz), (0.14, 0.12, 0.14), emit_mat('#ffe08a', 3.0), 0)

# ---------------------------------------------------------------- 유리·간판 (굽지 않는 판)
flat = []


def image_mat(name, file):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    img = nt.nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(os.path.join(TEX, file))
    img.interpolation = 'Closest' if 'sign' not in file else 'Linear'
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(img.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def plane(name, center, size, facing, mat, uv_max=(1, 1), uv_min=(0, 0)):
    """facing: 'front'(+Z 게임) 또는 'right'(+X 게임). size=(가로, 세로). UV 반복 범위 지정"""
    cx, cy, cz = center
    w, h = size
    if facing == 'front':
        corners = [(cx - w / 2, cy - h / 2, cz), (cx + w / 2, cy - h / 2, cz), (cx + w / 2, cy + h / 2, cz), (cx - w / 2, cy + h / 2, cz)]
    else:
        corners = [(cx, cy - h / 2, cz + w / 2), (cx, cy - h / 2, cz - w / 2), (cx, cy + h / 2, cz - w / 2), (cx, cy + h / 2, cz + w / 2)]
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [bm.verts.new(g2b(c)) for c in corners]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new('UVMap')
    (u0, v0), (u1, v1) = uv_min, uv_max
    for loop, (u, v) in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
        loop[uv].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.materials.append(mat)
    flat.append(o)
    return o


glass = image_mat('glass', 'glass_office.png')
lobby = image_mat('lobby', 'glass_lobby.png')
if B == 'samsung':
    plane('curtain', ((CURTAIN[0] + CURTAIN[1]) / 2, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.03), (CURTAIN[1] - CURTAIN[0], GLASS_H), 'front', glass, (CURTAIN[2] / 4, FLOORS / 2))
    plane('side', (RIGHT + 0.03, (GLASS_Y0 + GLASS_Y1) / 2, (SIDE[0] + SIDE[1]) / 2), (SIDE[1] - SIDE[0], GLASS_H), 'right', glass, (SIDE[2] / 4, FLOORS / 2))
    plane('lobby', (0, 2.0, FRONT + 0.03), (4.8, 3.1), 'front', lobby, (1, 0.5))
    plane('lobbySide', (RIGHT + 0.05, 2.45, -0.8), (4.4, 3.6), 'right', lobby, (1, 0.5))
    plane('signTop', (-1.0, TOP - 1.2, FRONT + 0.48), (8.5, 2.2), 'front', image_mat('signTop', 'sign_top.png'))
    plane('signCanopy', (0, 4.0, FRONT + 1.91), (5.8, 0.45), 'front', image_mat('signCanopy', 'sign_canopy.png'))
    plane('signStone', (MX, 1.2, MZ + 0.01), (2.3, 1.6), 'front', image_mat('signStone', 'sign_stone.png'))
else:
    plane('ribbon', ((SK_RIBBON[0] + SK_RIBBON[1]) / 2, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.03), (SK_RIBBON[1] - SK_RIBBON[0], GLASS_H), 'front', glass, (SK_RIBBON[2] / 4, FLOORS / 2))
    plane('side', (RIGHT + 0.03, (GLASS_Y0 + GLASS_Y1) / 2, (SK_SIDE[0] + SK_SIDE[1]) / 2), (SK_SIDE[1] - SK_SIDE[0], GLASS_H), 'right', glass, (2 / 4, FLOORS / 2))
    # 1층 유리는 두꺼운 석재 앞으로
    plane('lobby', (0, 2.0, FRONT + 0.09), (4.8, 3.1), 'front', lobby, (1, 0.5))
    plane('lobbySide', (RIGHT + 0.11, 2.45, -0.8), (4.4, 3.6), 'right', lobby, (1, 0.5))
    plane('signTop', (0, TOP - 1.25, FRONT + 0.405), (W + 0.1, 2.3), 'front', image_mat('signTop', 'sk_sign_top.png'))
    plane('signPlate', (0, 4.72, FRONT + 0.405), (4.8, 0.7), 'front', image_mat('signPlate', 'sk_sign_plate.png'))
    plane('signStone', (MX, 1.15, MZ + 0.035), (2.2, 1.1), 'front', image_mat('signStone', 'sk_sign_stone.png'))

# ---------------------------------------------------------------- 조명 (게임 마을과 같은 해 방향 + 하늘빛)
sun_data = bpy.data.lights.new('sun', 'SUN')
sun_data.energy = 3.2
sun_data.color = (1.0, 0.95, 0.86)
sun_data.angle = math.radians(4)
sun = bpy.data.objects.new('sun', sun_data)
scene.collection.objects.link(sun)
to_light = g2b((-45, 95, 55)).normalized()
sun.rotation_euler = (-to_light).to_track_quat('-Z', 'Y').to_euler()
world = bpy.data.worlds.new('sky')
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.62, 0.76, 1.0, 1)
bg.inputs['Strength'].default_value = 0.85
scene.world = world
# 반사광용 바닥 (굽지 않는다)
bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
ground = bpy.context.active_object
ground.data.materials.append(color_mat('#d9cfb8', 0.9))

# ---------------------------------------------------------------- 합치고 UV 펼치기
bpy.ops.object.select_all(action='DESELECT')
for o in solid:
    o.select_set(True)
bpy.context.view_layer.objects.active = solid[0]
bpy.ops.object.convert(target='MESH')  # 모디파이어(둥글림) 적용
bpy.ops.object.join()
body = bpy.context.active_object
body.name = f'{B}_office'
body.data.name = f'{B}_office'
# 바닥을 향한 면은 보이지 않으니 지워 텍스처 공간을 아낀다
bm = bmesh.new()
bm.from_mesh(body.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9], context='FACES')
bm.to_mesh(body.data)
bm.free()
uvl = body.data.uv_layers.new(name='bake')
body.data.uv_layers.active = uvl
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.6)
bpy.ops.object.mode_set(mode='OBJECT')
print('faces', len(body.data.polygons), file=sys.stderr)

# ---------------------------------------------------------------- 굽기
bake_img = bpy.data.images.new(f'{B}_office_bake', args.size, args.size)
for m in body.data.materials:
    nt = m.node_tree
    node = nt.nodes.new('ShaderNodeTexImage')
    node.image = bake_img
    uvnode = nt.nodes.new('ShaderNodeUVMap')
    uvnode.uv_map = 'bake'
    nt.links.new(uvnode.outputs[0], node.inputs['Vector'])
    for nd in nt.nodes:
        nd.select = False
    node.select = True
    nt.nodes.active = node
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = args.samples
scene.render.bake.margin = 6
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'EMIT'}, use_clear=True)
bake_path = os.path.splitext(args.out)[0] + '_bake.png'
bake_img.filepath_raw = bake_path
bake_img.file_format = 'PNG'
bake_img.save()
print('baked', bake_path, file=sys.stderr)

# ---------------------------------------------------------------- 내보낼 재질: 구운 텍스처 하나
body.data.materials.clear()
baked = bpy.data.materials.new(f'{B}_office_baked')
baked.use_nodes = True
nt = baked.node_tree
img = nt.nodes.new('ShaderNodeTexImage')
img.image = bpy.data.images.load(bake_path)
nt.links.new(img.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
body.data.materials.append(baked)
# 구운 UV 만 남긴다
for layer in list(body.data.uv_layers):
    if layer.name != 'bake':
        body.data.uv_layers.remove(layer)
body.data.uv_layers['bake'].name = 'UVMap'

if args.preview:
    cam_data = bpy.data.cameras.new('cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 34
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    d = g2b((1, 0.95, 1.15)).normalized()
    target = g2b((0, 8, 2))
    cam.location = target + d * 80
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    scene.render.resolution_x = 900
    scene.render.resolution_y = 1100
    scene.cycles.samples = 48
    scene.render.filepath = args.preview
    bpy.ops.render.render(write_still=True)

# ---------------------------------------------------------------- GLB 내보내기
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
for o in flat:
    o.select_set(True)
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=args.out,
    export_format='GLB',
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_image_format='JPEG',  # 구운 텍스처가 커서 JPEG 로 (모바일 다운로드 크기)
    export_jpeg_quality=90,
    export_materials='EXPORT',
)
print('exported', args.out, os.path.getsize(args.out), file=sys.stderr)
