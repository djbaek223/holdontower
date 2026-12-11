import { describe, expect, it } from 'vitest'
import { BUILDINGS } from '../config/buildings'
import { entrancePoint } from './layout'
import { CAFE, FOUNTAIN, HOUSES, ISLAND, OBSTACLES, TOWN_HALL, isWalkable } from './townPlan'
import { OFFICE_FRONT_BLOCKS, isOffice } from './buildingDesign'

describe('isWalkable (탭 이동 가능 여부)', () => {
  it('길·광장 빈 곳은 갈 수 있다', () => {
    expect(isWalkable(14, 22)).toBe(true)
    expect(isWalkable(0, 16)).toBe(true) // 시작 위치
  })

  it('빌딩·시청·집·카페·분수 안쪽은 갈 수 없다', () => {
    for (const b of BUILDINGS) expect(isWalkable(b.position[0], b.position[1])).toBe(false)
    expect(isWalkable(TOWN_HALL.p[0], TOWN_HALL.p[2])).toBe(false)
    expect(isWalkable(HOUSES[0].p[0], HOUSES[0].p[2])).toBe(false)
    expect(isWalkable(CAFE.p[0], CAFE.p[2])).toBe(false)
    expect(isWalkable(FOUNTAIN.p[0], FOUNTAIN.p[2])).toBe(false)
  })

  it('건물 입구 앞 지점은 갈 수 있다 (빌딩을 탭하면 입구로 걸어간다)', () => {
    for (const b of BUILDINGS) {
      const e = entrancePoint(b)
      expect(isWalkable(e.x, e.z)).toBe(true)
    }
  })

  it('건물 가장자리에서 캐릭터 반지름(0.6) 안쪽은 갈 수 없고, 바깥은 갈 수 있다', () => {
    const o = OBSTACLES[0]
    const mid = (o.z0 + o.z1) / 2
    expect(isWalkable(o.x1 + 0.3, mid)).toBe(false)
    expect(isWalkable(o.x1 + 0.8, mid)).toBe(true)
  })

  it('섬 가장자리 밖은 갈 수 없다', () => {
    expect(isWalkable(ISLAND.halfX - 1, 0)).toBe(false)
    expect(isWalkable(0, ISLAND.halfZ + 3)).toBe(false)
  })

  it('낮은 사무동(삼성전자) 정문 앞 화단·표지석은 막히고, 입구 앞은 열려 있다', () => {
    const b = BUILDINGS.find(isOffice)!
    const [cx, cz] = b.position
    for (const [x0, x1, z0, z1] of OFFICE_FRONT_BLOCKS) expect(isWalkable(cx + (x0 + x1) / 2, cz + (z0 + z1) / 2)).toBe(false)
    const e = entrancePoint(b)
    expect(isWalkable(e.x, e.z)).toBe(true)
    expect(isWalkable(e.x, e.z + 2)).toBe(true) // 입구에서 앞마당으로 나가는 길
  })
})
