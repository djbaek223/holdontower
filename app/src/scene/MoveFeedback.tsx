import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useApp } from '../store'
import {
  CircleGeometry,
  Color,
  Group,
  MeshBasicMaterial,
  Vector3,
  OrthographicCamera,
  PlaneGeometry,
  RingGeometry,
} from 'three'

/**
 * 탭 이동 표시.
 *  - 도착 지점 표식(파란 고리 + 작은 마름모) · 도착 효과 · 못 가는 곳 거절 표시
 *  - 새 표식은 목적지(target)가 바뀌는 것을 보고 만든다. 그래서 땅 탭, 빌딩 입구·엘리베이터로 이동 모두 같은 표시가 뜬다.
 *    마을·빌딩 로비·층 라운지가 같이 쓰며, 각 화면은 목적지를 돌려주는 함수와 캐릭터 위치만 넘긴다.
 *  - 지오메트리·재질은 하나씩 만들어 계속 쓴다 (탭할 때마다 새로 만들지 않는다). 프레임마다 객체도 만들지 않는다.
 */

// 색: 앱 UI 의 파란 기본 버튼색(--primary)과 노란 강조색을 쓴다. 풀(연두)·돌길(베이지) 어디서나 보이도록
// 표식 둘레에 흰 테두리를 한 겹 두른다.
const BLUE = new Color('#2563eb')
const AMBER = new Color('#fbbf24') // 도착하는 순간 밝아지는 색 (HUD 의 노란 강조색)
const SOFT = new Color('#60a5fa')
const RED = '#ef4444'

const FLAT = -Math.PI / 2
const geo = {
  ring: new RingGeometry(0.78, 1, 40).rotateX(FLAT),
  ringEdge: new RingGeometry(0.69, 1.09, 40).rotateX(FLAT), // 파란 고리 안팎의 흰 테두리
  disc: new CircleGeometry(0.78, 40).rotateX(FLAT),
  diamond: new CircleGeometry(0.22, 4).rotateX(FLAT),
  diamondEdge: new CircleGeometry(0.34, 4).rotateX(FLAT),
  bar: new PlaneGeometry(1.1, 0.22).rotateX(FLAT),
  barEdge: new PlaneGeometry(1.22, 0.38).rotateX(FLAT),
}

const mat = (color: Color | string, opacity = 1) =>
  new MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    // 바닥(돌길·풀)과 겹쳐도 깜빡이지 않게 살짝 앞으로, 건물 뒤에서는 가려지게 깊이 검사는 유지
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  })
const M = {
  ring: mat(BLUE.clone()),
  edge: mat('#ffffff'),
  disc: mat(SOFT.clone()),
  diamond: mat(BLUE.clone()),
  wave: mat(AMBER.clone()),
  bad: mat(RED),
  badEdge: mat('#ffffff'),
}
// 못 가는 곳은 건물 발자국 안쪽(건물 아래 바닥)이라 깊이 검사를 하면 건물에 가려진다. 짧게 보이는 거절 표시라 위에 그린다
M.bad.depthTest = false
M.badEdge.depthTest = false

const noRaycast = () => null
const viewDir = new Vector3()
/** 땅 위 높이: 마을은 돌길 윗면(0.17)보다 위, 실내 바닥은 평평해서 낮게 */
export const TOWN_Y = 0.22
export const ROOM_Y = 0.07
/** 화면에서 보이는 크기를 줌에 상관없이 비슷하게 (표식 반지름 px → 월드 단위, 상·하한) */
const MARK_PX = 18
const MARK_MIN = 0.7
const MARK_MAX = 3.2

const APPEAR_MS = 200
const ARRIVE_MS = 420
const CANCEL_MS = 160
const BAD_MS = 520

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)

/** 못 가는 곳을 탭했을 때 (Island 에서 부른다). 시작 시각은 다음 프레임이 애니메이션 시계로 정한다 */
const bad = { on: false, fresh: false, x: 0, z: 0, t0: 0 }
export function showInvalidDestination(x: number, z: number) {
  bad.on = true
  bad.fresh = true
  bad.x = x
  bad.z = z
  useApp.getState().showHint('여기는 갈 수 없어요')
}

type Phase = 'off' | 'appear' | 'idle' | 'arrive' | 'cancel'

