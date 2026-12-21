import { describe, expect, it } from 'vitest'
import { highlightText } from './townHighlights'

describe('첫 화면 현황 한 줄', () => {
  it('가장 붐비는 층에 두 명 이상이면 층을 짚어 준다', () => {
    expect(highlightText({ total: 13, topFloor: { buildingId: 'samsung', floor: 17, residents: 8 }, topBuilding: { buildingId: 'samsung', residents: 8 } })).toBe(
      '지금 삼성전자 17층에 8명 상주중 · 전체 입주민 13명',
    )
  })
  it('통합 저층은 1층, 옥상은 옥상으로', () => {
    expect(highlightText({ total: 3, topFloor: { buildingId: 'samsung', floor: 1, residents: 3 }, topBuilding: null })).toBe('지금 삼성전자 1층에 3명 상주중 · 전체 입주민 3명')
    expect(highlightText({ total: 2, topFloor: { buildingId: 'samsung', floor: 28, residents: 2 }, topBuilding: null })).toBe('지금 삼성전자 옥상에 2명 상주중 · 전체 입주민 2명')
  })
  it('한 층에 한 명뿐이면 빌딩 단위로, 아무도 없으면 첫 입주 안내', () => {
    expect(highlightText({ total: 2, topFloor: { buildingId: 'skhynix', floor: 120, residents: 1 }, topBuilding: { buildingId: 'skhynix', residents: 2 } })).toBe(
      '지금 SK하이닉스에 2명 입주 · 전체 입주민 2명',
    )
    expect(highlightText({ total: 0, topFloor: null, topBuilding: null })).toBe('아직 입주민이 없어요 · 첫 입주민이 되어 보세요')
  })
})
