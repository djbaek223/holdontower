import { useMemo } from 'react'
import { DoubleSide, MeshBasicMaterial, Mesh, MeshStandardMaterial } from 'three'
import type { BuildingConfig } from '../config/buildings'
import { BUILDING_SIZE, LOBBY_H } from './layout'
import { officeGlassTexture, repeated, voxelTileTexture } from './patterns'
import { multiColorTextTexture, textTexture } from './textTexture'
import { Prop, type Part } from './lowpoly'
import { MODELS, WithModel, useModel } from './models'

/**
 * 낮은 사무동 (design: 'office'). 참고 이미지를 따라 빌딩마다 몸체를 다르게 만든다.
 *  - 삼성전자: 흰 타일 외벽, 파란 유리 커튼월(격자), 위쪽 파란 간판대, 오른쪽 면 유리 기둥과 파란 띠
 *  - SK하이닉스: 회색 석재 1층, 층마다 이어진 띠 유리와 흰 선반, 맨 위 흰 간판대(SK 빨강·hynix 주황),
 *    오른쪽 면 작은 창·주황/빨강 세로 띠·회색 루버, 옥상 짙은 기계실
 * 정문(유리문·차양·계단·발판), 양옆 화단, 오른쪽 앞 표지석 자리, 가로등은 공통이다.
 * 회사 로고 도형은 그리지 않고 이름 글씨만 쓴다.
 *
 * 마을 카메라는 +x·+z 쪽에서 내려다보므로 정면(+z, 정문)과 오른쪽 면(+x)을 자세히 만든다.
 * 바닥 크기는 10×10 이라 충돌 영역·입구 위치는 타워와 같다.
 * 정문 앞 장식의 충돌 영역은 buildingDesign.ts 의 OFFICE_FRONT_BLOCKS 와 맞춘다.
 * 층 수와 높이는 무관하다 (평단가 층은 엘리베이터·층 화면으로 보여 준다).
 */

const { w, d } = BUILDING_SIZE
const FRONT = d / 2
const RIGHT = w / 2
const FLOORS = 4 // 로비 위 사무실 층
const FLOOR_H = 2.4
const GLASS_Y0 = LOBBY_H + 0.6
const GLASS_Y1 = LOBBY_H + FLOORS * FLOOR_H - 0.4
const GLASS_H = GLASS_Y1 - GLASS_Y0
const TOP = LOBBY_H + FLOORS * FLOOR_H + 2.4 // 간판대 위 = 지붕
const floorLine = (f: number) => GLASS_Y0 + (GLASS_H / FLOORS) * f

const WHITE = '#f6f8fb'
const STONE = '#c5cad2'
const DARK = '#2b2f36'
const LEAF = ['#4caf50', '#5cbf4a', '#43a047']
/** 표지석 자리 (정문 오른쪽 앞) */
const MX = 4.8
const MZ = FRONT + 3.15

const SK_RED = '#e8253d'
const SK_ORANGE = '#f47a20'
const SK_NAME = [
  { text: 'SK', color: SK_RED },
  { text: 'hynix', color: SK_ORANGE },
]

/** 위층 투명 유리: 실내 그림 하나가 창 두 칸에 걸친다 (텍스처 한 장에 2×2 배치) */
// 유리는 톤 매핑을 끄고 텍스처 색 그대로 (비치는 실내가 바래지 않게)
const officeGlass = (cols: number, rows: number) => new MeshBasicMaterial({ map: repeated(officeGlassTexture(), cols / 4, rows / 2), toneMapped: false })
/** 1층 로비 유리: 따뜻한 실내 */
const lobbyGlass = (tint: string, rx: number, ry: number) =>
  new MeshBasicMaterial({ map: repeated(officeGlassTexture('lobby'), rx / 2, ry / 2), color: tint, toneMapped: false })

/** 작은 블록 덤불 (화단·생울타리) */
function bush(x: number, z: number, wx: number, wz: number, y: number, seed: number): Part[] {
  const out: Part[] = []
  const nx = Math.max(1, Math.round(wx / 0.55))
  const nz = Math.max(1, Math.round(wz / 0.55))
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const h = ((i * 7 + j * 13 + seed) % 5) / 5
      out.push({
        k: 'box',
        p: [x - wx / 2 + (i + 0.5) * (wx / nx), y + 0.25 + h * 0.15, z - wz / 2 + (j + 0.5) * (wz / nz)],
        s: [wx / nx + 0.02, 0.5 + h * 0.3, wz / nz + 0.02],
        c: LEAF[(i + j + seed) % 3],
      })
    }
  return out
}

