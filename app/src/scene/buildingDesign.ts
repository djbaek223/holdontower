import type { BuildingConfig } from '../config/buildings'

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

export const isOffice = (b: BuildingConfig) => b.style.design === 'office'

/** 마을 좌표의 충돌 사각형 */
export function officeFrontObstacles(b: BuildingConfig) {
  if (!isOffice(b)) return []
  const [cx, cz] = b.position
  return OFFICE_FRONT_BLOCKS.map(([x0, x1, z0, z1]) => ({ x0: cx + x0, x1: cx + x1, z0: cz + z0, z1: cz + z1 }))
}
