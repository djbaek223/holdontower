import type { BuildingConfig } from '../config/buildings'
import { player, useApp } from '../store'
import { entrancePoint } from '../scene/layout'

/** 건물을 나가 정문 앞 거리로 */
export function leaveBuilding(b: BuildingConfig) {
  player.position.copy(entrancePoint(b))
  player.position.z += 1
  useApp.getState().exit()
}