/** 옥상 난간과 바닥 */
function roofRim(c: string): Part[] {
  const out: Part[] = [{ k: 'box', p: [0, TOP + 0.05, 0], s: [w, 0.1, d], c: '#6b7078' }]
  for (const [x, z, sx, sz] of [
    [0, FRONT - 0.15, w, 0.3],
    [0, -FRONT + 0.15, w, 0.3],
    [RIGHT - 0.15, 0, 0.3, d],
    [-RIGHT + 0.15, 0, 0.3, d],
  ] as const)
    out.push({ k: 'box', p: [x, TOP + 0.35, z], s: [sx, 0.6, sz], c })
  return out
}

/** 공통: 정문(유리문 창틀·차양·계단·발판), 오른쪽 면 1층 창틀, 양옆 화단, 표지석 받침과 생울타리, 가로등 */
function frontParts(): { solid: Part[]; glow: Part[] } {
  const solid: Part[] = []
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) solid.push({ k: 'box', p: [x, 2.0, FRONT + 0.07], s: [0.12, 3.2, 0.12], c: DARK })
  solid.push({ k: 'box', p: [0, 3.55, FRONT + 0.07], s: [4.9, 0.14, 0.14], c: DARK })
  solid.push({ k: 'box', p: [0, 4.0, FRONT + 0.95], s: [5.8, 0.45, 1.9], c: DARK }) // 차양
  solid.push({ k: 'box', p: [0, 0.12, FRONT + 1.05], s: [5.2, 0.24, 1.3], c: '#cfd3d9' }) // 계단
  solid.push({ k: 'box', p: [0, 0.3, FRONT + 0.6], s: [5.2, 0.2, 0.6], c: '#dadde2' })
  solid.push({ k: 'box', p: [0, 0.42, FRONT + 0.35], s: [2.4, 0.03, 0.45], c: '#3a3f47' }) // 발판
  // 오른쪽 면 1층 큰 창틀
  solid.push({ k: 'box', p: [RIGHT + 0.09, 4.25, -0.8], s: [0.12, 0.14, 4.4], c: DARK })
  for (const z of [-3, -0.8, 1.4]) solid.push({ k: 'box', p: [RIGHT + 0.09, 2.45, z], s: [0.12, 3.6, 0.12], c: DARK })
  // 양옆 화단 (buildingDesign.ts 와 같은 위치)
  for (const sx of [-1, 1]) {
    solid.push({ k: 'box', p: [sx * 3.6, 0.45, FRONT + 0.75], s: [2.2, 0.9, 1.3], c: STONE })
    solid.push(...bush(sx * 3.6, FRONT + 0.75, 2.0, 1.1, 0.85, sx > 0 ? 3 : 1))
  }
  // 표지석 받침 + 생울타리
  solid.push({ k: 'box', p: [MX, 0.22, MZ], s: [3.2, 0.44, 1.7], c: '#d2d6dc' })
  solid.push(...bush(MX, MZ + 0.55, 3.0, 0.5, 0.4, 2))
  solid.push(...bush(MX - 1.25, MZ - 0.25, 0.5, 1.0, 0.4, 4))
  solid.push(...bush(MX + 1.25, MZ - 0.25, 0.5, 1.0, 0.4, 5))
  // 가로등
  for (const sx of [-1, 1]) {
    solid.push({ k: 'cyl', p: [sx * 6.3, 1.55, FRONT + 1.2], s: [0.2, 3.1, 0.2], c: '#2a2e35', seg: 6 })
    solid.push({ k: 'box', p: [sx * 6.3, 3.62, FRONT + 1.2], s: [0.72, 0.12, 0.72], c: '#2a2e35' })
    solid.push({ k: 'box', p: [sx * 6.3, 0.1, FRONT + 1.2], s: [0.5, 0.2, 0.5], c: '#2a2e35' })
  }
  const glow: Part[] = [{ k: 'box', p: [0, 3.76, FRONT + 1.6], s: [4.2, 0.05, 0.25], c: '#fff3c4' }] // 차양 아래 조명
  for (const sx of [-1, 1]) glow.push({ k: 'box', p: [sx * 6.3, 3.3, FRONT + 1.2], s: [0.5, 0.55, 0.5], c: '#ffe7a8' }) // 가로등 불빛
  for (const [dx, dz] of [
    [-1.45, 0.75],
    [1.45, 0.75],
    [-1.45, -0.75],
    [1.45, -0.75],
  ])
    glow.push({ k: 'box', p: [MX + dx, 0.5, MZ + dz], s: [0.14, 0.12, 0.14], c: '#ffe08a' }) // 화단 조명
  return { solid, glow }
}

