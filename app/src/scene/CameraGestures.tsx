import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { cameraRig, player, useApp } from '../store'
import { ISLAND } from './townPlan'
import { lastPointer, reportInteraction, townGesture, type GestureAction } from './touchGesture'

const GROUND = new Plane(new Vector3(0, 1, 0), 0)
const ray = new Raycaster()
const ndc = new Vector2()
const hitA = new Vector3()
const hitB = new Vector3()
const shift = new Vector3()
const offset = new Vector3()
const UP = new Vector3(0, 1, 0)
/** 지도 이동 버튼 속도 (화면 픽셀/초) */
const NUDGE_PX = 520
const screenRight = new Vector3()
const screenUp = new Vector3()
const pivot = new Vector3()

/** 팬 관성: 손을 뗀 뒤 미끄러지는 정도 (클수록 빨리 멈춘다, 1/초) */
const INERTIA_FRICTION = 7
/** 손을 떼기 직전 이 시간 동안의 끌기로 속도를 잰다 */
const INERTIA_SAMPLE_MS = 90
/** 마지막 끌기 뒤 이 시간 넘게 멈췄다 떼면 관성 없음 (정확히 멈추고 싶을 때) */
const INERTIA_HOLD_MS = 60
/** 화면 기준 최대 속도(px/초)와 멈추는 속도 */
const INERTIA_MAX_PX = 2400
const INERTIA_STOP_PX = 25

/** 캐릭터 보기: 카메라를 캐릭터로 옮기는 시간 */
const FOCUS_MS = 400
/** 캐릭터를 따라가기 시작하는 확대 배율 (Player 의 추적 공식에서 follow = 1 이 되는 값) */
const FOLLOW_ZOOM = 3.8
/** 확대·축소 버튼 전환 시간 */
const ZOOM_MS = 200

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * 마을 화면 터치 조작. 마우스·휠·키보드는 OrbitControls 가 그대로 맡고, 터치만 여기서 처리한다.
 * 한 손가락 끌기 = 화면 이동(손을 떼면 살짝 미끄러짐), 두 손가락 비틀기·나란히 좌우 끌기 = 회전(세로축),
 * 핀치 = 확대·축소. 두 손가락 조작은 손가락 가운데 밑의 땅을 중심으로 해서 손가락 밑 지도가 손가락을 따라온다.
 * 아이소메트릭 기울기(위아래 각도)는 바꾸지 않는다.
 */
