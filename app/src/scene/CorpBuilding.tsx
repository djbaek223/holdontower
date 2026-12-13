import { useMemo } from 'react'
import { CylinderGeometry, MeshBasicMaterial } from 'three'
import type { BuildingConfig } from '../config/buildings'
import { LOBBY_H, MODEL_SIZE } from './layout'
import { officeGlassTexture, repeated } from './patterns'
import { brandLogoTexture } from './brandLogo'
import { Prop, type Part } from './lowpoly'

/**
 * 코드로 만든 사옥 (design: 'corp'). 바닥 10×10 (마을에서는 BUILDING_SCALE 배로 키운다), 정문은 +z.
 * 모양(shape)마다 몸체를 달리하고, 정문·화단·간판은 공통이다. 회사 로고 도형은 그리지 않고 이름 글씨만 쓴다.
 *  - slab: 석재 틀 + 유리 (SK스퀘어)
 *  - glass: 통유리 타워, 모서리 흰 기둥 (LG에너지솔루션·삼성전기)
 *  - round: 원통형 유리 타워 (현대자동차)
 *  - curve: 둥근 모서리 낮은 사옥, 가로 띠 유리 (삼성바이오로직스)
 *  - terrace: 층층이 물러나는 계단식 (삼성생명)
 *  - mid: 석재·흰 틀 + 유리 중층 (KB금융·셀트리온)
 * 마을 카메라가 돌 수 있으므로 네 면 모두 유리를 붙인다.
 * 정문 양옆 화단의 충돌 영역은 buildingDesign.ts 의 CORP_FRONT_BLOCKS 와 같다.
 */

const { w, d } = MODEL_SIZE
const FRONT = d / 2
const FLOOR_H = 2.4
const DARK = '#2b2f36'
const STONE = '#c5cad2'
const LEAF = ['#4caf50', '#5cbf4a', '#43a047']

const glassCache = new Map<string, MeshBasicMaterial>()
/** 위층 유리 (cols 칸 × rows 층) */
function glass(cols: number, rows: number) {
  const key = `${cols}x${rows}`
  let m = glassCache.get(key)
  if (!m) {
    m = new MeshBasicMaterial({ map: repeated(officeGlassTexture(), cols / 4, rows / 2), toneMapped: false })
    glassCache.set(key, m)
  }
  return m
}
const lobbyGlass = new MeshBasicMaterial({ map: repeated(officeGlassTexture('lobby'), 2, 1), toneMapped: false })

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

/** 공통 정문: 유리문 틀·차양·계단·발판, 양옆 화단 */
function entrance(trim: string): Part[] {
  const out: Part[] = []
  for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) out.push({ k: 'box', p: [x, 1.9, FRONT + 0.07], s: [0.12, 3.0, 0.12], c: DARK })
  out.push({ k: 'box', p: [0, 3.45, FRONT + 0.07], s: [4.6, 0.14, 0.14], c: DARK })
  out.push({ k: 'box', p: [0, 3.95, FRONT + 0.9], s: [5.6, 0.4, 1.8], c: trim }) // 차양
  out.push({ k: 'box', p: [0, 3.72, FRONT + 0.9], s: [5.6, 0.08, 1.8], c: DARK })
  out.push({ k: 'box', p: [0, 0.12, FRONT + 1.05], s: [5.2, 0.24, 1.3], c: '#cfd3d9' }) // 계단
  out.push({ k: 'box', p: [0, 0.3, FRONT + 0.6], s: [5.2, 0.2, 0.6], c: '#dadde2' })
  for (const sx of [-1, 1]) {
    out.push({ k: 'box', p: [sx * 3.55, 0.45, FRONT + 0.7], s: [2.3, 0.9, 1.2], c: STONE })
    out.push(...bush(sx * 3.55, FRONT + 0.7, 2.1, 1.0, 0.85, sx > 0 ? 3 : 1))
  }
  return out
}