export function MoveFeedback({
  target,
  pos,
  y = TOWN_Y,
}: {
  /** 지금 목적지 (없으면 null). 같은 목적지에서는 같은 객체를 돌려줘야 한다 */
  target: () => Vector3 | null
  /** 내 캐릭터 위치 (매 프레임 바뀌는 같은 객체) */
  pos: Vector3
  y?: number
}) {
  // 다른 화면에서 남은 거절 표시가 새 화면에 나타나지 않게
  useEffect(() => {
    bad.on = false
    return () => {
      bad.on = false
    }
  }, [])
  const mark = useRef<Group>(null)
  const wave = useRef<Group>(null)
  const badGroup = useRef<Group>(null)
  const clk = useRef({ t: 0 }).current
  const fx = useRef({
    ref: null as unknown as object | null, // 지금 추적 중인 player.target
    phase: 'off' as Phase,
    t0: 0,
    x: 0,
    z: 0,
  }).current

  useFrame((state, delta) => {
    const zoom = (state.camera as OrthographicCamera).zoom || 1
    const R = clamp(MARK_PX / zoom, MARK_MIN, MARK_MAX)
    // 애니메이션 시계: 한 프레임에 최대 50ms 만 흐른다. 잠깐 버벅여도 효과가 통째로 건너뛰어지지 않는다
    clk.t += Math.min(delta * 1000, 50)
    const now = clk.t
    const tgt = target()

    // ---- player.target 이 바뀌었는지 보고 상태를 정한다
    if (tgt !== fx.ref) {
      if (tgt) {
        // 새 목적지: 이전 표식은 바로 지우고 새로 띄운다
        fx.ref = tgt
        fx.x = tgt.x
        fx.z = tgt.z
        fx.phase = 'appear'
        fx.t0 = now
      } else {
        // 목적지가 없어졌다: 거의 도착했으면 도착 효과, 아니면(막힘·키보드 등) 그냥 사라짐
        const near = Math.hypot(pos.x - fx.x, pos.z - fx.z) < 0.4
        fx.ref = null
        fx.phase = near ? 'arrive' : 'cancel'
        fx.t0 = now
      }
    }
    const age = now - fx.t0
    if (fx.phase === 'appear' && age >= APPEAR_MS) fx.phase = 'idle'
    if ((fx.phase === 'arrive' && age >= ARRIVE_MS) || (fx.phase === 'cancel' && age >= CANCEL_MS)) fx.phase = 'off'

    // ---- 도착 표식
    const m = mark.current
    const w = wave.current
    if (m && w) {
      m.visible = fx.phase !== 'off'
      w.visible = fx.phase === 'arrive'
      if (m.visible) {
        let s = 1
        let a = 1
        let flash = 0
        if (fx.phase === 'appear') {
          const e = easeOut(age / APPEAR_MS)
          s = 0.6 + 0.4 * e // 살짝 커지며 나타남
          a = clamp(age / 120, 0, 1)
        } else if (fx.phase === 'arrive') {
          const u = age / ARRIVE_MS
          flash = u < 0.3 ? u / 0.3 : 1 - (u - 0.3) / 0.7 // 잠깐 밝아졌다 가라앉음
          a = 1 - clamp((u - 0.35) / 0.65, 0, 1)
          s = 1 - 0.12 * easeOut(u)
          // 퍼지는 작은 고리
          w.scale.setScalar(R * (1 + 0.7 * easeOut(u)))
          M.wave.opacity = 0.85 * (1 - u)
        } else if (fx.phase === 'cancel') {
          a = 1 - age / CANCEL_MS
        }
        m.position.set(fx.x, y, fx.z)
        w.position.set(fx.x, y, fx.z)
        m.scale.setScalar(R * s)
        M.ring.opacity = a
        M.edge.opacity = 0.92 * a
        M.disc.opacity = 0.3 * a
        M.diamond.opacity = a
        // 도착하는 순간 파랑이 노랑으로 밝아졌다 돌아온다
        M.ring.color.copy(BLUE).lerp(AMBER, flash)
        M.diamond.color.copy(BLUE).lerp(AMBER, flash)
        M.disc.color.copy(SOFT).lerp(AMBER, flash * 0.7)
      }
    }

    // ---- 못 가는 곳 표시
    const b = badGroup.current
    if (b) {
      if (bad.fresh) {
        bad.fresh = false
        bad.t0 = now
      }
      const u = (now - bad.t0) / BAD_MS
      if (bad.on && u >= 1) bad.on = false
      b.visible = bad.on
      if (bad.on) {
        b.position.set(bad.x, y, bad.z)
        b.scale.setScalar(R * (0.75 + 0.25 * easeOut(u / 0.25)))
        // 아이소메트릭 시점에서도 X 로 보이게, 막대가 화면 대각선이 되도록 카메라 방향에 맞춰 돌린다
        state.camera.getWorldDirection(viewDir)
        b.rotation.y = Math.atan2(-viewDir.z, viewDir.x)
        const fade = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45
        M.bad.opacity = fade
        M.badEdge.opacity = 0.92 * fade
      }
    }
  })

  return (
    <>
      {/* 도착 표식: 파란 고리 + 옅은 원판 + 작은 마름모, 모두 흰 테두리 */}
      <group ref={mark} visible={false}>
        <mesh geometry={geo.disc} material={M.disc} renderOrder={10} raycast={noRaycast} />
        <mesh geometry={geo.ringEdge} material={M.edge} renderOrder={11} raycast={noRaycast} />
        <mesh geometry={geo.ring} material={M.ring} renderOrder={12} raycast={noRaycast} />
        <mesh geometry={geo.diamondEdge} material={M.edge} renderOrder={13} raycast={noRaycast} />
        <mesh geometry={geo.diamond} material={M.diamond} renderOrder={14} raycast={noRaycast} />
      </group>
      {/* 도착하면 살짝 퍼지는 노란 고리 */}
      <group ref={wave} visible={false}>
        <mesh geometry={geo.ring} material={M.wave} renderOrder={9} raycast={noRaycast} />
      </group>
      {/* 못 가는 곳: 빨간 고리 + X (흰 테두리) */}
      <group ref={badGroup} visible={false}>
        <mesh geometry={geo.ringEdge} material={M.badEdge} renderOrder={13} raycast={noRaycast} />
        <mesh geometry={geo.barEdge} material={M.badEdge} scale={0.7} rotation={[0, Math.PI / 4, 0]} renderOrder={13} raycast={noRaycast} />
        <mesh geometry={geo.barEdge} material={M.badEdge} scale={0.7} rotation={[0, -Math.PI / 4, 0]} renderOrder={13} raycast={noRaycast} />
        <mesh geometry={geo.ring} material={M.bad} renderOrder={14} raycast={noRaycast} />
        <mesh geometry={geo.bar} material={M.bad} scale={0.7} rotation={[0, Math.PI / 4, 0]} renderOrder={14} raycast={noRaycast} />
        <mesh geometry={geo.bar} material={M.bad} scale={0.7} rotation={[0, -Math.PI / 4, 0]} renderOrder={14} raycast={noRaycast} />
      </group>
    </>
  )
}