export function CameraGestures() {
  const camera = useThree((s) => s.camera) as OrthographicCamera
  const gl = useThree((s) => s.gl)
  const connected = useThree((s) => s.events.connected) as HTMLElement | undefined
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null
  const applyRef = useRef<((a: GestureAction) => void) | null>(null)
  /** 팬 관성: 최근 끌기 기록과 현재 속도(월드 단위/초) */
  const inertia = useRef({ samples: [] as { t: number; dt: number; x: number; z: number }[], vx: 0, vz: 0, on: false }).current

  useEffect(() => {
    const el = connected ?? gl.domElement
    if (!controls) return

    /** 화면 좌표(client) 아래의 땅 위 점 */
    const groundAt = (x: number, y: number, out: Vector3) => {
      const r = el.getBoundingClientRect()
      ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
      camera.updateMatrixWorld()
      ray.setFromCamera(ndc, camera)
      return ray.ray.intersectPlane(GROUND, out)
    }

    /** 카메라와 바라보는 점을 함께 옮기고, 바라보는 점은 섬 안으로 제한한다 */
    const translate = (d: Vector3) => {
      const t = controls.target
      const nx = Math.max(-ISLAND.halfX, Math.min(ISLAND.halfX, t.x + d.x))
      const nz = Math.max(-ISLAND.halfZ, Math.min(ISLAND.halfZ, t.z + d.z))
      shift.set(nx - t.x, 0, nz - t.z)
      camera.position.add(shift)
      t.add(shift)
      return shift
    }

    const takeOver = () => {
      cameraRig.free = true
      cameraRig.focusing = false
      cameraRig.focusRequested = false
      useApp.getState().setCameraFree(true)
    }

    const onDown = (e: PointerEvent) => {
      lastPointer.type = e.pointerType
      // 버튼·패널 등 화면 UI 에서 시작한 터치는 지도 조작이 아니다
      if (e.pointerType !== 'touch' || !(e.target instanceof Node) || !el.contains(e.target)) return
      inertia.on = false // 미끄러지는 중에 누르면 그 자리에서 멈춘다
      inertia.samples.length = 0
      prevMoveTime = e.timeStamp
      townGesture.down(e.pointerId, e.clientX, e.clientY)
    }

    /** 두 손가락 가운데 밑의 땅(pivot)을 축으로 카메라와 바라보는 점을 함께 돌린다 */
    const rotateAround = (angle: number) => {
      offset.subVectors(camera.position, pivot).applyAxisAngle(UP, angle)
      camera.position.copy(pivot).add(offset)
      offset.subVectors(controls.target, pivot).applyAxisAngle(UP, angle)
      controls.target.copy(pivot).add(offset)
      translate(shift.set(0, 0, 0)) // 바라보는 점을 섬 안으로
      controls.update()
    }

    let moveTime = 0
    let prevMoveTime = 0
    const apply = (a: GestureAction) => {
      if (a.type === 'pan') {
        if (!groundAt(a.from.x, a.from.y, hitA) || !groundAt(a.to.x, a.to.y, hitB)) return
        takeOver()
        const d = translate(hitA.sub(hitB))
        // 처리 시각이 아니라 손가락이 움직인 시각으로 잰다 (화면이 잠깐 버벅여도 속도가 틀어지지 않게)
        const now = moveTime
        // dt: 직전 이동과의 간격 (브라우저가 여러 이동을 한 이벤트로 합쳐 보내도 속도가 맞게)
        inertia.samples.push({ t: now, dt: Math.max(1, now - prevMoveTime), x: d.x, z: d.z })
        while (inertia.samples.length && now - inertia.samples[0].t > INERTIA_SAMPLE_MS) inertia.samples.shift()
        reportInteraction('pan')
      } else {
        if ((a.twist !== 0 || a.dx !== 0) && groundAt(a.mid.x, a.mid.y, pivot)) {
          takeOver()
          // 비틀기: 화면에서 손가락을 시계 방향으로 돌리면 지도도 시계 방향으로 (카메라는 반대로 돈다)
          // 나란히 끌기: 데스크톱 마우스 끌기와 같은 방향·감도 (화면 높이만큼 끌면 한 바퀴)
          rotateAround(a.twist + (-2 * Math.PI * a.dx) / el.clientHeight)
          reportInteraction('rotate')
        }
        if (a.scale !== 1 && groundAt(a.mid.x, a.mid.y, hitA)) {
          takeOver()
          camera.zoom = Math.max(controls.minZoom, Math.min(controls.maxZoom, camera.zoom * a.scale))
          camera.updateProjectionMatrix()
          // 손가락 가운데 밑의 땅이 확대 뒤에도 손가락 가운데에 남도록 옮긴다
          if (groundAt(a.mid.x, a.mid.y, hitB)) translate(hitA.sub(hitB))
          reportInteraction('zoom')
        }
      }
      controls.update()
    }
    applyRef.current = apply

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      moveTime = e.timeStamp
      const a = townGesture.move(e.pointerId, e.clientX, e.clientY)
      if (a) apply(a)
      prevMoveTime = moveTime
    }

    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      const wasPan = townGesture.currentMode === 'pan'
      const now = e.timeStamp
      townGesture.up(e.pointerId, performance.now())
      if (townGesture.active) return
      // 한 손가락 끌기를 끝내면 그 속도로 살짝 미끄러진다 (멈췄다 떼면 미끄러지지 않음)
      const s = inertia.samples
      inertia.samples = []
      if (e.type !== 'pointerup' || !wasPan || !s.length || now - s[s.length - 1].t > INERTIA_HOLD_MS) return
      const span = Math.max(16, s.reduce((acc, p) => acc + p.dt, 0)) / 1000
      let vx = s.reduce((acc, p) => acc + p.x, 0) / span
      let vz = s.reduce((acc, p) => acc + p.z, 0) / span
      const px = Math.hypot(vx, vz) * camera.zoom
      if (px < INERTIA_STOP_PX * 4) return
      if (px > INERTIA_MAX_PX) {
        vx *= INERTIA_MAX_PX / px
        vz *= INERTIA_MAX_PX / px
      }
      Object.assign(inertia, { vx, vz, on: true })
    }

    // 손가락이 캔버스 밖(버튼 위 등)에서 떼어져도 놓치지 않게 window 에서 듣는다
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onUp, true)
    // iOS 사파리의 페이지 확대 제스처 막기
    const stop = (e: Event) => e.preventDefault()
    el.addEventListener('gesturestart', stop)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onUp, true)
      el.removeEventListener('gesturestart', stop)
      townGesture.reset()
      applyRef.current = null
    }
  }, [camera, gl, connected, controls])

  // 캐릭터 보기: 0.4초 동안 바라보는 점을 캐릭터로, 배율을 추적 배율까지 부드럽게 옮긴다
  const anim = useRef({ t0: 0, ms: FOCUS_MS, from: new Vector3(), zoomFrom: 1, zoomTo: 1 }).current
  // 확대·축소 버튼: 0.2초 동안 부드럽게
  const zoomAnim = useRef({ t0: 0, from: 1, to: 1, on: false }).current
  useFrame((_, rawDt) => {
    if (!controls) return
    cameraRig.azimuth = controls.getAzimuthalAngle()
    if (cameraRig.zoomBy !== 1) {
      const base = zoomAnim.on ? zoomAnim.to : camera.zoom
      Object.assign(zoomAnim, {
        t0: performance.now(),
        from: camera.zoom,
        to: Math.max(controls.minZoom, Math.min(controls.maxZoom, base * cameraRig.zoomBy)),
        on: true,
      })
      cameraRig.zoomBy = 1
    }
    if (zoomAnim.on) {
      const k = Math.min(1, (performance.now() - zoomAnim.t0) / ZOOM_MS)
      camera.zoom = zoomAnim.from + (zoomAnim.to - zoomAnim.from) * ease(k)
      camera.updateProjectionMatrix()
      if (k >= 1) zoomAnim.on = false
    }
    // 두 손가락 제스처는 프레임마다 한 번 (두 손가락 이동이 모두 반영된 뒤)
    const multi = townGesture.flush()
    if (multi) applyRef.current?.(multi)
    // 팬 관성
    if (inertia.on) {
      const dt = Math.min(rawDt, 0.05)
      const t = controls.target
      const nx = Math.max(-ISLAND.halfX, Math.min(ISLAND.halfX, t.x + inertia.vx * dt))
      const nz = Math.max(-ISLAND.halfZ, Math.min(ISLAND.halfZ, t.z + inertia.vz * dt))
      if (nx === t.x) inertia.vx = 0 // 섬 끝에 닿으면 그 방향은 멈춤
      if (nz === t.z) inertia.vz = 0
      shift.set(nx - t.x, 0, nz - t.z)
      camera.position.add(shift)
      t.add(shift)
      controls.update()
      const f = Math.exp(-INERTIA_FRICTION * dt)
      inertia.vx *= f
      inertia.vz *= f
      if (Math.hypot(inertia.vx, inertia.vz) * camera.zoom < INERTIA_STOP_PX) inertia.on = false
    }
    // 지도 이동 버튼: 누르고 있는 화면 방향으로 일정한 속도로 (화면 기준 초당 NUDGE_PX 픽셀)
    {
      const held = cameraRig.nudge.x || cameraRig.nudge.y
      const n = held ? cameraRig.nudge : performance.now() < cameraRig.tap.until ? cameraRig.tap : null
      if (n && (n.x || n.y)) {
        if (!cameraRig.free) {
          cameraRig.free = true
          cameraRig.focusing = false
          cameraRig.focusRequested = false
          useApp.getState().setCameraFree(true)
        }
        inertia.on = false
        // 화면 오른쪽·위쪽을 땅 위 방향으로 (위쪽 = 카메라가 바라보는 방향)
        screenRight.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize()
        screenUp.subVectors(controls.target, camera.position).setY(0).normalize()
        const step = (NUDGE_PX * Math.min(rawDt, 0.05)) / camera.zoom
        const t = controls.target
        const dx = (screenRight.x * n.x + screenUp.x * n.y) * step
        const dz = (screenRight.z * n.x + screenUp.z * n.y) * step
        const nx = Math.max(-ISLAND.halfX, Math.min(ISLAND.halfX, t.x + dx))
        const nz = Math.max(-ISLAND.halfZ, Math.min(ISLAND.halfZ, t.z + dz))
        shift.set(nx - t.x, 0, nz - t.z)
        camera.position.add(shift)
        t.add(shift)
        controls.update()
      }
    }
    if (cameraRig.focusRequested) {
      inertia.on = false
      cameraRig.focusRequested = false
      cameraRig.focusing = true
      anim.t0 = performance.now()
      anim.ms = cameraRig.focusMs
      cameraRig.focusMs = FOCUS_MS
      zoomAnim.on = false
      anim.from.copy(controls.target)
      anim.zoomFrom = camera.zoom
      anim.zoomTo = cameraRig.focusZoom
        ? Math.min(controls.maxZoom, cameraRig.baseZoom * cameraRig.focusZoom)
        : Math.min(controls.maxZoom, Math.max(camera.zoom, cameraRig.baseZoom * FOLLOW_ZOOM))
      cameraRig.focusZoom = 0
    }
    if (!cameraRig.focusing) return
    const t = Math.min(1, (performance.now() - anim.t0) / anim.ms)
    const k = ease(t)
    // 캐릭터가 걷는 중이어도 지금 위치를 향해 간다
    hitA.set(player.position.x, cameraRig.center.y, player.position.z)
    shift.lerpVectors(anim.from, hitA, k).sub(controls.target)
    camera.position.add(shift)
    controls.target.add(shift)
    camera.zoom = anim.zoomFrom + (anim.zoomTo - anim.zoomFrom) * k
    camera.updateProjectionMatrix()
    controls.update()
    if (t >= 1) {
      cameraRig.focusing = false
      cameraRig.free = false
      useApp.getState().setCameraFree(false)
    }
  })
  return null
}