/** 옥상: 난간 + 기계실 (+ 정원) */
function roof(top: number, rw: number, rd: number, c: string, garden: boolean): Part[] {
  const out: Part[] = [{ k: 'box', p: [0, top + 0.1, 0], s: [rw, 0.2, rd], c }]
  for (const [x, z, sx, sz] of [
    [0, rd / 2 - 0.15, rw, 0.3],
    [0, -rd / 2 + 0.15, rw, 0.3],
    [rw / 2 - 0.15, 0, 0.3, rd],
    [-rw / 2 + 0.15, 0, 0.3, rd],
  ] as const)
    out.push({ k: 'box', p: [x, top + 0.45, z], s: [sx, 0.7, sz], c: '#eef1f4' })
  out.push({ k: 'box', p: [-rw * 0.18, top + 1.0, -rd * 0.18], s: [rw * 0.38, 1.8, rd * 0.34], c: '#8d949d' })
  out.push({ k: 'box', p: [-rw * 0.18, top + 1.95, -rd * 0.18], s: [rw * 0.42, 0.12, rd * 0.38], c: '#6b7078' })
  if (garden) {
    out.push({ k: 'box', p: [rw * 0.2, top + 0.3, rd * 0.18], s: [rw * 0.4, 0.3, rd * 0.4], c: '#8a6a4a' })
    out.push(...bush(rw * 0.2, rd * 0.18, rw * 0.36, rd * 0.36, top + 0.3, 7))
  }
  return out
}

type Face = { side: 'front' | 'back' | 'right' | 'left'; x0: number; x1: number; y0: number; y1: number; out: number; cols: number; rows: number }

/** 사각 몸체 네 면의 유리 판 */
function GlassFaces({ faces }: { faces: Face[] }) {
  return (
    <>
      {faces.map((f, i) => {
        const cx = (f.x0 + f.x1) / 2
        const cy = (f.y0 + f.y1) / 2
        const span = f.x1 - f.x0
        const h = f.y1 - f.y0
        const mat = glass(f.cols, f.rows)
        if (f.side === 'front')
          return (
            <mesh key={i} position={[cx, cy, f.out]} material={mat}>
              <planeGeometry args={[span, h]} />
            </mesh>
          )
        if (f.side === 'back')
          return (
            <mesh key={i} position={[-cx, cy, -f.out]} rotation={[0, Math.PI, 0]} material={mat}>
              <planeGeometry args={[span, h]} />
            </mesh>
          )
        if (f.side === 'right')
          return (
            <mesh key={i} position={[f.out, cy, -cx]} rotation={[0, Math.PI / 2, 0]} material={mat}>
              <planeGeometry args={[span, h]} />
            </mesh>
          )
        return (
          <mesh key={i} position={[-f.out, cy, cx]} rotation={[0, -Math.PI / 2, 0]} material={mat}>
            <planeGeometry args={[span, h]} />
          </mesh>
        )
      })}
    </>
  )
}

/** 네 면 모두 같은 유리 (바닥 bw×bd 몸체, y0~y1) */
function boxFaces(bw: number, bd: number, y0: number, y1: number, rows: number, inset = 0.4): Face[] {
  const colsW = Math.max(2, Math.round(bw / 1.6))
  const colsD = Math.max(2, Math.round(bd / 1.6))
  return [
    { side: 'front', x0: -bw / 2 + inset, x1: bw / 2 - inset, y0, y1, out: bd / 2 + 0.02, cols: colsW, rows },
    { side: 'back', x0: -bw / 2 + inset, x1: bw / 2 - inset, y0, y1, out: bd / 2 + 0.02, cols: colsW, rows },
    { side: 'right', x0: -bd / 2 + inset, x1: bd / 2 - inset, y0, y1, out: bw / 2 + 0.02, cols: colsD, rows },
    { side: 'left', x0: -bd / 2 + inset, x1: bd / 2 - inset, y0, y1, out: bw / 2 + 0.02, cols: colsD, rows },
  ]
}

/** 층 띠 (사각 몸체) */
function bands(bw: number, bd: number, y0: number, floors: number, c: string, every = 1): Part[] {
  const out: Part[] = []
  for (let f = 0; f <= floors; f += every) out.push({ k: 'box', p: [0, y0 + f * FLOOR_H, 0], s: [bw + 0.12, 0.16, bd + 0.12], c })
  return out
}

