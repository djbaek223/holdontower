import { useMemo, type ReactNode } from 'react'
import { DoubleSide, MeshBasicMaterial, type Texture } from 'three'
import type { BuildingConfig } from '../config/buildings'
import { BUILDING_SIZE, LOBBY_H } from './layout'
import { interiorTexture, officeGlassTexture, repeated, voxelTileTexture } from './patterns'
import { multiColorTextTexture, textTexture } from './textTexture'
import { Prop, type Part } from './lowpoly'

/**
 * 기업 사옥 타워 (design: 'office'). 삼성전자·SK하이닉스가 같은 설계 언어를 쓰고 브랜드 색과 간판만 다르다.
 *  - 8층: 유리 로비(1층) + 사무실 7개 층 + 맨 위 간판대
 *  - 흰 복셀 타일 외벽, 정면 파란 유리 커튼월(6칸 단순 분할)과 층마다 은색 띠, 오른쪽 면 유리 띠
 *  - 투명 유리 로비, 정문 차양과 그 위 작은 간판, 계단·발판, 양옆 화단, 오른쪽 앞 표지석, 가로등
 *  - 같은 옥상: 흰 난간, 은색 펜트하우스, 실외기 두 대, 빨간 불 안테나
 *  - 브랜드: 삼성전자 = 파란 간판대에 흰 "삼성전자"·파란 세로 띠 / SK하이닉스 = 흰 간판대에 "SK"(빨강)·"hynix"(주황)·빨강/주황 세로 띠
 * 회사 로고 도형은 그리지 않고 이름 글씨만 쓴다.
 *
 * 카메라는 +x·+z 쪽에서 내려다보므로 정면(+z, 정문)과 오른쪽 면(+x)을 자세히 만든다.
 * 바닥 크기는 10×10 이라 마을 충돌 영역·입구 위치는 그대로다. 정문 앞 장식의 충돌 영역은
 * buildingDesign.ts 의 OFFICE_FRONT_BLOCKS 와 맞춘다. 층 수와 높이는 평단가 층과 무관하다.
 */

const { w, d } = BUILDING_SIZE
const FRONT = d / 2
const RIGHT = w / 2
const FLOORS = 7 // 로비 위 사무실 층
const FLOOR_H = 2.4
const BODY_Y0 = LOBBY_H + 0.4 // 로비 위 띠(은색) 위부터 타일 외벽
const GLASS_Y0 = LOBBY_H + 0.8
const GLASS_Y1 = LOBBY_H + 0.4 + FLOORS * FLOOR_H
const GLASS_H = GLASS_Y1 - GLASS_Y0
const SIGN_H = 2.6
const TOP = GLASS_Y1 + 0.4 + SIGN_H // 지붕
const SIGN_Y = TOP - SIGN_H / 2 - 0.15
const floorLine = (f: number) => GLASS_Y0 + (GLASS_H / FLOORS) * f

/** 정면 커튼월과 오른쪽 면 유리 띠 */
const CURTAIN = { x0: -4.2, x1: 4.2, cols: 6 }
const SIDE = { z0: -2.6, z1: 2.6, cols: 4 }

const WHITE = '#f6f8fb'
const SILVER = '#c9d0d8'
const STONE = '#c5cad2'
const DARK = '#2b2f36'
const LEAF = ['#4caf50', '#5cbf4a', '#43a047']
/** 표지석 자리 (정문 오른쪽 앞) */
const MX = 4.8
const MZ = FRONT + 3.15

type Theme = {
  /** 창틀 색 */
  mullion: string
  /** 큰 간판대 면 색 (조명 영향 없이) */
  signFace: string
  signTex: () => Texture
  /** 정문 위 작은 간판 */
  smallSignFace: string
  smallSignTex: () => Texture
  /** 오른쪽 면 세로 띠: [z, 아래 y, 위 y, 색, 폭] */
  stripes: [number, number, number, string, number][]
  /** 표지석 */
  monument: Part
  monumentTex: () => Texture
}

const SK_RED = '#e8253d'
const SK_ORANGE = '#f47a20'
const SK_NAME = [
  { text: 'SK', color: SK_RED },
  { text: 'hynix', color: SK_ORANGE },
]
const SS_BLUE = '#1d4fd8'