// ---------------------------------------------------------------- 삼성전자

const SS_BLUE = '#1e4fd6'
const SS_MULLION = '#1f3657'
/** 정면 커튼월: x 범위, 칸 수 */
const SS_CURTAIN = { x0: -4.3, x1: 2.1, cols: 5 }
/** 오른쪽 면 유리 기둥: z 범위, 칸 수 */
const SS_SIDE = { z0: -3.1, z1: 1.5, cols: 2 }

function samsungParts(): { solid: Part[]; glow: Part[] } {
  const solid: Part[] = [
    { k: 'box', p: [0, 0.2, 0], s: [w + 0.6, 0.4, d + 0.6], c: STONE },
    { k: 'box', p: [0, (0.4 + TOP) / 2, 0], s: [w, TOP - 0.4, d], c: WHITE },
  ]
  const cw = (SS_CURTAIN.x1 - SS_CURTAIN.x0) / SS_CURTAIN.cols
  for (let i = 0; i <= SS_CURTAIN.cols; i++)
    solid.push({ k: 'box', p: [SS_CURTAIN.x0 + i * cw, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.08], s: [0.14, GLASS_H + 0.14, 0.14], c: SS_MULLION })
  for (let f = 0; f <= FLOORS; f++)
    solid.push({ k: 'box', p: [(SS_CURTAIN.x0 + SS_CURTAIN.x1) / 2, floorLine(f), FRONT + 0.08], s: [SS_CURTAIN.x1 - SS_CURTAIN.x0 + 0.14, 0.14, 0.14], c: SS_MULLION })
  const sw = (SS_SIDE.z1 - SS_SIDE.z0) / SS_SIDE.cols
  for (let i = 0; i <= SS_SIDE.cols; i++)
    solid.push({ k: 'box', p: [RIGHT + 0.08, (GLASS_Y0 + GLASS_Y1) / 2, SS_SIDE.z0 + i * sw], s: [0.14, GLASS_H + 0.14, 0.14], c: SS_MULLION })
  for (let f = 0; f <= FLOORS; f++)
    solid.push({ k: 'box', p: [RIGHT + 0.08, floorLine(f), (SS_SIDE.z0 + SS_SIDE.z1) / 2], s: [0.14, 0.14, SS_SIDE.z1 - SS_SIDE.z0 + 0.14], c: SS_MULLION })
  solid.push({ k: 'box', p: [RIGHT + 0.05, (LOBBY_H + TOP) / 2, SS_SIDE.z1 + 0.5], s: [0.12, TOP - LOBBY_H, 0.35], c: SS_BLUE }) // 파란 세로 띠
  solid.push({ k: 'box', p: [-1.0, TOP - 1.2, FRONT + 0.2], s: [8.5, 2.2, 0.55], c: SS_BLUE }) // 파란 간판대 (정면 대부분)
  solid.push(...roofRim('#f3f4f6'))
  solid.push({ k: 'box', p: [0.4, TOP + 0.9, -1], s: [4.6, 1.7, 3.8], c: '#d9dde3' })
  solid.push({ k: 'box', p: [0.4, TOP + 1.85, -1], s: [4.9, 0.22, 4.1], c: '#5d636c' })
  solid.push({ k: 'box', p: [-3, TOP + 0.45, 2.2], s: [1.2, 0.7, 1.2], c: '#b4bac2' }) // 실외기
  solid.push({ k: 'cyl', p: [3.4, TOP + 1.9, -2.4], s: [0.16, 3.8, 0.16], c: '#c9ced6', seg: 6 })
  // 표지석: 각진 회색 돌
  solid.push({ k: 'box', p: [MX, 1.2, MZ - 0.25], s: [2.3, 1.6, 0.5], c: '#8d939b' })
  solid.push({ k: 'box', p: [MX, 2.03, MZ - 0.25], s: [2.4, 0.08, 0.56], c: '#7a8088' })
  const glow: Part[] = [{ k: 'sphere', p: [3.4, TOP + 3.95, -2.4], s: [0.5, 0.5, 0.5], c: '#ff4a3d' }]
  return { solid, glow }
}

