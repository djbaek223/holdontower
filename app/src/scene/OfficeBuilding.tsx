import { useMemo } from 'react'
import { DoubleSide, MeshBasicMaterial } from 'three'
import type { BuildingConfig } from '../config/buildings'
import { BUILDING_SIZE, LOBBY_H } from './layout'
import { interiorTexture, officeGlassTexture, repeated } from './patterns'
import { textTexture } from './textTexture'
import { Prop, type Part } from './lowpoly'

/**
 * 낮은 사무동 (삼성전자). 참고 이미지: 흰 타일 외벽, 파란 유리 커튼월, 위쪽 파란 간판,
 * 정문 차양과 유리문, 계단 양옆 화단, 앞쪽 표지석, 가로등, 옥상 펜트하우스와 안테나.
 *
 * 마을 카메라는 +x·+z 쪽에서 내려다보므로 정면(+z, 정문)과 오른쪽 면(+x)을 자세히 만든다.
 * 바닥 크기는 다른 빌딩과 같은 10×10 이라 충돌 영역·입구 위치는 그대로다.
 * 정문 앞 장식의 충돌 영역은 buildingDesign.ts 의 OFFICE_FRONT_BLOCKS 와 맞춘다.
 * 층 수와 높이는 무관하다 (평단가 층은 엘리베이터·층 표시로 보여 준다).
 */

const { w, d } = BUILDING_SIZE
const FRONT = d / 2
const RIGHT = w / 2
const FLOORS = 4 // 로비 위 사무실 층
const FLOOR_H = 2.4
const GLASS_Y0 = LOBBY_H + 0.6
const GLASS_Y1 = LOBBY_H + FLOORS * FLOOR_H - 0.4
const TOP = LOBBY_H + FLOORS * FLOOR_H + 2.4 // 간판대 위 = 지붕

const WHITE = '#f6f8fb'
const TILE_LINE = '#d9dee6'
const MULLION = '#1f3657'
const BLUE = '#1e4fd6'
const STONE = '#c5cad2'
const DARK = '#2b2f36'
const LEAF = ['#4caf50', '#5cbf4a', '#43a047']

/** 정면 커튼월: x 범위, 칸 수 */
const CURTAIN = { x0: -4.3, x1: 2.1, cols: 5 }
/** 오른쪽 면 유리 기둥: z 범위, 칸 수 */
const SIDE = { z0: -3.1, z1: 1.5, cols: 2 }

/** 위층 파란 유리 (텍스처 한 장에 2×2 칸) */
const officeGlass = (cols: number, rows: number) => new MeshBasicMaterial({ map: repeated(officeGlassTexture(), cols / 2, rows / 2) })
/** 1층 로비 유리: 따뜻한 실내 */
const lobbyGlass = (tint: string, rx: number, ry: number) => new MeshBasicMaterial({ map: repeated(interiorTexture(), rx, ry), color: tint })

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

