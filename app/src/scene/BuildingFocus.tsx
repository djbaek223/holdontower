import { useMemo, useRef, useState, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { Box3, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import type { BuildingConfig } from '../config/buildings'
import { useApp } from '../store'
import { BUILDING_SIZE } from './layout'

/** 강조 색: 앰버 골드. 초록 잔디·하늘색 유리·흰 건물 어디서나 잘 보이고, 주가 색(빨강·파랑)과 겹치지 않는다 */
const GOLD = '#fbbf24'
const GOLD_DARK = '#d97706'
/** 빠른 이동으로 도착한 빌딩을 강조하는 시간 */
export const HIGHLIGHT_MS = 2000
const EDGE = 0.45

const box = new Box3()
const size = new Vector3()

/**
 * 고른 빌딩 둘레 강조.
 *  - 선택: 금색 건물 외곽선 (바닥 사각형 + 세로 모서리 + 지붕 사각형)과 바닥에 옅게 깔리는 금색
 *  - 빠른 이동 도착: 2초 동안 바닥에서 퍼지는 고리와 빛기둥
 */
export function BuildingFocus({ b, model }: { b: BuildingConfig; model: RefObject<Group | null> }) {
  const selected = useApp((s) => s.selected?.kind === 'building' && s.selected.id === b.id)
  const hl = useApp((s) => (s.highlight?.id === b.id ? s.highlight.at : null))
  const [height, setHeight] = useState(0)
  const edgeMat = useMemo(() => new MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 1, depthWrite: false }), [])
  const ringMat = useMemo(() => new MeshBasicMaterial({ color: GOLD_DARK, side: DoubleSide, transparent: true, opacity: 0, depthWrite: false }), [])
  const beamMat = useMemo(() => new MeshBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }), [])
  const pinMat = useMemo(() => new MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 1 }), [])
  const ring = useRef<Mesh>(null)
  const beam = useRef<Mesh>(null)
  const pin = useRef<Group>(null)
  const active = selected || hl != null

  useFrame(() => {
    if (!active) return
    // 건물 높이는 모델이 다 불러와진 뒤에 잰다 (처음 한 번, 아직 0 이면 다시)
    if (!height && model.current) {
      box.setFromObject(model.current).getSize(size)
      if (size.y > 0.5) setHeight(size.y)
    }
    const now = performance.now()
    edgeMat.opacity = 0.85 + 0.15 * (0.5 + 0.5 * Math.sin(now / 260)) // 늘 진하게, 살짝만 숨 쉰다
    const t = hl == null ? 1 : (now - hl) / HIGHLIGHT_MS
    const on = t >= 0 && t < 1
    if (ring.current) {
      ring.current.visible = on
      const k = (t * 2) % 1 // 2초 동안 두 번 퍼진다
      ring.current.scale.setScalar(1 + k * 0.9)
      ringMat.opacity = on ? (1 - k) * 0.95 : 0
    }
    const fade = on ? Math.sin(Math.PI * Math.min(1, t * 1.15)) : 0
    if (beam.current) {
      beam.current.visible = on
      beamMat.opacity = 0.32 * fade
    }
    if (pin.current) {
      // 지붕 위에서 통통 튀는 도착 표시
      pin.current.visible = on
      pin.current.position.y = (height || 12) + 3.5 + Math.abs(Math.sin(now / 160)) * 2
      pin.current.rotation.y = now / 400
      pinMat.opacity = Math.min(1, fade * 2)
    }
    if (!on && hl != null && !selected && t >= 1) useApp.setState((s) => (s.highlight?.at === hl ? { highlight: null } : s))
  })

  if (!active) return null
  const w = BUILDING_SIZE.w + 1.6
  const d = BUILDING_SIZE.d + 1.6
  const h = (height || 12) + 0.4
  const [x, z] = b.position
  const edges: [number, number, number, number, number, number][] = []
  // 바닥·지붕 사각형
  for (const y of [0.06, h]) {
    edges.push([0, y, d / 2, w, EDGE, EDGE], [0, y, -d / 2, w, EDGE, EDGE], [w / 2, y, 0, EDGE, EDGE, d], [-w / 2, y, 0, EDGE, EDGE, d])
  }
  // 세로 모서리
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) edges.push([(sx * w) / 2, h / 2, (sz * d) / 2, EDGE, h, EDGE])

  return (
    <group position={[x, 0, z]}>
      {selected &&
        edges.map(([ex, ey, ez, sx, sy, sz], i) => (
          <mesh key={i} position={[ex, ey, ez]} material={edgeMat} renderOrder={2}>
            <boxGeometry args={[sx, sy, sz]} />
          </mesh>
        ))}
      {selected && (
        // 바닥에 옅게 깔리는 선택 영역
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.22} depthWrite={false} />
        </mesh>
      )}
      <mesh ref={ring} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ringMat} visible={false} renderOrder={2}>
        <ringGeometry args={[w * 0.6, w * 0.6 + 1.8, 48]} />
      </mesh>
      <group ref={pin} visible={false}>
        <mesh material={pinMat} position={[0, 0, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[1.5, 3, 4]} />
        </mesh>
        <mesh material={pinMat} position={[0, 2.4, 0]}>
          <sphereGeometry args={[1.25, 16, 12]} />
        </mesh>
      </group>
      <mesh ref={beam} position={[0, h / 2 + 4, 0]} material={beamMat} visible={false} renderOrder={3}>
        <cylinderGeometry args={[w * 0.55, w * 0.55, h + 8, 32, 1, true]} />
      </mesh>
    </group>
  )
}
