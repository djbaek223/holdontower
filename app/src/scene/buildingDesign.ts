import type { BuildingConfig } from '../config/buildings'
import { BUILDING_SCALE } from './layout'

/**
 * 낮은 사무동(design: 'office') 정문 앞 장식의 충돌 영역. 빌딩 중심 기준 [x0, x1, z0, z1], 정문은 +z 쪽.
 * OfficeBuilding.tsx 의 화단·표지석·가로등 위치와 같다. 정문 앞 입구 지점(0, d/2 + 1.5)은 막지 않는다.
 */
export const OFFICE_FRONT_BLOCKS: [number, number, number, number][] = [
  [-4.7, -2.5, 5.1, 6.4], // 왼쪽 화단
  [2.5, 4.7, 5.1, 6.4], // 오른쪽 화단
  [3.2, 6.4, 7.3, 9.0], // 표지석과 생울타리
  [-6.55, -6.05, 5.95, 6.45], // 왼쪽 가로등
  [6.05, 6.55, 5.95, 6.45], // 오른쪽 가로등
]

/** 코드로 만든 사옥(design: 'corp') 정문 양옆 화단. CorpBuilding.tsx 와 같다 */
export const CORP_FRONT_BLOCKS: [number, number, number, number][] = [
  [-4.7, -2.4, 5.1, 6.3],
  [2.4, 4.7, 5.1, 6.3],
]

export const isOffice = (b: BuildingConfig) => b.style.design === 'office'
export const isCorp = (b: BuildingConfig) => b.style.design === 'corp'

/** 정문 앞 장식 (모델 좌표) */
export const frontBlocks = (b: BuildingConfig) => (isOffice(b) ? OFFICE_FRONT_BLOCKS : isCorp(b) ? CORP_FRONT_BLOCKS : [])

/** 마을 좌표의 충돌 사각형 (모델 좌표 × 마을 배율) */
export function officeFrontObstacles(b: BuildingConfig) {
  const [cx, cz] = b.position
  const k = BUILDING_SCALE
  return frontBlocks(b).map(([x0, x1, z0, z1]) => ({ x0: cx + x0 * k, x1: cx + x1 * k, z0: cz + z0 * k, z1: cz + z1 * k }))
}
