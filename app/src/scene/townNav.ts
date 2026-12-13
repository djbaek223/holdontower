import type { Vector3 } from 'three'
import { player } from '../store'
import { makeNav, type Rect } from './nav'
import { ISLAND, OBSTACLES, onIsland } from './townPlan'

/**
 * 마을 길찾기: 빌딩·시청·집·분수 같은 시설과 섬 가장자리를 피해 목적지까지 가장 짧은 길로 걷는다.
 * 격자 1m (섬 전체 약 5만 칸), 캐릭터 둘레 여유 0.85m (충돌 반지름 0.6 보다 조금 넉넉하게 해 모서리를 스치지 않는다).
 */
const RADIUS = 0.85
export const townNav = makeNav(
  OBSTACLES.map((o): Rect => [o.x0, o.x1, o.z0, o.z1]),
  { x0: -ISLAND.halfX, x1: ISLAND.halfX, z0: -ISLAND.halfZ, z1: ISLAND.halfZ },
  RADIUS,
  1,
  { outside: (x, z) => !onIsland(x, z) },
)

/** 내 캐릭터를 목적지까지 걷게 한다. player.target 은 최종 목적지(도착 표식), player.path 는 거쳐 갈 지점 */
export function walkTo(to: Vector3) {
  const path = townNav.findPath(player.position, to)
  player.path = path.slice(0, -1)
  player.target = to
}