function officeParts(): { solid: Part[]; glow: Part[] } {
  const solid: Part[] = [
    // 받침, 1층, 위층 몸체 (흰 타일)
    { k: 'box', p: [0, 0.2, 0], s: [w + 0.6, 0.4, d + 0.6], c: STONE },
    { k: 'box', p: [0, (0.4 + TOP) / 2, 0], s: [w, TOP - 0.4, d], c: WHITE },
  ]
  // 타일 줄눈: 층마다 가로 띠 (정면·오른쪽 면)
  for (let f = 0; f <= FLOORS; f++) {
    const y = LOBBY_H + f * FLOOR_H
    solid.push({ k: 'box', p: [0, y, FRONT + 0.02], s: [w, 0.08, 0.06], c: TILE_LINE })
    solid.push({ k: 'box', p: [RIGHT + 0.02, y, 0], s: [0.06, 0.08, d], c: TILE_LINE })
  }
  // 모서리 기둥 (조금 튀어나온 흰 기둥)
  for (const sx of [-1, 1]) solid.push({ k: 'box', p: [sx * (RIGHT - 0.3), TOP / 2, FRONT - 0.3], s: [0.8, TOP, 0.8], c: '#f6f7f9' })
  solid.push({ k: 'box', p: [RIGHT - 0.3, TOP / 2, -FRONT + 0.3], s: [0.8, TOP, 0.8], c: '#f6f7f9' })

  // 정면 커튼월 창틀 (세로·가로 멀리언)
  const cw = (CURTAIN.x1 - CURTAIN.x0) / CURTAIN.cols
  for (let i = 0; i <= CURTAIN.cols; i++)
    solid.push({ k: 'box', p: [CURTAIN.x0 + i * cw, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.08], s: [0.14, GLASS_Y1 - GLASS_Y0 + 0.14, 0.14], c: MULLION })
  for (let f = 0; f <= FLOORS; f++) {
    const y = GLASS_Y0 + ((GLASS_Y1 - GLASS_Y0) / FLOORS) * f
    solid.push({ k: 'box', p: [(CURTAIN.x0 + CURTAIN.x1) / 2, y, FRONT + 0.08], s: [CURTAIN.x1 - CURTAIN.x0 + 0.14, 0.14, 0.14], c: MULLION })
  }
  // 오른쪽 면 유리 기둥 창틀
  const sw = (SIDE.z1 - SIDE.z0) / SIDE.cols
  for (let i = 0; i <= SIDE.cols; i++)
    solid.push({ k: 'box', p: [RIGHT + 0.08, (GLASS_Y0 + GLASS_Y1) / 2, SIDE.z0 + i * sw], s: [0.14, GLASS_Y1 - GLASS_Y0 + 0.14, 0.14], c: MULLION })
  for (let f = 0; f <= FLOORS; f++) {
    const y = GLASS_Y0 + ((GLASS_Y1 - GLASS_Y0) / FLOORS) * f
    solid.push({ k: 'box', p: [RIGHT + 0.08, y, (SIDE.z0 + SIDE.z1) / 2], s: [0.14, 0.14, SIDE.z1 - SIDE.z0 + 0.14], c: MULLION })
  }
  // 오른쪽 면 파란 세로 띠 (유리 기둥 앞쪽)
  solid.push({ k: 'box', p: [RIGHT + 0.05, (LOBBY_H + TOP) / 2, SIDE.z1 + 0.5], s: [0.12, TOP - LOBBY_H, 0.35], c: BLUE })

  // 위쪽 파란 간판대 (정면 왼쪽 2/3, 살짝 튀어나옴)
  solid.push({ k: 'box', p: [-1.3, TOP - 1.2, FRONT + 0.2], s: [7.9, 2.2, 0.55], c: BLUE })
  // 지붕: 난간과 옥상 바닥, 펜트하우스, 안테나
  solid.push({ k: 'box', p: [0, TOP + 0.05, 0], s: [w, 0.1, d], c: '#6b7078' })
  for (const [x, z, sx, sz] of [
    [0, FRONT - 0.15, w, 0.3],
    [0, -FRONT + 0.15, w, 0.3],
    [RIGHT - 0.15, 0, 0.3, d],
    [-RIGHT + 0.15, 0, 0.3, d],
  ] as const)
    solid.push({ k: 'box', p: [x, TOP + 0.35, z], s: [sx, 0.6, sz], c: '#f3f4f6' })
  solid.push({ k: 'box', p: [0.4, TOP + 0.9, -1], s: [4.6, 1.7, 3.8], c: '#d9dde3' })
  solid.push({ k: 'box', p: [0.4, TOP + 1.85, -1], s: [4.9, 0.22, 4.1], c: '#5d636c' })
  solid.push({ k: 'box', p: [-3, TOP + 0.45, 2.2], s: [1.2, 0.7, 1.2], c: '#b4bac2' }) // 실외기
  solid.push({ k: 'cyl', p: [3.4, TOP + 1.9, -2.4], s: [0.16, 3.8, 0.16], c: '#c9ced6', seg: 6 })

  // ---- 1층 정문
  // 유리문 창틀
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) solid.push({ k: 'box', p: [x, 2.0, FRONT + 0.07], s: [0.12, 3.2, 0.12], c: DARK })
  solid.push({ k: 'box', p: [0, 3.55, FRONT + 0.07], s: [4.9, 0.14, 0.14], c: DARK })
  // 차양 (어두운 판) + 아래 조명 띠는 glow
  solid.push({ k: 'box', p: [0, 4.0, FRONT + 0.95], s: [5.8, 0.45, 1.9], c: DARK })
  // 계단 두 칸
  solid.push({ k: 'box', p: [0, 0.12, FRONT + 1.05], s: [5.2, 0.24, 1.3], c: '#cfd3d9' })
  solid.push({ k: 'box', p: [0, 0.3, FRONT + 0.6], s: [5.2, 0.2, 0.6], c: '#dadde2' })
  solid.push({ k: 'box', p: [0, 0.42, FRONT + 0.35], s: [2.4, 0.03, 0.45], c: '#3a3f47' }) // 발판
  // 오른쪽 면 1층 큰 창틀
  solid.push({ k: 'box', p: [RIGHT + 0.07, 4.25, -0.8], s: [0.12, 0.14, 4.4], c: DARK })
  for (const z of [-3, -0.8, 1.4]) solid.push({ k: 'box', p: [RIGHT + 0.07, 2.45, z], s: [0.12, 3.6, 0.12], c: DARK })

  // ---- 정문 앞: 화단 두 개 (buildingDesign.ts 와 같은 위치)
  for (const sx of [-1, 1]) {
    solid.push({ k: 'box', p: [sx * 3.6, 0.45, FRONT + 0.75], s: [2.2, 0.9, 1.3], c: STONE })
    solid.push(...bush(sx * 3.6, FRONT + 0.75, 2.0, 1.1, 0.85, sx > 0 ? 3 : 1))
  }
  // 표지석 + 생울타리 화단 (정문 오른쪽 앞)
  const mx = 4.8
  const mz = FRONT + 3.15
  solid.push({ k: 'box', p: [mx, 0.22, mz], s: [3.2, 0.44, 1.7], c: '#d2d6dc' })
  solid.push(...bush(mx, mz + 0.55, 3.0, 0.5, 0.4, 2))
  solid.push(...bush(mx - 1.25, mz - 0.25, 0.5, 1.0, 0.4, 4))
  solid.push(...bush(mx + 1.25, mz - 0.25, 0.5, 1.0, 0.4, 5))
  solid.push({ k: 'box', p: [mx, 1.2, mz - 0.25], s: [2.3, 1.6, 0.5], c: '#8d939b' })
  solid.push({ k: 'box', p: [mx, 2.03, mz - 0.25], s: [2.4, 0.08, 0.56], c: '#7a8088' })
  // 가로등 (기둥, 머리 갓)
  for (const sx of [-1, 1]) {
    solid.push({ k: 'cyl', p: [sx * 6.3, 1.55, FRONT + 1.2], s: [0.2, 3.1, 0.2], c: '#2a2e35', seg: 6 })
    solid.push({ k: 'box', p: [sx * 6.3, 3.62, FRONT + 1.2], s: [0.72, 0.12, 0.72], c: '#2a2e35' })
    solid.push({ k: 'box', p: [sx * 6.3, 0.1, FRONT + 1.2], s: [0.5, 0.2, 0.5], c: '#2a2e35' })
  }

  const glow: Part[] = [
    { k: 'sphere', p: [3.4, TOP + 3.95, -2.4], s: [0.5, 0.5, 0.5], c: '#ff4a3d' }, // 안테나 불빛
    { k: 'box', p: [0, 3.76, FRONT + 1.6], s: [4.2, 0.05, 0.25], c: '#fff3c4' }, // 차양 아래 조명
  ]
  for (const sx of [-1, 1]) glow.push({ k: 'box', p: [sx * 6.3, 3.3, FRONT + 1.2], s: [0.5, 0.55, 0.5], c: '#ffe7a8' }) // 가로등 불빛
  for (const [dx, dz] of [
    [-1.45, 0.75],
    [1.45, 0.75],
    [-1.45, -0.75],
    [1.45, -0.75],
  ])
    glow.push({ k: 'box', p: [mx + dx, 0.5, mz + dz], s: [0.14, 0.12, 0.14], c: '#ffe08a' }) // 화단 조명
  return { solid, glow }
}

