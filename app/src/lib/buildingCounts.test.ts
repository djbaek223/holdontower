import { describe, expect, it } from 'vitest'
import { buildingCounts, popularBuildings } from './buildingCounts'

describe('빌딩별 현황', () => {
  const live = {
    online: 9,
    town: 2,
    lobbies: [{ building: 'skhynix', count: 2 }, { building: 'nope', count: 5 }],
    lounges: [
      { building: 'skhynix', floor: 30, count: 1 },
      { building: 'hyundai', floor: 24, count: 4 },
    ],
  }
  it('로비와 층 라운지 접속을 합치고, 입주민 수를 붙인다', () => {
    const c = buildingCounts(live, [{ buildingId: 'samsung', residents: 8, topFloor: 17 }])
    expect(c.skhynix).toEqual({ online: 3, residents: 0, topFloor: null })
    expect(c.hyundai.online).toBe(4)
    expect(c.samsung).toEqual({ online: 0, residents: 8, topFloor: 17 })
  })
  it('입주 기록을 못 읽으면 입주민 수는 모름(null)', () => {
    expect(buildingCounts(null, null).samsung).toEqual({ online: 0, residents: null, topFloor: null })
  })
  it('인기 순위: 접속 → 입주민 → 설정 순서', () => {
    const c = buildingCounts(live, [{ buildingId: 'samsung', residents: 8, topFloor: 17 }, { buildingId: 'celltrion', residents: 2, topFloor: 3 }])
    expect(popularBuildings(c).slice(0, 4)).toEqual(['hyundai', 'skhynix', 'samsung', 'celltrion'])
  })
})