function SamsungOffice({ b }: { b: BuildingConfig }) {
  const parts = useMemo(() => {
    const body = samsungParts()
    const front = frontParts()
    return { solid: [...body.solid, ...front.solid], glow: [...body.glow, ...front.glow] }
  }, [])
  const mats = useMemo(
    () => ({
      tiles: [
        { mat: tileMat('#f7f9fc', '#d5dbe4', WALL_FRONT, w, TOP - 0.4), side: 'front', y0: 0.4, y1: TOP, out: 0.012, span: w },
        { mat: tileMat('#f7f9fc', '#d5dbe4', WALL_SIDE, d, TOP - 0.4), side: 'right', y0: 0.4, y1: TOP, out: 0.012, span: d },
      ] as WallPanel[],
      curtain: officeGlass(SS_CURTAIN.cols, FLOORS),
      side: officeGlass(SS_SIDE.cols, FLOORS),
      lobby: lobbyGlass('#ffffff', 2, 1),
      lobbySide: lobbyGlass('#f3ece0', 2, 1),
    }),
    [],
  )
  return (
    <>
      <Prop id={`office-${b.id}`} parts={parts.solid} glow={parts.glow} />
      <WallTiles panels={mats.tiles} />
      <mesh position={[(SS_CURTAIN.x0 + SS_CURTAIN.x1) / 2, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.03]} material={mats.curtain}>
        <planeGeometry args={[SS_CURTAIN.x1 - SS_CURTAIN.x0, GLASS_H]} />
      </mesh>
      <mesh position={[RIGHT + 0.03, (GLASS_Y0 + GLASS_Y1) / 2, (SS_SIDE.z0 + SS_SIDE.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={mats.side}>
        <planeGeometry args={[SS_SIDE.z1 - SS_SIDE.z0, GLASS_H]} />
      </mesh>
      <LobbyGlass lobby={mats.lobby} side={mats.lobbySide} />
      <mesh position={[-1.0, TOP - 1.2, FRONT + 0.48]}>
        <planeGeometry args={[7.0, 1.75]} />
        <meshBasicMaterial map={textTexture(b.name, { size: 96, width: 640, height: 160 })} transparent toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.0, FRONT + 1.91]}>
        <planeGeometry args={[3.2, 0.42]} />
        <meshBasicMaterial map={textTexture(b.name, { size: 70, width: 600, height: 84 })} transparent toneMapped={false} />
      </mesh>
      <mesh position={[MX, 1.25, MZ + 0.01]}>
        <planeGeometry args={[2.0, 0.62]} />
        <meshBasicMaterial map={textTexture(b.name, { size: 72, width: 420, height: 130, color: '#f5f6f8' })} transparent side={DoubleSide} />
      </mesh>
    </>
  )
}

// ---------------------------------------------------------------- SK하이닉스

const SK_LOBBY = '#a7adb5'
const SK_MULLION = '#2c5784'
/** 정면 띠 유리: x 범위, 칸 수 */
const SK_RIBBON = { x0: -4.4, x1: 4.4, cols: 8 }
/** 오른쪽 면 좁은 유리 기둥: z 범위 */
const SK_SIDE = { z0: 2.3, z1: 3.7 }

function skParts(): { solid: Part[]; glow: Part[] } {
  const solid: Part[] = [
    { k: 'box', p: [0, 0.2, 0], s: [w + 0.6, 0.4, d + 0.6], c: STONE },
    { k: 'box', p: [0, (0.4 + TOP) / 2, 0], s: [w, TOP - 0.4, d], c: WHITE },
    // 1층 회색 석재 (조금 두껍게 감싼다)
    { k: 'box', p: [0, (0.4 + LOBBY_H + 0.2) / 2, 0], s: [w + 0.14, LOBBY_H - 0.2, d + 0.14], c: SK_LOBBY },
  ]
  // 정면 띠 유리 창틀: 가는 세로 멀리언 + 층마다 튀어나온 흰 선반
  const cw = (SK_RIBBON.x1 - SK_RIBBON.x0) / SK_RIBBON.cols
  for (let i = 0; i <= SK_RIBBON.cols; i++)
    solid.push({ k: 'box', p: [SK_RIBBON.x0 + i * cw, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.07], s: [0.1, GLASS_H, 0.1], c: SK_MULLION })
  for (let f = 0; f <= FLOORS; f++)
    solid.push({ k: 'box', p: [0, floorLine(f), FRONT + 0.28], s: [w * 0.94, 0.2, 0.56], c: '#fbfbfc' })
  // 차양 위 짙은 간판판
  solid.push({ k: 'box', p: [0, 4.72, FRONT + 0.22], s: [4.8, 0.7, 0.36], c: '#33373e' })
  // 맨 위 흰 간판대 (전체 폭)
  solid.push({ k: 'box', p: [0, TOP - 1.25, FRONT + 0.15], s: [w + 0.1, 2.3, 0.5], c: '#fdfdfe' })
  // ---- 오른쪽 면
  // 좁은 유리 기둥 창틀
  for (const z of [SK_SIDE.z0, SK_SIDE.z1]) solid.push({ k: 'box', p: [RIGHT + 0.07, (GLASS_Y0 + GLASS_Y1) / 2, z], s: [0.12, GLASS_H + 0.12, 0.12], c: SK_MULLION })
  for (let f = 0; f <= FLOORS; f++) solid.push({ k: 'box', p: [RIGHT + 0.07, floorLine(f), (SK_SIDE.z0 + SK_SIDE.z1) / 2], s: [0.12, 0.12, SK_SIDE.z1 - SK_SIDE.z0 + 0.12], c: SK_MULLION })
  // 작은 네모 창 (층마다 하나)
  for (let f = 0; f < FLOORS; f++) {
    const y = (floorLine(f) + floorLine(f + 1)) / 2
    solid.push({ k: 'box', p: [RIGHT + 0.05, y, 0.5], s: [0.08, 0.95, 1.1], c: '#2c5784' })
    solid.push({ k: 'box', p: [RIGHT + 0.07, y, 0.5], s: [0.06, 0.75, 0.9], c: '#4d8fdc' })
  }
  // 주황(위)·빨강(아래) 세로 띠
  const mid = (LOBBY_H + TOP) / 2 + 0.6
  solid.push({ k: 'box', p: [RIGHT + 0.08, (mid + TOP - 0.3) / 2, -1.7], s: [0.14, TOP - 0.3 - mid, 0.6], c: SK_ORANGE })
  solid.push({ k: 'box', p: [RIGHT + 0.08, (LOBBY_H + 0.2 + mid) / 2, -1.7], s: [0.14, mid - LOBBY_H - 0.2, 0.6], c: SK_RED })
  solid.push({ k: 'box', p: [RIGHT + 0.08, (LOBBY_H + TOP) / 2, -1.15], s: [0.12, TOP - LOBBY_H - 0.4, 0.18], c: SK_RED })
  // 회색 루버 (뒤쪽)
  solid.push({ k: 'box', p: [RIGHT + 0.03, (LOBBY_H + TOP) / 2, -3.45], s: [0.06, TOP - LOBBY_H - 0.4, 2.3], c: '#7c838c' })
  for (let i = 0; i < 8; i++) solid.push({ k: 'box', p: [RIGHT + 0.1, (LOBBY_H + TOP) / 2, -4.5 + i * 0.3], s: [0.14, TOP - LOBBY_H - 0.4, 0.08], c: '#5b626b' })
  // ---- 옥상: 흰 난간, 짙은 기계실, 실외기, 안테나
  solid.push(...roofRim('#f3f4f6'))
  solid.push({ k: 'box', p: [-0.6, TOP + 1.05, -0.6], s: [5.8, 1.9, 4.8], c: '#6b717a' })
  solid.push({ k: 'box', p: [-0.6, TOP + 2.05, -0.6], s: [6.1, 0.2, 5.1], c: '#4f555d' })
  solid.push({ k: 'box', p: [3.1, TOP + 0.75, 1.9], s: [1.8, 1.3, 1.5], c: '#c3c8cf' }) // 실외기
  for (let i = 0; i < 4; i++) solid.push({ k: 'box', p: [4.02, TOP + 0.45 + i * 0.22, 1.9], s: [0.04, 0.06, 1.3], c: '#7d848d' }) // 실외기 그릴
  solid.push({ k: 'cyl', p: [3.4, TOP + 2.0, -2.6], s: [0.16, 4.0, 0.16], c: '#c9ced6', seg: 6 })
  // 표지석: 둥근 흰 돌
  solid.push({ k: 'round', p: [MX, 1.15, MZ - 0.25], s: [2.6, 1.5, 0.55], c: '#eceef1', rad: 0.22 })
  const glow: Part[] = [{ k: 'sphere', p: [3.4, TOP + 4.15, -2.6], s: [0.5, 0.5, 0.5], c: '#ff4a3d' }]
  return { solid, glow }
}

function SkOffice({ b }: { b: BuildingConfig }) {
  const parts = useMemo(() => {
    const body = skParts()
    const front = frontParts()
    return { solid: [...body.solid, ...front.solid], glow: [...body.glow, ...front.glow] }
  }, [])
  const mats = useMemo(
    () => ({
      tiles: [
        { mat: tileMat('#f7f9fc', '#d5dbe4', WALL_FRONT, w, TOP - LOBBY_H - 0.2), side: 'front', y0: LOBBY_H + 0.2, y1: TOP, out: 0.012, span: w },
        { mat: tileMat('#f7f9fc', '#d5dbe4', WALL_SIDE, d, TOP - LOBBY_H - 0.2), side: 'right', y0: LOBBY_H + 0.2, y1: TOP, out: 0.012, span: d },
        { mat: tileMat('#b3b9c1', '#8e959e', WALL_FRONT, w + 0.14, LOBBY_H - 0.2, 0.8), side: 'front', y0: 0.4, y1: LOBBY_H + 0.2, out: 0.075, span: w + 0.14 },
        { mat: tileMat('#b3b9c1', '#8e959e', WALL_SIDE, d + 0.14, LOBBY_H - 0.2, 0.8), side: 'right', y0: 0.4, y1: LOBBY_H + 0.2, out: 0.075, span: d + 0.14 },
      ] as WallPanel[],
      ribbon: officeGlass(SK_RIBBON.cols, FLOORS),
      side: officeGlass(2, FLOORS),
      lobby: lobbyGlass('#ffffff', 2, 1),
      lobbySide: lobbyGlass('#f3ece0', 2, 1),
    }),
    [],
  )
  return (
    <>
      <Prop id={`office-${b.id}`} parts={parts.solid} glow={parts.glow} />
      <WallTiles panels={mats.tiles} />
      <mesh position={[(SK_RIBBON.x0 + SK_RIBBON.x1) / 2, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.03]} material={mats.ribbon}>
        <planeGeometry args={[SK_RIBBON.x1 - SK_RIBBON.x0, GLASS_H]} />
      </mesh>
      <mesh position={[RIGHT + 0.03, (GLASS_Y0 + GLASS_Y1) / 2, (SK_SIDE.z0 + SK_SIDE.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={mats.side}>
        <planeGeometry args={[SK_SIDE.z1 - SK_SIDE.z0, GLASS_H]} />
      </mesh>
      <LobbyGlass lobby={mats.lobby} side={mats.lobbySide} out={0.09} />
      {/* 간판: 맨 위 흰 간판대, 차양 앞, 표지석 (글씨만, 로고 도형 없음) */}
      {/* 흰 간판대 면: 조명 영향 없이 새하얗게 (앞면, 오른쪽 끝면) */}
      <mesh position={[0, TOP - 1.25, FRONT + 0.405]}>
        <planeGeometry args={[w + 0.1, 2.3]} />
        <meshBasicMaterial color="#fdfdfe" />
      </mesh>
      <mesh position={[RIGHT + 0.055, TOP - 1.25, FRONT + 0.15]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.5, 2.3]} />
        <meshBasicMaterial color="#eef1f5" />
      </mesh>
      <mesh position={[0, TOP - 1.25, FRONT + 0.41]}>
        <planeGeometry args={[8.2, 1.9]} />
        <meshBasicMaterial map={multiColorTextTexture(SK_NAME, { size: 120, width: 820, height: 190 })} transparent toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.72, FRONT + 0.41]}>
        <planeGeometry args={[3.6, 0.55]} />
        <meshBasicMaterial map={multiColorTextTexture(SK_NAME, { size: 72, width: 600, height: 92 })} transparent toneMapped={false} />
      </mesh>
      <mesh position={[MX, 1.2, MZ + 0.04]}>
        <planeGeometry args={[2.2, 0.66]} />
        <meshBasicMaterial map={multiColorTextTexture(SK_NAME, { size: 76, width: 440, height: 132 })} transparent side={DoubleSide} />
      </mesh>
    </>
  )
}

/** 복셀 타일 한 칸 크기 (월드 단위) */
const TILE = 0.62
/** 외벽 타일 판: 조명 영향을 받지 않아(MeshBasic) 그늘진 면도 참고 이미지처럼 밝게 보인다. 면마다 살짝 다른 밝기 */
function tileMat(base: string, grout: string, tint: string, wx: number, hy: number, tile = TILE) {
  return new MeshBasicMaterial({ map: repeated(voxelTileTexture(base, grout), wx / (tile * 4), hy / (tile * 4)), color: tint })
}
type WallPanel = { mat: MeshBasicMaterial; side: 'front' | 'right'; y0: number; y1: number; out: number; span: number }
function WallTiles({ panels }: { panels: WallPanel[] }) {
  return (
    <>
      {panels.map((p, i) =>
        p.side === 'front' ? (
          <mesh key={i} position={[0, (p.y0 + p.y1) / 2, FRONT + p.out]} material={p.mat}>
            <planeGeometry args={[p.span, p.y1 - p.y0]} />
          </mesh>
        ) : (
          <mesh key={i} position={[RIGHT + p.out, (p.y0 + p.y1) / 2, 0]} rotation={[0, Math.PI / 2, 0]} material={p.mat}>
            <planeGeometry args={[p.span, p.y1 - p.y0]} />
          </mesh>
        ),
      )}
    </>
  )
}
const WALL_FRONT = '#ffffff'
const WALL_SIDE = '#e6ebf2' // 오른쪽 면은 조금 어둡게 (입체감)

/** 1층 유리 (정문 유리문, 오른쪽 면 큰 창): 따뜻한 로비 실내 */
function LobbyGlass({ lobby, side, out = 0.03 }: { lobby: MeshBasicMaterial; side: MeshBasicMaterial; out?: number }) {
  return (
    <>
      <mesh position={[0, 2.0, FRONT + out]} material={lobby}>
        <planeGeometry args={[4.8, 3.1]} />
      </mesh>
      <mesh position={[RIGHT + out + 0.02, 2.45, -0.8]} rotation={[0, Math.PI / 2, 0]} material={side}>
        <planeGeometry args={[4.4, 3.6]} />
      </mesh>
    </>
  )
}

/**
 * Blender 로 만든 사옥 (public/models/*_office.glb, tools/blender/office_glb.py).
 * 조명·그림자·간접광을 텍스처에 구워 넣었으므로 조명 없이(MeshBasic) 그대로 보여 준다. 그림자는 바닥에 드리운다.
 */
function OfficeGlb({ url }: { url: string }) {
  const { scene } = useModel(url)
  const model = useMemo(() => {
    const m = scene.clone(true)
    m.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const src = mesh.material as MeshStandardMaterial
      mesh.material = new MeshBasicMaterial({ map: src.map ?? src.emissiveMap, toneMapped: false })
      mesh.castShadow = true
    })
    return m
  }, [scene])
  return <primitive object={model} />
}

export function OfficeBuilding({ b }: { b: BuildingConfig }) {
  const sk = b.id === 'skhynix'
  // GLB 를 불러오는 동안이나 실패하면 코드로 만든 모델을 보여 준다
  return (
    <WithModel fallback={sk ? <SkOffice b={b} /> : <SamsungOffice b={b} />}>
      <OfficeGlb url={sk ? MODELS.skhynixOffice : MODELS.samsungOffice} />
    </WithModel>
  )
}
