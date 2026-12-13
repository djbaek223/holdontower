import type { Vector3 } from 'three'
import { BUILDINGS } from '../config/buildings'
import { BUILDING_SIZE } from './layout'
import { officeFrontObstacles } from './buildingDesign'
import { hash, type Placement, type V3 } from './lowpoly'

/**
 * 떠 있는 섬 마을 배치도.
 * 정면(+Z)이 카메라 쪽. 가운데 광장을 중심으로 건물을 두르고,
 * 앞으로 건물을 더 지을 빈 부지(PLOTS)를 길과 이어서 남겨 둔다.
 * 좌표 단위 1 ≈ 1m, 지면 높이 y = 0.
 */

/** 섬 윤곽 (둥근 사각형). 처음 섬(58×46)보다 면적 약 5배 */
export const ISLAND = { halfX: 128, halfZ: 101, corner: 34 }

export type Rect = { x0: number; x1: number; z0: number; z1: number }
const rect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 })
export const inRect = (x: number, z: number, r: Rect, pad = 0) =>
  x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad

// ---------- 길 (돌 포장) ----------
// 가로 길 4개(뒷길·큰길·앞길·남쪽 길) + 세로 길 3개(가운데·서쪽·동쪽). 빌딩은 모두 길을 보고(+z) 선다.

export const PLAZA = rect(-20, 20, -16, 16)
const STREETS: Rect[] = [
  rect(-4, 4, -59, -16), // 시청 앞길
  rect(-4, 4, 16, 92), // 남쪽 큰길
  rect(-116, 116, -4, 4), // 동서 큰길
  rect(-104, 112, -34, -28), // 뒷길 (북쪽 빌딩들 앞)
  rect(-108, 116, 40, 46), // 앞길
  rect(-104, 76, 74, 80), // 남쪽 길
  rect(-66, -60, -34, 80), // 서쪽 길
  rect(80, 86, -34, 46), // 동쪽 길
]
/** 빌딩 정문 앞마당: 정문에서 앞의 가로 길까지 이어지는 포장 */
const YARDS: Rect[] = BUILDINGS.map((b) => {
  const [cx, cz] = b.position
  const front = cz + BUILDING_SIZE.d / 2
  const street = STREETS.filter((r) => r.x1 - r.x0 > r.z1 - r.z0 && cx >= r.x0 && cx <= r.x1 && r.z0 >= front - 0.01).sort((p, q) => p.z0 - q.z0)[0]
  return rect(cx - 4, cx + 4, front - 0.5, street ? street.z0 : front + 4)
})

export const PATHS: Rect[] = [PLAZA, ...STREETS, ...YARDS]
export const isPath = (x: number, z: number, pad = 0) => PATHS.some((r) => inRect(x, z, r, pad))

// ---------- 랜드마크와 건물 ----------

export const TOWN_HALL = { p: [0, 0, -66] as V3, w: 18, d: 13 }
export const WINDMILL: Placement = { p: [-102, 0, -16] }
export const FOUNTAIN: Placement = { p: [0, 0, 0] }

export type HouseKind = 'blue' | 'orange' | 'green'
export const HOUSES: (Placement & { roof: HouseKind })[] = [
  { p: [-40, 0, -11.5], roof: 'blue' },
  { p: [64, 0, -11.5], roof: 'orange' },
  { p: [-40, 0, 52.5], roof: 'green' },
]
export const CAFE: Placement = { p: [62, 0, 33.5] }
export type StallColor = 'red' | 'blue' | 'purple' | 'green'
export const STALLS: (Placement & { color: StallColor })[] = [
  { p: [-52, 0, 36.5], color: 'red' },
  { p: [-45.5, 0, 36.5], color: 'blue' },
  { p: [-39, 0, 36.5], color: 'purple' },
  { p: [-32.5, 0, 36.5], color: 'green' },
]
export const GARDEN = { p: [-82, 0, 88] as V3, w: 18, d: 9 }
export const SIGNBOARD: Placement = { p: [-11, 0, -20] }
export const NEWS_BOARD: Placement = { p: [11, 0, -20] }

// ---------- 빈 부지 (앞으로 건물을 지을 자리) ----------

export type Plot = Rect & { id: string; size: 'M' | 'L'; /** 길과 맞닿은 쪽 (입구) */ open: 'n' | 's' | 'e' | 'w' }
/** 지금은 빈 부지 없이 빌딩·숲으로 채운다 */
export const PLOTS: Plot[] = []

