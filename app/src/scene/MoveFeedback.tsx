import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  CircleGeometry,
  Color,
  InstancedMesh,
  Group,
  MeshBasicMaterial,
  Object3D,
  Vector3,
  OrthographicCamera,
  PlaneGeometry,
  RingGeometry,
} from 'three'
import { player } from '../store'
import { OBSTACLES, inRect } from './townPlan'

/**
 * 탭 이동 표시.
 *  - 도착 지점 표식(얇은 고리 + 작은 마름모) · 걷는 동안 이어지는 점선 · 도착 효과 · 못 가는 곳 거절 표시
 *  - 새 표식은 player.target 이 바뀌는 것을 보고 만든다. 그래서 땅 탭, 빌딩 입구 이동 모두 같은 표시가 뜨고,
 *    Player·Island 는 이 파일을 거의 몰라도 된다.
 *  - 지오메트리·재질은 하나씩 만들어 계속 쓴다 (탭할 때마다 새로 만들지 않는다). 프레임마다 객체도 만들지 않는다.
 *  - 마을에는 길찾기가 없어(직선으로 걷다 건물에서 밀려남) 점선도 직선이다. 건물 위에 걸친 점만 숨긴다.
 */

const CYAN = new Color('#22d3ee')
const WHITE = new Color('#ecfeff')
const ORANGE = '#f97316'

const FLAT = -Math.PI / 2
const geo = {
  ring: new RingGeometry(0.84, 1, 40).rotateX(FLAT),
  disc: new CircleGeometry(0.84, 40).rotateX(FLAT),
  diamond: new CircleGeometry(0.2, 4).rotateX(FLAT),
  dot: new CircleGeometry(1, 10).rotateX(FLAT),
  bar: new PlaneGeometry(1.1, 0.2).rotateX(FLAT),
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
  ring: mat(CYAN.clone()),
  disc: mat(CYAN.clone()),
  diamond: mat(CYAN.clone()),
  wave: mat(CYAN.clone()),
  path: mat('#38bdf8', 0.75),
  bad: mat(ORANGE),
}
// 못 가는 곳은 건물 발자국 안쪽(건물 아래 바닥)이라 깊이 검사를 하면 건물에 가려진다. 짧게 보이는 거절 표시라 위에 그린다
M.bad.depthTest = false

const noRaycast = () => null
const viewDir = new Vector3()
/** 땅 위 높이: 돌길 윗면(0.17)보다 위 */
const Y = 0.22
/** 화면에서 보이는 크기를 줌에 상관없이 비슷하게 (표식 반지름 px → 월드 단위, 상·하한) */
const MARK_PX = 18
const MARK_MIN = 0.7
const MARK_MAX = 3.2

const APPEAR_MS = 200
const ARRIVE_MS = 420
const CANCEL_MS = 160
const BAD_MS = 520

const PATH_N = 48
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)

/** 못 가는 곳을 탭했을 때 (Island 에서 부른다). 시작 시각은 다음 프레임이 애니메이션 시계로 정한다 */
const bad = { on: false, fresh: false, x: 0, z: 0, t0: 0 }
export function showInvalidDestination(x: number, z: number) {
  bad.on = true
  bad.fresh = true
  bad.x = x
  bad.z = z
}

type Phase = 'off' | 'appear' | 'idle' | 'arrive' | 'cancel'

