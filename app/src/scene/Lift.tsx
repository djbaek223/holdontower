import { useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import type { Group } from 'three'
import { Prop, type Part } from './lowpoly'

/**
 * 로비·층 라운지 공용 엘리베이터: 벽 개구부 안쪽의 칸 + 양쪽으로 열리는 문.
 * 로컬 좌표: 벽 앞면이 z = 0 (방 쪽이 +z), 벽 두께 0.6, 개구부 가운데가 x = 0.
 * 문짝은 벽 두께 안(z = -0.2)에 있어 열리면 양옆 벽 속으로 사라진다.
 */
export const CAR = { w: 2.5, h: 3.5, d: 1.7 }
/** 칸 안에 서는 자리 (로컬 z) */
export const CAR_STAND_Z = -1.45
const WALL_T = 0.6
const DOOR_Z = -0.2
const STEEL = '#cdd1d6'
const STEEL_D = '#a2a8b0'

const CAR_PARTS: Part[] = (() => {
  const z0 = 0
  const zb = z0 - WALL_T - CAR.d // 안쪽 뒷벽
  const zc = (z0 + zb) / 2
  const depth = z0 - zb
  const hw = CAR.w / 2
  const PANEL = '#d9c3a0'
  return [
    // 바닥 (어두운 돌)
    { k: 'box', p: [0, 0.03, zc], s: [CAR.w, 0.06, depth], c: '#6b6460' },
    { k: 'box', p: [0, 0.065, zc - 0.2], s: [CAR.w - 0.5, 0.01, depth - 0.9], c: '#7a726c' },
    // 뒷벽·옆벽·천장
    { k: 'box', p: [0, CAR.h / 2, zb - 0.05], s: [CAR.w + 0.2, CAR.h, 0.1], c: PANEL },
    { k: 'box', p: [-hw - 0.05, CAR.h / 2, zc], s: [0.1, CAR.h, depth], c: '#cdb48e' },
    { k: 'box', p: [hw + 0.05, CAR.h / 2, zc], s: [0.1, CAR.h, depth], c: '#cdb48e' },
    { k: 'box', p: [0, CAR.h + 0.05, zc], s: [CAR.w + 0.2, 0.1, depth], c: '#e9e4dc' },
    // 뒷벽 거울 + 손잡이
    { k: 'box', p: [0, 2.05, zb + 0.01], s: [1.6, 1.7, 0.02], c: '#bcd3dc' },
    { k: 'box', p: [0, 1.0, zb + 0.12], s: [CAR.w - 0.3, 0.06, 0.06], c: STEEL },
    { k: 'box', p: [-hw + 0.12, 1.0, zc - 0.3], s: [0.06, 0.06, depth - 1.2], c: STEEL },
    { k: 'box', p: [hw - 0.12, 1.0, zc - 0.3], s: [0.06, 0.06, depth - 1.2], c: STEEL },
    // 옆벽 세로 줄눈
    { k: 'box', p: [-hw + 0.01, CAR.h / 2, zc - 0.4], s: [0.02, CAR.h - 0.2, 0.03], c: '#b89d78' },
    { k: 'box', p: [hw - 0.01, CAR.h / 2, zc - 0.4], s: [0.02, CAR.h - 0.2, 0.03], c: '#b89d78' },
    // 버튼판 (오른쪽 벽 앞쪽)
    { k: 'box', p: [hw - 0.02, 1.45, z0 - 0.95], s: [0.04, 0.9, 0.36], c: STEEL_D },
  ]
})()

const CAR_GLOW: Part[] = [
  // 천장 조명 + 버튼
  { k: 'box', p: [0, CAR.h - 0.01, -WALL_T - CAR.d / 2], s: [CAR.w - 0.6, 0.02, CAR.d - 0.6], c: '#fff6e2' },
  ...[0, 1, 2].map((i): Part => ({ k: 'box', p: [CAR.w / 2 - 0.05, 1.7 - i * 0.22, -0.95], s: [0.02, 0.1, 0.1], c: '#ffd27a' })),
]

const LEAF: Part[] = [
  { k: 'box', p: [0, 1.72, 0], s: [1.2, 3.44, 0.08], c: '#cfd3d8' },
  { k: 'box', p: [0, 1.72, 0.045], s: [1.0, 3.2, 0.01], c: '#c3c8ce' },
]

/** 벽(start ~ end)을 엘리베이터 개구부(가운데 holes, 폭 CAR.w)만 빼고 나눈다 */
export function wallAround(holes: number[], make: (a: number, b: number) => Part, start: number, end: number): Part[] {
  const out: Part[] = []
  let a = start
  for (const h of [...holes].sort((p, q) => p - q)) {
    out.push(make(a, h - CAR.w / 2))
    a = h + CAR.w / 2
  }
  out.push(make(a, end))
  return out
}

/**
 * 엘리베이터 칸과 문. want() 가 1이면 열고 0이면 닫는다 (매 프레임 읽는다).
 * initialOpen: 처음부터 열린 채로 (엘리베이터에서 내리며 들어올 때).
 */
export function Lift({
  position,
  rotationY = 0,
  want,
  initialOpen = false,
  onClick,
}: {
  position: [number, number, number]
  rotationY?: number
  want: () => number
  initialOpen?: boolean
  onClick?: (e: ThreeEvent<MouseEvent>) => void
}) {
  const left = useRef<Group>(null)
  const right = useRef<Group>(null)
  const open = useRef(initialOpen ? 1 : 0)
  useFrame((_, dt) => {
    open.current += (want() - open.current) * Math.min(1, dt * 4)
    const o = open.current * 1.12
    if (left.current) left.current.position.x = -0.61 - o
    if (right.current) right.current.position.x = 0.61 + o
  })
  const parts = useMemo(() => CAR_PARTS, [])
  return (
    <group position={position} rotation={[0, rotationY, 0]} onClick={onClick}>
      <Prop id="lift:car" parts={parts} glow={CAR_GLOW} shadow={false} />
      <group ref={left} position={[-0.61, 0, DOOR_Z]}>
        <Prop id="lift:leaf" parts={LEAF} shadow={false} />
      </group>
      <group ref={right} position={[0.61, 0, DOOR_Z]}>
        <Prop id="lift:leaf" parts={LEAF} shadow={false} />
      </group>
    </group>
  )
}