// ---------- 소품 배치 ----------

export const BENCHES: Placement[] = [
  { p: [-11, 0, 11], r: 0 },
  { p: [11, 0, 11], r: 0 },
  { p: [-16, 0, -3], r: Math.PI / 2 },
  { p: [16, 0, -3], r: -Math.PI / 2 },
  { p: [-11, 0, -12], r: Math.PI },
  { p: [11, 0, -12], r: Math.PI },
  { p: [-7, 0, 60], r: Math.PI / 2 },
  { p: [7, 0, 60], r: -Math.PI / 2 },
  { p: [-30, 0, 48.5], r: 0 },
  { p: [44, 0, 48.5], r: 0 },
  { p: [-90, 0, 6.5], r: 0 },
  { p: [100, 0, 6.5], r: 0 },
]

/** 가로등: 길을 따라 일정한 간격으로 (양쪽 번갈아) */
export const LAMPS: Placement[] = (() => {
  const out: Placement[] = []
  const near = (x: number, z: number) => out.some((l) => Math.hypot(l.p[0] - x, l.p[2] - z) < 9)
  const add = (x: number, z: number) => {
    if (!near(x, z)) out.push({ p: [x, 0, z] })
  }
  for (const [x, z] of [
    [-19, -15],
    [19, -15],
    [-19, 15],
    [19, 15],
  ])
    add(x, z)
  for (const r of STREETS) {
    const horiz = r.x1 - r.x0 > r.z1 - r.z0
    const len = horiz ? r.x1 - r.x0 : r.z1 - r.z0
    for (let t = 8, k = 0; t < len - 4; t += 16, k++) {
      const side = k % 2 ? 1 : -1
      const x = horiz ? r.x0 + t : side > 0 ? r.x1 + 0.9 : r.x0 - 0.9
      const z = horiz ? (side > 0 ? r.z1 + 0.9 : r.z0 - 0.9) : r.z0 + t
      if (inRect(x, z, PLAZA, 1)) continue
      add(x, z)
    }
  }
  return out
})()

/** 꽃밭 (집 앞, 광장 모서리, 길가) */
export const FLOWER_BEDS: Placement[] = [
  [-17, -19.5],
  [17, -19.5],
  [-23, 13],
  [23, 13],
  [-23, -13],
  [23, -13],
  [-7, -24],
  [7, -24],
  [-48, -6.5],
  [-32, -6.5],
  [56, -6.5],
  [72, -6.5],
  [-48, 49],
  [-32, 49],
  [54, 38],
  [70, 38],
  [-7, 70],
  [7, 70],
  [-7, 36],
  [7, 36],
].map(([x, z], i) => ({ p: [x, 0, z] as V3, r: (i % 2) * Math.PI }))

// ---------- 충돌 영역 ----------

const around = (x: number, z: number, hw: number, hd: number): Rect => rect(x - hw, x + hw, z - hd, z + hd)

export const OBSTACLES: Rect[] = [
  ...BUILDINGS.map((b) => around(b.position[0], b.position[1], BUILDING_SIZE.w / 2, BUILDING_SIZE.d / 2)),
  ...BUILDINGS.flatMap(officeFrontObstacles), // 낮은 사무동 정문 앞 화단·표지석·가로등
  around(TOWN_HALL.p[0], TOWN_HALL.p[2], TOWN_HALL.w / 2, TOWN_HALL.d / 2),
  around(WINDMILL.p[0], WINDMILL.p[2], 4, 4),
  around(FOUNTAIN.p[0], FOUNTAIN.p[2], 4.6, 4.6),
  ...HOUSES.map((h) => around(h.p[0], h.p[2], 5.2, 4.2)),
  around(CAFE.p[0], CAFE.p[2], 5.2, 4.2),
  ...STALLS.map((s) => around(s.p[0], s.p[2], 2.6, 1.6)),
  around(GARDEN.p[0], GARDEN.p[2], GARDEN.w / 2, GARDEN.d / 2),
  around(SIGNBOARD.p[0], SIGNBOARD.p[2], 3.6, 0.6),
  around(NEWS_BOARD.p[0], NEWS_BOARD.p[2], 3.2, 0.6),
]