export function MoveFeedback() {
  const mark = useRef<Group>(null)
  const wave = useRef<Group>(null)
  const badGroup = useRef<Group>(null)
  const dots = useRef<InstancedMesh>(null)
  const dummy = useRef(new Object3D()).current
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
    const tgt = player.target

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
        const near = Math.hypot(player.position.x - fx.x, player.position.z - fx.z) < 0.4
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
          M.wave.opacity = 0.7 * (1 - u)
        } else if (fx.phase === 'cancel') {
          a = 1 - age / CANCEL_MS
        }
        m.position.set(fx.x, Y, fx.z)
        w.position.set(fx.x, Y, fx.z)
        m.scale.setScalar(R * s)
        M.ring.opacity = 0.95 * a
        M.disc.opacity = 0.18 * a
        M.diamond.opacity = a
        M.ring.color.copy(CYAN).lerp(WHITE, flash)
        M.diamond.color.copy(CYAN).lerp(WHITE, flash)
        M.disc.color.copy(CYAN).lerp(WHITE, flash * 0.6)
      }
    }

    // ---- 걷는 동안 점선 (캐릭터 ~ 목적지 직선)
    const d = dots.current
    if (d) {
      let shown = 0
      if (fx.ref && (fx.phase === 'appear' || fx.phase === 'idle')) {
        const dx = player.position.x - fx.x
        const dz = player.position.z - fx.z
        const len = Math.hypot(dx, dz)
        if (len > 1.6) {
          const ux = dx / len
          const uz = dz / len
          const dotR = clamp(3 / zoom, 0.07, 0.45)
          // 점 간격은 화면에서 비슷하게, 길이 너무 길면 PATH_N 개로 늘려 잡는다
          const sp = Math.max(clamp(11 / zoom, 0.6, 2.4), len / PATH_N)
          const start = R * 1.3
          const fadeEnd = 1.0 // 캐릭터 발밑 근처 점은 지운다
          for (let k = 0; k < PATH_N; k++) {
            const dist = start + k * sp
            if (dist >= len - fadeEnd) break
            const x = fx.x + ux * dist
            const z = fx.z + uz * dist
            // 캐릭터에 가까워질수록 점이 작아지며 사라지고, 건물 위에 걸친 점은 숨긴다
            let f = clamp((len - fadeEnd - dist) / 1.5, 0, 1)
            if (f > 0 && OBSTACLES.some((o) => inRect(x, z, o, 0.3))) f = 0
            dummy.position.set(x, Y, z)
            dummy.scale.setScalar(Math.max(1e-4, dotR * f))
            dummy.updateMatrix()
            d.setMatrixAt(shown++, dummy.matrix)
          }
        }
      }
      d.count = shown
      d.instanceMatrix.needsUpdate = true
      d.visible = shown > 0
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
        b.position.set(bad.x, Y, bad.z)
        b.scale.setScalar(R * (0.75 + 0.25 * easeOut(u / 0.25)))
        // 아이소메트릭 시점에서도 X 로 보이게, 막대가 화면 대각선이 되도록 카메라 방향에 맞춰 돌린다
        state.camera.getWorldDirection(viewDir)
        b.rotation.y = Math.atan2(-viewDir.z, viewDir.x)
        M.bad.opacity = 0.95 * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45)
      }
    }
  })

  return (
    <>
      {/* 도착 표식: 얇은 고리 + 옅은 원판 + 작은 마름모 */}
      <group ref={mark} visible={false}>
        <mesh geometry={geo.disc} material={M.disc} renderOrder={10} raycast={noRaycast} />
        <mesh geometry={geo.ring} material={M.ring} renderOrder={11} raycast={noRaycast} />
        <mesh geometry={geo.diamond} material={M.diamond} renderOrder={12} raycast={noRaycast} />
      </group>
      {/* 도착하면 살짝 퍼지는 고리 */}
      <group ref={wave} visible={false}>
        <mesh geometry={geo.ring} material={M.wave} renderOrder={9} raycast={noRaycast} />
      </group>
      <instancedMesh
        ref={dots}
        args={[geo.dot, M.path, PATH_N]}
        frustumCulled={false}
        renderOrder={8}
        visible={false}
        raycast={noRaycast}
      />
      {/* 못 가는 곳: 주황 고리 + X */}
      <group ref={badGroup} visible={false}>
        <mesh geometry={geo.ring} material={M.bad} renderOrder={13} raycast={noRaycast} />
        <mesh geometry={geo.bar} material={M.bad} scale={0.7} rotation={[0, Math.PI / 4, 0]} renderOrder={13} raycast={noRaycast} />
        <mesh geometry={geo.bar} material={M.bad} scale={0.7} rotation={[0, -Math.PI / 4, 0]} renderOrder={13} raycast={noRaycast} />
      </group>
    </>
  )
}
