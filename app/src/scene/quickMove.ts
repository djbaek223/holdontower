import { getBuilding, type BuildingId } from '../config/buildings'
import { cameraRig, player, useApp } from '../store'
import { entrancePoint } from './layout'

/** 빠른 이동 카메라 전환 시간 (0.5~1초) */
export const QUICK_MOVE_MS = 700
/** 빠른 이동 뒤 배율 (섬 전체 배율의 배수): 빌딩 전체와 입구 앞 캐릭터가 함께 보이게 */
const QUICK_MOVE_ZOOM = 1.85

/**
 * 검색·바로가기·목록에서 고른 빌딩의 입구 앞으로 곧바로 옮긴다.
 * 걷던 길은 취소하고, 카메라는 0.7초 동안 그쪽으로 옮겨 가며, 도착한 빌딩은 2초 동안 강조한다.
 */
export function quickMove(id: BuildingId) {
  const st = useApp.getState()
  if (st.insideBuilding) return
  const p = entrancePoint(getBuilding(id))
  player.position.set(p.x, 0, p.z)
  player.target = null
  player.path.length = 0
  st.select({ kind: 'building', id })
  st.flash(id)
  cameraRig.focusMs = QUICK_MOVE_MS
  cameraRig.focusZoom = QUICK_MOVE_ZOOM
  cameraRig.focusRequested = true
}