const themeOf = (b: BuildingConfig): Theme =>
  b.id === 'skhynix'
    ? {
        mullion: '#2c4f7c',
        signFace: '#fdfdfe',
        signTex: () => multiColorTextTexture(SK_NAME, { size: 130, width: 900, height: 210 }),
        smallSignFace: '#2f3339',
        smallSignTex: () => multiColorTextTexture(SK_NAME, { size: 76, width: 600, height: 96 }),
        stripes: [
          [-3.6, BODY_Y0, (BODY_Y0 + TOP) / 2 + 0.8, SK_RED, 0.55],
          [-3.6, (BODY_Y0 + TOP) / 2 + 0.8, TOP - 0.3, SK_ORANGE, 0.55],
          [-3.05, BODY_Y0, TOP - 0.3, SK_RED, 0.16],
        ],
        monument: { k: 'round', p: [MX, 1.15, MZ - 0.25], s: [2.6, 1.5, 0.55], c: '#eceef1', rad: 0.22 },
        monumentTex: () => multiColorTextTexture(SK_NAME, { size: 76, width: 440, height: 132 }),
      }
    : {
        mullion: '#1e3a66',
        signFace: SS_BLUE,
        signTex: () => textTexture(b.name, { size: 130, width: 760, height: 210 }),
        smallSignFace: SS_BLUE,
        smallSignTex: () => textTexture(b.name, { size: 74, width: 600, height: 96 }),
        stripes: [[3.1, BODY_Y0, TOP - 0.3, SS_BLUE, 0.3]],
        monument: { k: 'box', p: [MX, 1.2, MZ - 0.25], s: [2.3, 1.6, 0.5], c: '#8d939b' },
        monumentTex: () => textTexture(b.name, { size: 72, width: 420, height: 130, color: '#f5f6f8' }),
      }

