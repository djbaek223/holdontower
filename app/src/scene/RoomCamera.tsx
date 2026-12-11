import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { player } from '../store'
import { lastPointer, roomGesture, type GestureAction } from './touchGesture'

/**
 * 빌딩 로비·층 라운지 카메라 (아이소메트릭, 기울기 고정).
 *  - 기본: 가로 화면은 방 전체, 세로 화면은 확대해서 내 캐릭터를 따라간다. 확대할수록 캐릭터 쪽으로 따라간다
 *  - 휠(데스크톱)·핀치(모바일): 확대·축소. 화면을 옮겨 둔 상태면 두 손가락 가운데를 향해 확대한다
 *  - 한 손가락 드래그(모바일): 화면 이동. 손가락 밑 바닥이 그대로 따라오고, 방 범위 밖으로는 나가지 않는다
 *  - 화면을 옮겨 둔 뒤 새로 걸어가기 시작하면(탭·키보드) 다시 캐릭터를 부드럽게 따라간다
 *  - 탭과 드래그 구분은 마을과 같은 규칙(roomGesture): 10px 넘게 움직이거나 두 손가락이면 탭이 아니다
 */

export type RoomView = {
  /** 기본 배율 대비 확대 배수 (방을 다시 들어와도 유지) */
  zoom: number
  /** 손가락으로 옮겨 둔 카메라 중심. null 이면 자동(캐릭터 따라가기) */
  free: Vector3 | null
}

const GROUND = new Plane(new Vector3(0, 1, 0), 0)
const ray = new Raycaster()
const ndc = new Vector2()
const hitA = new Vector3()
const hitB = new Vector3()
const want = new Vector3()

export function RoomCamera({
  view,
  center,
  dir,
  distance,
  baseZoom,
  zoomRange,
  bounds,
  me,
  target,
}: {
  view: RoomView
  /** 방 전체를 볼 때 바라보는 점 */
  center: Vector3
  /** 카메라 방향 (바라보는 점에서 카메라 쪽) */
  dir: Vector3
  distance: number
  /** 화면 크기별 기본 배율 */
  baseZoom: (w: number, h: number, portrait: boolean) => number
  zoomRange: [number, number]
  /** 화면 이동 범위 (방 바닥) */
  bounds: { x0: number; x1: number; z0: number; z1: number }
  /** 내 캐릭터 위치 */
  me: Vector3
  /** 지금 걸어가는 목적지 (바뀌면 화면 이동을 풀고 다시 따라간다) */
  target: () => Vector3 | null
}) {
  const camera = useThree((s) => s.camera) as OrthographicCamera
  const size = useThree((s) => s.size)
  const el = useThree((s) => s.gl.domElement)
  const look = useRef<Vector3 | null>(null)
  const zoomNow = useRef(view.zoom)
  const lastTarget = useRef<Vector3 | null>(target())
  const clampZoom = (z: number) => Math.min(zoomRange[1], Math.max(zoomRange[0], z))
  const portrait = size.width < size.height * 0.9
  const base = baseZoom(size.width, size.height, portrait)

  /** 바라보는 점에 카메라를 놓는다 */
  const place = (at: Vector3, zoom: number) => {
    camera.position.copy(at).addScaledVector(dir, distance)
    camera.lookAt(at)
    if (Math.abs(camera.zoom - zoom) > 1e-3) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }
  /** 화면 좌표(client) 아래의 바닥 위 점 */
  const groundAt = (x: number, y: number, out: Vector3) => {
    const r = el.getBoundingClientRect()
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    return ray.ray.intersectPlane(GROUND, out)
  }
  const clampFree = (p: Vector3) => {
    p.x = Math.min(bounds.x1, Math.max(bounds.x0, p.x))
    p.z = Math.min(bounds.z1, Math.max(bounds.z0, p.z))
  }

  const apply = (a: GestureAction) => {
    if (!look.current) return
    if (a.type === 'pan') {
      if (!groundAt(a.from.x, a.from.y, hitA) || !groundAt(a.to.x, a.to.y, hitB)) return
      const free = (view.free ??= look.current.clone())
      free.x += hitA.x - hitB.x
      free.z += hitA.z - hitB.z
      clampFree(free)
      look.current.copy(free)
      place(free, camera.zoom)
      return
    }
    // 두 손가락: 핀치만 쓴다 (방은 회전하지 않는다)
    if (a.scale === 1) return
    view.zoom = clampZoom(view.zoom * a.scale)
    zoomNow.current = view.zoom // 손가락을 바로 따라오게
    const z = base * view.zoom
    if (view.free && groundAt(a.mid.x, a.mid.y, hitA)) {
      // 옮겨 둔 화면이면 손가락 가운데 밑 바닥이 그대로 남도록
      place(view.free, z)
      if (groundAt(a.mid.x, a.mid.y, hitB)) {
        view.free.x += hitA.x - hitB.x
        view.free.z += hitA.z - hitB.z
        clampFree(view.free)
      }
      look.current.copy(view.free)
      place(view.free, z)
    } else place(look.current, z)
  }
  const applyRef = useRef(apply)
  applyRef.current = apply

  useEffect(() => {
    roomGesture.reset()
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      view.zoom = clampZoom(view.zoom * Math.exp(-e.deltaY * 0.0015))
    }
    const down = (e: PointerEvent) => {
      lastPointer.type = e.pointerType
      if (e.pointerType === 'touch') roomGesture.down(e.pointerId, e.clientX, e.clientY)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      const a = roomGesture.move(e.pointerId, e.clientX, e.clientY)
      if (a) applyRef.current(a)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'touch') roomGesture.up(e.pointerId, performance.now())
    }
    const stop = (e: Event) => e.preventDefault() // iOS 사파리 페이지 확대 막기
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('pointerdown', down)
    // 손가락이 캔버스 밖(버튼 위 등)에서 떼어져도 놓치지 않게 window 에서 듣는다
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    el.addEventListener('gesturestart', stop)
    el.style.touchAction = 'none'
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      el.removeEventListener('gesturestart', stop)
      roomGesture.reset()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el])

  useFrame((_, dt) => {
    // 두 손가락 제스처는 프레임마다 한 번 (두 손가락 이동이 모두 반영된 뒤)
    const multi = roomGesture.flush()
    if (multi) applyRef.current(multi)

    // 새로 걸어가기 시작하면(탭한 목적지가 바뀌거나 키보드) 옮겨 둔 화면을 풀고 다시 따라간다
    const t = target()
    if (t !== lastTarget.current) {
      lastTarget.current = t
      if (t) view.free = null
    }
    if (player.keys.x || player.keys.z) view.free = null

    zoomNow.current += (view.zoom - zoomNow.current) * Math.min(1, dt * 10)
    const zoom = base * zoomNow.current
    if (view.free) {
      if (!look.current) look.current = view.free.clone()
      look.current.copy(view.free)
    } else {
      // 확대할수록 내 캐릭터를 따라간다 (세로 화면은 처음부터 따라감)
      const follow = Math.max(portrait ? 0.75 : 0, Math.min(1, (zoomNow.current - 1) / 0.8))
      want.copy(center).lerp(me, follow * (portrait ? 1 : 0.9))
      if (portrait) want.setY(1.2)
      if (!look.current) look.current = want.clone()
      else look.current.lerp(want, Math.min(1, dt * 4))
    }
    place(look.current, zoom)
  })
  return null
}