export function OfficeBuilding({ b }: { b: BuildingConfig }) {
  const { solid, glow } = useMemo(() => officeParts(), [])
  const mats = useMemo(
    () => ({
      // 위층 유리: 파란 유리 너머 불 켜진 사무실
      curtain: officeGlass(CURTAIN.cols, FLOORS),
      side: officeGlass(SIDE.cols, FLOORS),
      // 1층 로비: 따뜻한 실내
      lobby: lobbyGlass('#fff1d6', 2, 1),
      lobbySide: lobbyGlass('#f6e8cc', 2, 1),
    }),
    [],
  )
  const glassH = GLASS_Y1 - GLASS_Y0
  return (
    <>
      <Prop id={`office-${b.id}`} parts={solid} glow={glow} />
      {/* 유리 (실내가 보이는 판) */}
      <mesh position={[(CURTAIN.x0 + CURTAIN.x1) / 2, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.03]} material={mats.curtain}>
        <planeGeometry args={[CURTAIN.x1 - CURTAIN.x0, glassH]} />
      </mesh>
      <mesh position={[RIGHT + 0.03, (GLASS_Y0 + GLASS_Y1) / 2, (SIDE.z0 + SIDE.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={mats.side}>
        <planeGeometry args={[SIDE.z1 - SIDE.z0, glassH]} />
      </mesh>
      <mesh position={[0, 2.0, FRONT + 0.03]} material={mats.lobby}>
        <planeGeometry args={[4.8, 3.1]} />
      </mesh>
      <mesh position={[RIGHT + 0.03, 2.45, -0.8]} rotation={[0, Math.PI / 2, 0]} material={mats.lobbySide}>
        <planeGeometry args={[4.4, 3.6]} />
      </mesh>
      {/* 간판: 위쪽 파란 간판대, 차양 앞, 표지석 */}
      <mesh position={[-1.3, TOP - 1.2, FRONT + 0.48]}>
        <planeGeometry args={[6.6, 1.65]} />
        <meshBasicMaterial map={textTexture(b.name, { size: 96, width: 640, height: 160 })} transparent toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.0, FRONT + 1.91]}>
        <planeGeometry args={[3.2, 0.42]} />
        <meshBasicMaterial map={textTexture(b.name, { size: 70, width: 600, height: 84 })} transparent toneMapped={false} />
      </mesh>
      <mesh position={[4.8, 1.25, FRONT + 3.15 + 0.01]}>
        <planeGeometry args={[2.0, 0.62]} />
        <meshBasicMaterial map={textTexture(b.name, { size: 72, width: 420, height: 130, color: '#f5f6f8' })} transparent side={DoubleSide} />
      </mesh>
    </>
  )
}