/** 작은 블록 덤불 (화단·생울타리) */
export function bush(x: number, z: number, wx: number, wz: number, y: number, seed: number): Part[] {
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

function towerParts(t: Theme): { solid: Part[]; glow: Part[] } {
  const solid: Part[] = [
    { k: 'box', p: [0, 0.2, 0], s: [w + 0.6, 0.4, d + 0.6], c: STONE }, // 받침
    { k: 'box', p: [0, (BODY_Y0 + TOP) / 2, 0], s: [w, TOP - BODY_Y0, d], c: WHITE }, // 사무실 층 몸체
    { k: 'box', p: [0, (0.4 + LOBBY_H) / 2, 0], s: [w - 0.6, LOBBY_H - 0.4, d - 0.6], c: '#e9e4d8' }, // 로비 실내 (유리 안쪽)
    { k: 'box', p: [0, LOBBY_H + 0.2, 0], s: [w + 0.2, 0.4, d + 0.2], c: SILVER }, // 로비 위 은색 띠
  ]
  // 로비 기둥 (네 모서리) + 유리 칸막이
  for (const [x, z] of [
    [-RIGHT + 0.25, FRONT - 0.25],
    [RIGHT - 0.25, FRONT - 0.25],
    [RIGHT - 0.25, -FRONT + 0.25],
  ])
    solid.push({ k: 'box', p: [x, (0.4 + LOBBY_H) / 2, z], s: [0.5, LOBBY_H - 0.4, 0.5], c: SILVER })
  for (const x of [-2.9, -1.45, 1.45, 2.9]) solid.push({ k: 'box', p: [x, (0.4 + LOBBY_H) / 2, FRONT - 0.25], s: [0.1, LOBBY_H - 0.4, 0.1], c: DARK })
  for (const z of [-2.5, 0, 2.5]) solid.push({ k: 'box', p: [RIGHT - 0.25, (0.4 + LOBBY_H) / 2, z], s: [0.1, LOBBY_H - 0.4, 0.1], c: DARK })
  // 정면 커튼월: 세로 창틀 + 층마다 은색 띠
  const cw = (CURTAIN.x1 - CURTAIN.x0) / CURTAIN.cols
  for (let i = 0; i <= CURTAIN.cols; i++)
    solid.push({ k: 'box', p: [CURTAIN.x0 + i * cw, (GLASS_Y0 + GLASS_Y1) / 2, FRONT + 0.07], s: [0.12, GLASS_H, 0.12], c: t.mullion })
  for (let f = 0; f <= FLOORS; f++) solid.push({ k: 'box', p: [0, floorLine(f), FRONT + 0.14], s: [CURTAIN.x1 - CURTAIN.x0 + 0.3, 0.16, 0.28], c: SILVER })
  // 오른쪽 면 유리 띠
  const sw = (SIDE.z1 - SIDE.z0) / SIDE.cols
  for (let i = 0; i <= SIDE.cols; i++)
    solid.push({ k: 'box', p: [RIGHT + 0.07, (GLASS_Y0 + GLASS_Y1) / 2, SIDE.z0 + i * sw], s: [0.12, GLASS_H, 0.12], c: t.mullion })
  for (let f = 0; f <= FLOORS; f++) solid.push({ k: 'box', p: [RIGHT + 0.14, floorLine(f), (SIDE.z0 + SIDE.z1) / 2], s: [0.28, 0.16, SIDE.z1 - SIDE.z0 + 0.3], c: SILVER })
  // 브랜드 세로 띠
  for (const [z, y0, y1, c, wd] of t.stripes) solid.push({ k: 'box', p: [RIGHT + 0.06, (y0 + y1) / 2, z], s: [0.12, y1 - y0, wd], c })
  // 큰 간판대 (정면 전체 폭, 살짝 튀어나옴)
  solid.push({ k: 'box', p: [0, SIGN_Y, FRONT + 0.2], s: [w + 0.1, SIGN_H, 0.5], c: t.signFace })
  // 정문: 차양, 그 위 작은 간판, 계단·발판
  solid.push({ k: 'box', p: [0, 3.75, FRONT + 0.9], s: [5.4, 0.4, 1.8], c: DARK })
  solid.push({ k: 'box', p: [0, 4.45, FRONT + 0.12], s: [4.4, 0.75, 0.3], c: t.smallSignFace })
  solid.push({ k: 'box', p: [0, 0.12, FRONT + 1.05], s: [5.2, 0.24, 1.3], c: '#cfd3d9' })
  solid.push({ k: 'box', p: [0, 0.3, FRONT + 0.6], s: [5.2, 0.2, 0.6], c: '#dadde2' })
  solid.push({ k: 'box', p: [0, 0.42, FRONT + 0.35], s: [2.4, 0.03, 0.45], c: '#3a3f47' })
  // 옥상
  solid.push({ k: 'box', p: [0, TOP + 0.05, 0], s: [w, 0.1, d], c: '#6b7078' })
  for (const [x, z, sx, sz] of [
    [0, FRONT - 0.15, w, 0.3],
    [0, -FRONT + 0.15, w, 0.3],
    [RIGHT - 0.15, 0, 0.3, d],
    [-RIGHT + 0.15, 0, 0.3, d],
  ] as const)
    solid.push({ k: 'box', p: [x, TOP + 0.35, z], s: [sx, 0.6, sz], c: '#f3f4f6' })
  solid.push({ k: 'box', p: [-0.4, TOP + 1.0, -1.0], s: [5.2, 1.8, 4.2], c: '#d5dae0' }) // 펜트하우스
  solid.push({ k: 'box', p: [-0.4, TOP + 1.98, -1.0], s: [5.5, 0.18, 4.5], c: '#5d636c' })
  for (const [x, z] of [
    [2.9, 2.2],
    [2.9, 0.4],
  ]) {
    solid.push({ k: 'box', p: [x, TOP + 0.65, z], s: [1.6, 1.1, 1.3], c: '#c3c8cf' }) // 실외기
    for (let i = 0; i < 3; i++) solid.push({ k: 'box', p: [x + 0.81, TOP + 0.4 + i * 0.25, z], s: [0.04, 0.07, 1.1], c: '#7d848d' })
  }
  solid.push({ k: 'cyl', p: [3.4, TOP + 2.0, -2.8], s: [0.16, 4.0, 0.16], c: '#c9ced6', seg: 6 }) // 안테나
  // 정문 앞: 양옆 화단 (buildingDesign.ts 와 같은 위치)
  for (const sx of [-1, 1]) {
    solid.push({ k: 'box', p: [sx * 3.6, 0.45, FRONT + 0.75], s: [2.2, 0.9, 1.3], c: STONE })
    solid.push(...bush(sx * 3.6, FRONT + 0.75, 2.0, 1.1, 0.85, sx > 0 ? 3 : 1))
  }
  // 표지석 받침 + 생울타리 + 돌
  solid.push({ k: 'box', p: [MX, 0.22, MZ], s: [3.2, 0.44, 1.7], c: '#d2d6dc' })
  solid.push(...bush(MX, MZ + 0.55, 3.0, 0.5, 0.4, 2))
  solid.push(...bush(MX - 1.25, MZ - 0.25, 0.5, 1.0, 0.4, 4))
  solid.push(...bush(MX + 1.25, MZ - 0.25, 0.5, 1.0, 0.4, 5))
  solid.push(t.monument)
  // 가로등
  for (const sx of [-1, 1]) {
    solid.push({ k: 'cyl', p: [sx * 6.3, 1.55, FRONT + 1.2], s: [0.2, 3.1, 0.2], c: '#2a2e35', seg: 6 })
    solid.push({ k: 'box', p: [sx * 6.3, 3.62, FRONT + 1.2], s: [0.72, 0.12, 0.72], c: '#2a2e35' })
    solid.push({ k: 'box', p: [sx * 6.3, 0.1, FRONT + 1.2], s: [0.5, 0.2, 0.5], c: '#2a2e35' })
  }
  const glow: Part[] = [
    { k: 'sphere', p: [3.4, TOP + 4.15, -2.8], s: [0.5, 0.5, 0.5], c: '#ff4a3d' }, // 안테나 불빛
    { k: 'box', p: [0, 3.53, FRONT + 1.5], s: [4.0, 0.05, 0.25], c: '#fff3c4' }, // 차양 아래 조명
  ]
  for (const sx of [-1, 1]) glow.push({ k: 'box', p: [sx * 6.3, 3.3, FRONT + 1.2], s: [0.5, 0.55, 0.5], c: '#ffe7a8' })
  for (const [dx, dz] of [
    [-1.45, 0.75],
    [1.45, 0.75],
    [-1.45, -0.75],
    [1.45, -0.75],
  ])
    glow.push({ k: 'box', p: [MX + dx, 0.5, MZ + dz], s: [0.14, 0.12, 0.14], c: '#ffe08a' })
  return { solid, glow }
}

/** 복셀 타일 한 칸 크기 (월드 단위) */
const TILE = 0.62
/** 외벽 타일: 조명 영향을 받지 않아(MeshBasic) 그늘진 면도 밝게, 면마다 살짝 다른 밝기 */
const tileMat = (tint: string, wx: number, hy: number) =>
  new MeshBasicMaterial({ map: repeated(voxelTileTexture('#f7f9fc', '#d5dbe4'), wx / (TILE * 4), hy / (TILE * 4)), color: tint })
// 유리는 톤 매핑을 끄고 텍스처 색 그대로 (파란 유리·따뜻한 실내가 바래지 않게)
const glassMat = (cols: number, rows: number) => new MeshBasicMaterial({ map: repeated(officeGlassTexture(), cols / 2, rows / 2), toneMapped: false })
const lobbyMat = (tint: string, rx: number) => new MeshBasicMaterial({ map: repeated(interiorTexture(), rx, 1), color: tint, transparent: true, opacity: 0.92 })

function Face({ side, at, size, y, children }: { side: 'front' | 'right'; at: number; size: [number, number]; y: number; children: ReactNode }) {
  // 건물 면에서 살짝 띄워 깜빡임(z-fighting)을 막는다
  return side === 'front' ? (
    <mesh position={[at, y, 0.012]}>
      <planeGeometry args={size} />
      {children}
    </mesh>
  ) : (
    <mesh position={[0.012, y, at]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={size} />
      {children}
    </mesh>
  )
}

export function OfficeBuilding({ b }: { b: BuildingConfig }) {
  const t = useMemo(() => themeOf(b), [b])
  const parts = useMemo(() => towerParts(t), [t])
  const m = useMemo(
    () => ({
      wallFront: tileMat('#ffffff', w, TOP - BODY_Y0 - 0.4),
      wallSide: tileMat('#e6ebf2', d, TOP - BODY_Y0 - 0.4),
      curtain: glassMat(CURTAIN.cols, FLOORS),
      side: glassMat(SIDE.cols, FLOORS),
      lobby: lobbyMat('#fff3dc', 3),
      lobbySide: lobbyMat('#f7ead0', 3),
    }),
    [],
  )
  const bodyY = (BODY_Y0 + TOP - 0.4) / 2
  const bodyH = TOP - BODY_Y0 - 0.4
  const glassY = (GLASS_Y0 + GLASS_Y1) / 2
  const lobbyY = (0.4 + LOBBY_H) / 2
  return (
    <>
      <Prop id={`office-${b.id}`} parts={parts.solid} glow={parts.glow} />
      <group position={[0, 0, FRONT]}>
        {/* 정면: 타일 외벽, 커튼월 유리, 로비 유리, 큰 간판, 작은 간판 */}
        <Face side="front" at={0} size={[w, bodyH]} y={bodyY}>
          <primitive object={m.wallFront} attach="material" />
        </Face>
        <mesh position={[(CURTAIN.x0 + CURTAIN.x1) / 2, glassY, 0.03]} material={m.curtain}>
          <planeGeometry args={[CURTAIN.x1 - CURTAIN.x0, GLASS_H]} />
        </mesh>
        <mesh position={[0, lobbyY, -0.22]} material={m.lobby}>
          <planeGeometry args={[w - 0.5, LOBBY_H - 0.4]} />
        </mesh>
        <mesh position={[0, SIGN_Y, 0.455]}>
          <planeGeometry args={[w + 0.1, SIGN_H]} />
          <meshBasicMaterial color={t.signFace} />
        </mesh>
        <mesh position={[0, SIGN_Y, 0.46]}>
          <planeGeometry args={[8.6, 2.0]} />
          <meshBasicMaterial map={t.signTex()} transparent toneMapped={false} />
        </mesh>
        <mesh position={[0, 4.45, 0.28]}>
          <planeGeometry args={[4.4, 0.75]} />
          <meshBasicMaterial color={t.smallSignFace} />
        </mesh>
        <mesh position={[0, 4.45, 0.285]}>
          <planeGeometry args={[3.6, 0.58]} />
          <meshBasicMaterial map={t.smallSignTex()} transparent toneMapped={false} />
        </mesh>
        <mesh position={[MX, 1.2, 3.15 + 0.03]}>
          <planeGeometry args={[2.1, 0.64]} />
          <meshBasicMaterial map={t.monumentTex()} transparent side={DoubleSide} />
        </mesh>
      </group>
      <group position={[RIGHT, 0, 0]}>
        {/* 오른쪽 면: 타일 외벽, 유리 띠, 로비 유리, 간판대 끝면 */}
        <Face side="right" at={0} size={[d, bodyH]} y={bodyY}>
          <primitive object={m.wallSide} attach="material" />
        </Face>
        <mesh position={[0.03, glassY, (SIDE.z0 + SIDE.z1) / 2]} rotation={[0, Math.PI / 2, 0]} material={m.side}>
          <planeGeometry args={[SIDE.z1 - SIDE.z0, GLASS_H]} />
        </mesh>
        <mesh position={[-0.22, lobbyY, 0]} rotation={[0, Math.PI / 2, 0]} material={m.lobbySide}>
          <planeGeometry args={[d - 0.5, LOBBY_H - 0.4]} />
        </mesh>
        <mesh position={[0.055, SIGN_Y, FRONT + 0.2]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[0.5, SIGN_H]} />
          <meshBasicMaterial color={t.signFace} />
        </mesh>
      </group>
    </>
  )
}