/** 섬 위 걸을 수 있는 범위 */
export function onIsland(x: number, z: number, margin = 5) {
  const hx = ISLAND.halfX - margin
  const hz = ISLAND.halfZ - margin
  const r = Math.max(ISLAND.corner - margin, 1)
  const dx = Math.max(Math.abs(x) - (hx - r), 0)
  const dz = Math.max(Math.abs(z) - (hz - r), 0)
  return Math.abs(x) <= hx && Math.abs(z) <= hz && Math.hypot(dx, dz) <= r
}

/** 캐릭터가 서 있을 수 있는 곳인가 (섬 안이고, 건물·시설에서 캐릭터 반지름만큼 떨어져 있음). 탭 이동 가능 여부 판정용 */
export function isWalkable(x: number, z: number) {
  return onIsland(x, z) && !OBSTACLES.some((o) => inRect(x, z, o, 0.58))
}

/** 캐릭터를 건물 밖·섬 안으로 밀어낸다 */
export function resolveCollisions(p: Vector3, radius = 0.6) {
  for (const o of OBSTACLES) {
    const x0 = o.x0 - radius
    const x1 = o.x1 + radius
    const z0 = o.z0 - radius
    const z1 = o.z1 + radius
    if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) {
      const d = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z]
      const m = Math.min(...d)
      if (m === d[0]) p.x = x0
      else if (m === d[1]) p.x = x1
      else if (m === d[2]) p.z = z0
      else p.z = z1
    }
  }
  // 섬 가장자리 밖이면 중심 쪽으로 당긴다
  for (let i = 0; i < 20 && !onIsland(p.x, p.z); i++) {
    p.x *= 0.98
    p.z *= 0.98
  }
}

// ---------- 나무·덤불 (빈 곳에 자연스럽게) ----------

const occupied = (x: number, z: number, pad: number) =>
  isPath(x, z, pad) ||
  OBSTACLES.some((o) => inRect(x, z, o, pad)) ||
  PLOTS.some((o) => inRect(x, z, o, pad)) ||
  LAMPS.some((l) => Math.hypot(l.p[0] - x, l.p[2] - z) < pad + 1) ||
  FLOWER_BEDS.some((l) => Math.hypot(l.p[0] - x, l.p[2] - z) < pad + 1.5)

export type TreeKind = 'round' | 'tall' | 'pine'
export const TREES: (Placement & { kind: TreeKind })[] = []
export const BUSHES: Placement[] = []
;(() => {
  for (let x = -ISLAND.halfX; x <= ISLAND.halfX; x += 4.5) {
    for (let z = -ISLAND.halfZ; z <= ISLAND.halfZ; z += 4.5) {
      const jx = x + (hash(x, z, 4) - 0.5) * 3
      const jz = z + (hash(x, z, 5) - 0.5) * 3
      if (!onIsland(jx, jz, 3.5)) continue
      const h = hash(x, z, 3)
      // 가장자리와 뒤편은 숲, 안쪽은 듬성듬성 (빈 공간을 남긴다)
      const edgeDist = Math.min(ISLAND.halfX - Math.abs(jx), ISLAND.halfZ - Math.abs(jz))
      const density = edgeDist < 16 ? 0.62 : jz < -70 ? 0.55 : 0.3
      if (h > density) continue
      if (occupied(jx, jz, 2.6)) {
        if (!occupied(jx, jz, 1) && h < density * 0.5) BUSHES.push({ p: [jx, 0, jz], r: h * 6, s: 0.8 + h })
        continue
      }
      const kind: TreeKind = jz < -70 || h < density * 0.25 ? 'pine' : h < density * 0.6 ? 'round' : 'tall'
      TREES.push({ p: [jx, 0, jz], r: hash(x, z, 6) * Math.PI * 2, s: 0.85 + hash(x, z, 7) * 0.4, kind })
    }
  }
})()

/** NPC가 걸어 다닐 목적지 후보 (길 위) */
export function randomPathPoint(seed: number): [number, number] {
  for (let i = 0; i < 40; i++) {
    const r = PATHS[Math.floor(hash(seed, i, 21) * PATHS.length)]
    const x = r.x0 + 1 + hash(seed, i, 22) * Math.max(0, r.x1 - r.x0 - 2)
    const z = r.z0 + 1 + hash(seed, i, 23) * Math.max(0, r.z1 - r.z0 - 2)
    if (!OBSTACLES.some((o) => inRect(x, z, o, 1))) return [x, z]
  }
  return [0, 8]
}