/** 세로 멀리언 (사각 몸체 네 면) */
function mullions(bw: number, bd: number, y0: number, y1: number, c: string, step = 1.6): Part[] {
  const out: Part[] = []
  const h = y1 - y0
  for (let x = -bw / 2 + step; x < bw / 2 - 0.3; x += step) {
    out.push({ k: 'box', p: [x, (y0 + y1) / 2, bd / 2 + 0.06], s: [0.1, h, 0.1], c })
    out.push({ k: 'box', p: [x, (y0 + y1) / 2, -bd / 2 - 0.06], s: [0.1, h, 0.1], c })
  }
  for (let z = -bd / 2 + step; z < bd / 2 - 0.3; z += step) {
    out.push({ k: 'box', p: [bw / 2 + 0.06, (y0 + y1) / 2, z], s: [0.1, h, 0.1], c })
    out.push({ k: 'box', p: [-bw / 2 - 0.06, (y0 + y1) / 2, z], s: [0.1, h, 0.1], c })
  }
  return out
}

/** 모서리 기둥 */
function corners(bw: number, bd: number, y0: number, y1: number, c: string, size = 0.7): Part[] {
  const out: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push({ k: 'box', p: [sx * (bw / 2 - size / 2 + 0.05), (y0 + y1) / 2, sz * (bd / 2 - size / 2 + 0.05)], s: [size, y1 - y0, size], c })
  return out
}

/** 1층 (로비): 석재 몸체 + 정면·오른쪽 유리 */
function lobby(bw: number, bd: number, c: string): Part[] {
  return [
    { k: 'box', p: [0, 0.3, 0], s: [bw + 0.4, 0.6, bd + 0.4], c: '#9aa0a8' },
    { k: 'box', p: [0, LOBBY_H / 2, 0], s: [bw, LOBBY_H, bd], c },
    { k: 'box', p: [0, LOBBY_H, 0], s: [bw + 0.3, 0.3, bd + 0.3], c },
  ]
}

function LobbyGlass({ bw, bd }: { bw: number; bd: number }) {
  return (
    <>
      <mesh position={[0, 1.9, bd / 2 + 0.03]} material={lobbyGlass}>
        <planeGeometry args={[4.5, 3.0]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (bw / 2 - 1.3), 2.1, bd / 2 + 0.03]} material={lobbyGlass}>
          <planeGeometry args={[1.6, 2.6]} />
        </mesh>
      ))}
      <mesh position={[bw / 2 + 0.03, 2.1, 0]} rotation={[0, Math.PI / 2, 0]} material={lobbyGlass}>
        <planeGeometry args={[bd - 2, 2.8]} />
      </mesh>
      <mesh position={[-bw / 2 - 0.03, 2.1, 0]} rotation={[0, -Math.PI / 2, 0]} material={lobbyGlass}>
        <planeGeometry args={[bd - 2, 2.8]} />
      </mesh>
    </>
  )
}

/**
 * 흰 간판판 + 회사 로고 (정면 위). z 는 그 면에서 가장 튀어나온 구조물(층 띠·간판대·지붕 난간)보다 앞이어야 가려지지 않는다.
 * 로고는 brandLogo.ts 에서 회사 색·심볼로 그린다 */
function Sign({ b, y, width, z, curve }: { b: BuildingConfig; y: number; width: number; z: number; /** 둥근 벽이면 반지름: 벽을 따라 휜 띠 간판 */ curve?: number }) {
  // 삼성전자·SK하이닉스 간판처럼 멀리서도 읽히게 크게. 윗변은 원래 자리(y + 기본 높이/2)에 맞춘다
  const w = width * 1.4
  const h = w * 0.3
  const top = y + (width * 0.215) / 2
  const tex = useMemo(() => brandLogoTexture(b.id, { width: 1024, height: 307 }), [b])
  const frame = b.brand.color
  if (curve) {
    const a = w / curve
    return (
      <group position={[0, top - h / 2, 0]}>
        <mesh>
          <cylinderGeometry args={[curve - 0.06, curve - 0.06, h + 0.3, 32, 1, true, -a / 2 - 0.04, a + 0.08]} />
          <meshLambertMaterial color={frame} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[curve + 0.04, curve + 0.04, h, 32, 1, true, -a / 2, a]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      </group>
    )
  }
  return (
    <group position={[0, top - h / 2, z]}>
      {/* 테두리 판: 앞면(z -0.05)을 로고 판(z 0)보다 뒤로 띄워 둘이 같은 면에서 겹쳐 깜빡이지 않게 */}
      <mesh position={[0, 0, -0.11]}>
        <boxGeometry args={[w + 0.3, h + 0.3, 0.12]} />
        <meshLambertMaterial color={frame} />
      </mesh>
      <mesh>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** 정문 차양 위 로고 글자 + 왼쪽 화단 앞 로고 명판 (삼성전자·SK하이닉스 정문처럼) */
function EntranceSigns({ b }: { b: BuildingConfig }) {
  const canopy = useMemo(() => brandLogoTexture(b.id, { width: 820, height: 120, bg: 'transparent' }), [b])
  const plaque = useMemo(() => brandLogoTexture(b.id, { width: 440, height: 130 }), [b])
  return (
    <>
      <mesh position={[0, 4.42, FRONT + 1.55]}>
        <planeGeometry args={[4.4, 0.64]} />
        <meshBasicMaterial map={canopy} transparent toneMapped={false} />
      </mesh>
      <mesh position={[-3.55, 0.45, FRONT + 1.36]}>
        <planeGeometry args={[2.0, 0.6]} />
        <meshBasicMaterial map={plaque} toneMapped={false} />
      </mesh>
    </>
  )
}

// ---------------------------------------------------------------- 모양별

function Slab({ b }: { b: BuildingConfig }) {
  const floors = b.style.floors ?? 6
  const bw = 9.2
  const bd = 9.2
  const y1 = LOBBY_H + floors * FLOOR_H
  const top = y1 + 1.4
  const parts = useMemo(() => {
    const p: Part[] = [...lobby(bw + 0.4, bd + 0.4, '#bdb6aa')]
    p.push({ k: 'box', p: [0, (LOBBY_H + top) / 2, 0], s: [bw - 0.2, top - LOBBY_H, bd - 0.2], c: '#d9d4cb' })
    p.push(...corners(bw, bd, LOBBY_H, top, b.style.trim, 1.1))
    p.push(...bands(bw, bd, LOBBY_H, floors, b.style.trim))
    p.push(...mullions(bw, bd, LOBBY_H, y1, '#55595f', 1.5))
    p.push({ k: 'box', p: [0, top - 0.6, 0], s: [bw + 0.2, 1.2, bd + 0.2], c: b.style.trim }) // 위 띠 (간판대)
    p.push(...roof(top, bw + 0.2, bd + 0.2, b.style.roof, false))
    p.push(...entrance(b.style.trim))
    return p
  }, [b, floors, top, y1])
  return (
    <>
      <Prop id={`corp-${b.id}`} parts={parts} />
      <GlassFaces faces={boxFaces(bw, bd, LOBBY_H + 0.15, y1 - 0.15, floors, 1.1)} />
      <LobbyGlass bw={bw + 0.4} bd={bd + 0.4} />
      <Sign b={b} y={top - 0.6} width={5.4} z={bd / 2 + 0.28} />
    </>
  )
}

function GlassTower({ b }: { b: BuildingConfig }) {
  const floors = b.style.floors ?? 8
  const bw = 8.6
  const bd = 8.6
  const y1 = LOBBY_H + floors * FLOOR_H
  const top = y1 + 0.6
  const parts = useMemo(() => {
    const p: Part[] = [...lobby(w - 0.6, d - 0.6, '#e9edf2')]
    p.push({ k: 'box', p: [0, (LOBBY_H + y1) / 2, 0], s: [bw - 0.1, y1 - LOBBY_H, bd - 0.1], c: '#5d8fc9' })
    p.push(...corners(bw, bd, LOBBY_H, top, b.style.trim, 0.55))
    p.push(...bands(bw, bd, LOBBY_H, floors, '#dfe5ec'))
    p.push(...mullions(bw, bd, LOBBY_H, y1, '#dfe5ec', 1.45))
    p.push({ k: 'box', p: [0, top, 0], s: [bw + 0.3, 0.4, bd + 0.3], c: b.style.trim })
    // 둥근 옥상 탑 + 정원
    p.push({ k: 'cyl', p: [-1.2, top + 1.2, -1.2], s: [4.2, 2.0, 4.2], c: '#eef1f4', seg: 20 })
    p.push({ k: 'cyl', p: [-1.2, top + 2.3, -1.2], s: [4.4, 0.2, 4.4], c: '#9aa3ad', seg: 20 })
    p.push(...bush(-1.2, -1.2, 2.6, 2.6, top + 2.3, 5))
    p.push({ k: 'box', p: [2.5, top + 0.5, 2.5], s: [2.4, 0.6, 2.4], c: '#8a6a4a' })
    p.push(...bush(2.5, 2.5, 2.2, 2.2, top + 0.7, 2))
    p.push(...entrance(b.style.trim))
    return p
  }, [b, floors, top, y1])
  return (
    <>
      <Prop id={`corp-${b.id}`} parts={parts} />
      <GlassFaces faces={boxFaces(bw, bd, LOBBY_H + 0.1, y1 - 0.1, floors, 0.3)} />
      <LobbyGlass bw={w - 0.6} bd={d - 0.6} />
      <Sign b={b} y={y1 - 1.2} width={5.8} z={bd / 2 + 0.32} />
    </>
  )
}

function RoundTower({ b }: { b: BuildingConfig }) {
  const floors = b.style.floors ?? 6
  const R = 4.3
  const y1 = LOBBY_H + floors * FLOOR_H
  const top = y1 + 0.5
  const { parts, glassGeo, mat } = useMemo(() => {
    const p: Part[] = [
      { k: 'cyl', p: [0, 0.3, 0], s: [R * 2 + 0.8, 0.6, R * 2 + 0.8], c: '#9aa0a8', seg: 28 },
      { k: 'cyl', p: [0, LOBBY_H / 2, 0], s: [R * 2, LOBBY_H, R * 2], c: '#e9edf2', seg: 28 },
      { k: 'cyl', p: [0, (LOBBY_H + y1) / 2, 0], s: [R * 2 - 0.1, y1 - LOBBY_H, R * 2 - 0.1], c: '#5d8fc9', seg: 28 },
    ]
    for (let f = 0; f <= floors; f++) p.push({ k: 'cyl', p: [0, LOBBY_H + f * FLOOR_H, 0], s: [R * 2 + 0.25, 0.16, R * 2 + 0.25], c: '#eef1f5', seg: 28 })
    p.push({ k: 'cyl', p: [0, top, 0], s: [R * 2 + 0.3, 0.5, R * 2 + 0.3], c: b.style.trim, seg: 28 })
    p.push({ k: 'cyl', p: [-0.8, top + 1.1, -0.8], s: [3.4, 1.8, 3.4], c: '#9aa3ad', seg: 16 })
    p.push({ k: 'box', p: [1.6, top + 0.6, 0.6], s: [1.6, 0.8, 1.2], c: '#8d949d' })
    p.push(...entrance(b.style.trim))
    const geo = new CylinderGeometry(R + 0.03, R + 0.03, y1 - LOBBY_H - 0.3, 40, 1, true)
    const m = new MeshBasicMaterial({ map: repeated(officeGlassTexture(), 18 / 4, floors / 2), toneMapped: false })
    return { parts: p, glassGeo: geo, mat: m }
  }, [b, floors, top, y1])
  return (
    <>
      <Prop id={`corp-${b.id}`} parts={parts} />
      <mesh geometry={glassGeo} material={mat} position={[0, (LOBBY_H + y1) / 2, 0]} />
      <mesh position={[0, 1.9, R + 0.05]} material={lobbyGlass}>
        <planeGeometry args={[4.5, 3.0]} />
      </mesh>
      <Sign b={b} y={y1 - 1.0} width={5.0} z={R + 0.25} curve={R + 0.18} />
    </>
  )
}

function Curve({ b }: { b: BuildingConfig }) {
  const floors = b.style.floors ?? 4
  const y1 = LOBBY_H + floors * FLOOR_H
  const top = y1 + 0.3
  const R = 4.9
  const { parts, glassGeo, mat } = useMemo(() => {
    const p: Part[] = [
      { k: 'round', p: [0, 0.3, 0], s: [w + 0.4, 0.6, d + 0.4], c: '#9aa0a8', rad: 2.2 },
      { k: 'round', p: [0, LOBBY_H / 2, 0], s: [w - 0.2, LOBBY_H, d - 0.2], c: '#eef1f4', rad: 2.0 },
      { k: 'round', p: [0, (LOBBY_H + y1) / 2, 0], s: [w - 0.4, y1 - LOBBY_H, d - 0.4], c: '#7fb2e3', rad: 1.9 },
    ]
    for (let f = 0; f <= floors; f++) p.push({ k: 'round', p: [0, LOBBY_H + f * FLOOR_H, 0], s: [w + 0.1, 0.5, d + 0.1], c: '#f4f6f9', rad: 0.24 })
    p.push({ k: 'round', p: [0, top, 0], s: [w + 0.1, 0.6, d + 0.1], c: '#f4f6f9', rad: 0.3 })
    p.push({ k: 'box', p: [0, top + 0.4, 0], s: [w - 2.4, 0.3, d - 2.4], c: '#8a6a4a' })
    p.push(...bush(0, 0, w - 2.8, d - 2.8, top + 0.5, 3))
    p.push(...entrance(b.style.trim))
    // 둥근 몸체를 감싸는 띠 유리: 짧은 원통을 크게 (원기둥처럼 보이도록 위아래 띠 사이에)
    const geo = new CylinderGeometry(R, R, FLOOR_H - 0.55, 48, 1, true)
    const m = new MeshBasicMaterial({ map: repeated(officeGlassTexture(), 20 / 4, 1 / 2), toneMapped: false })
    return { parts: p, glassGeo: geo, mat: m }
  }, [b, floors, top, y1])
  return (
    <>
      <Prop id={`corp-${b.id}`} parts={parts} />
      {Array.from({ length: floors }, (_, f) => (
        <mesh key={f} geometry={glassGeo} material={mat} position={[0, LOBBY_H + f * FLOOR_H + FLOOR_H / 2, 0]} scale={[1, 1, 0.98]} />
      ))}
      <LobbyGlass bw={w - 0.2} bd={d - 0.2} />
      <Sign b={b} y={LOBBY_H + FLOOR_H * floors - FLOOR_H / 2} width={5.6} z={d / 2 + 0.32} />
    </>
  )
}

function Terrace({ b }: { b: BuildingConfig }) {
  const floors = b.style.floors ?? 6
  const tiers = [
    { f0: 0, f1: Math.ceil(floors / 3), bw: 9.6, bd: 9.6 },
    { f0: Math.ceil(floors / 3), f1: Math.ceil((floors * 2) / 3), bw: 8.6, bd: 8.2 },
    { f0: Math.ceil((floors * 2) / 3), f1: floors, bw: 7.4, bd: 6.6 },
  ]
  const y1 = LOBBY_H + floors * FLOOR_H
  const parts = useMemo(() => {
    const p: Part[] = [...lobby(w - 0.2, d - 0.2, '#e3e6ea')]
    for (const t of tiers) {
      const y0 = LOBBY_H + t.f0 * FLOOR_H
      const ya = LOBBY_H + t.f1 * FLOOR_H
      const zc = (d - t.bd) / -2 + (d - 9.6) / 2
      p.push({ k: 'box', p: [0, (y0 + ya) / 2, zc], s: [t.bw - 0.1, ya - y0, t.bd - 0.1], c: '#6c9cd2' })
      for (let f = t.f0; f <= t.f1; f++) p.push({ k: 'box', p: [0, LOBBY_H + f * FLOOR_H, zc], s: [t.bw + 0.12, 0.16, t.bd + 0.12], c: '#f4f6f9' })
      p.push({ k: 'box', p: [0, ya + 0.1, zc], s: [t.bw + 0.3, 0.3, t.bd + 0.3], c: '#f4f6f9' })
      p.push(...bush(0, zc + t.bd / 2 + 0.2, t.bw - 0.6, 0.45, ya + 0.15, t.f0))
    }
    p.push({ k: 'box', p: [-1.4, y1 + 1.0, -1.6], s: [2.6, 1.6, 2.2], c: '#8d949d' })
    p.push(...entrance(b.style.trim))
    return p
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, floors, y1])
  return (
    <>
      <Prop id={`corp-${b.id}`} parts={parts} />
      {tiers.map((t, i) => {
        const zc = (d - t.bd) / -2 + (d - 9.6) / 2
        return (
          <group key={i} position={[0, 0, zc]}>
            <GlassFaces faces={boxFaces(t.bw, t.bd, LOBBY_H + t.f0 * FLOOR_H + 0.1, LOBBY_H + t.f1 * FLOOR_H - 0.1, t.f1 - t.f0, 0.25)} />
          </group>
        )
      })}
      <LobbyGlass bw={w - 0.2} bd={d - 0.2} />
      <Sign b={b} y={LOBBY_H + tiers[2].f1 * FLOOR_H - 1.3} width={4.6} z={(d - tiers[2].bd) / -2 + (d - 9.6) / 2 + tiers[2].bd / 2 + 0.7} />
    </>
  )
}

function Mid({ b }: { b: BuildingConfig }) {
  const floors = b.style.floors ?? 4
  const bw = 9.4
  const bd = 9.0
  const y1 = LOBBY_H + floors * FLOOR_H
  const top = y1 + 1.2
  const kb = b.brand.color === '#ffbc00'
  const parts = useMemo(() => {
    const p: Part[] = [...lobby(w - 0.2, d - 0.2, kb ? '#cfc6b6' : '#eef1f4')]
    p.push({ k: 'box', p: [0, (LOBBY_H + top) / 2, -0.2], s: [bw - 0.1, top - LOBBY_H, bd - 0.1], c: kb ? '#d9d2c5' : '#f4f6f9' })
    p.push(...bands(bw, bd, LOBBY_H, floors, b.style.trim))
    p.push(...mullions(bw, bd, LOBBY_H, y1, kb ? '#6b5a44' : '#e9edf2', 1.55).map((m) => ({ ...m, p: [m.p[0], m.p[1], m.p[2] - 0.2] as [number, number, number] })))
    p.push({ k: 'box', p: [0, top - 0.6, -0.2], s: [bw + 0.2, 1.2, bd + 0.2], c: b.style.trim })
    if (kb) {
      // 오른쪽 면 나무 루버
      for (let z = -bd / 2 + 0.6; z < bd / 2 - 0.4; z += 0.55) p.push({ k: 'box', p: [bw / 2 + 0.2, (LOBBY_H + y1) / 2, z - 0.2], s: [0.16, y1 - LOBBY_H, 0.22], c: '#b07a45' })
    }
    p.push(...roof(top, bw + 0.2, bd + 0.2, b.style.roof, !kb))
    p.push(...entrance(b.style.trim))
    return p
  }, [b, floors, kb, top, y1])
  return (
    <>
      <Prop id={`corp-${b.id}`} parts={parts} />
      <group position={[0, 0, -0.2]}>
        <GlassFaces faces={boxFaces(bw, bd, LOBBY_H + 0.15, y1 - 0.15, floors, 0.5)} />
      </group>
      <LobbyGlass bw={w - 0.2} bd={d - 0.2} />
      <Sign b={b} y={top - 0.6} width={5.4} z={bd / 2 + 0.28} />
    </>
  )
}

export function CorpBuilding({ b }: { b: BuildingConfig }) {
  return (
    <>
      <CorpBody b={b} />
      <EntranceSigns b={b} />
    </>
  )
}

function CorpBody({ b }: { b: BuildingConfig }) {
  switch (b.style.shape) {
    case 'slab':
      return <Slab b={b} />
    case 'round':
      return <RoundTower b={b} />
    case 'curve':
      return <Curve b={b} />
    case 'terrace':
      return <Terrace b={b} />
    case 'mid':
      return <Mid b={b} />
    default:
      return <GlassTower b={b} />
  }
}
