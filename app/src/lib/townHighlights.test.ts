import { describe, expect, it } from 'vitest'
import { highlightText, type LiveStats } from './townHighlights'

const h = { total: 14, topFloor: { buildingId: 'samsung' as const, floor: 17, residents: 8 }, topBuilding: { buildingId: 'samsung' as const, residents: 10 } }
const live = (x: Partial<LiveStats>): LiveStats => ({ online: 0, town: 0, lobbies: [], lounges: [], ...x })

describe('첫 화면 현황 한 줄 (실시간 접속)', () => {
  it('가장 붐비는 층 라운지를 짚고, 접속·입주민 수를 붙인다', () => {
    const s = live({ online: 6, town: 2, lobbies: [{ building: 'samsung', count: 1 }], lounges: [{ building: 'samsung', floor: 17, count: 3 }] })
    expect(highlightText(h, s)).toBe('지금 삼성전자 17층에 3명 상주중 · 접속 6명 · 입주민 14명')
  })
  it('라운지가 비었으면 로비, 로비도 비었으면 마을', () => {
    expect(highlightText(h, live({ online: 3, town: 1, lobbies: [{ building: 'skhynix', count: 2 }] }))).toBe('지금 SK하이닉스 로비에 2명 · 접속 3명 · 입주민 14명')
    expect(highlightText(h, live({ online: 2, town: 2 }))).toBe('지금 마을에 2명 산책중 · 입주민 14명')
  })
  it('통합 저층은 1층, 옥상은 옥상으로', () => {
    expect(highlightText(null, live({ online: 2, lounges: [{ building: 'samsung', floor: 1, count: 2 }] }))).toBe('지금 삼성전자 1층에 2명 상주중 · 접속 2명')
    expect(highlightText(null, live({ online: 1, lounges: [{ building: 'samsung', floor: 28, count: 1 }] }))).toBe('지금 삼성전자 옥상에 1명 상주중 · 접속 1명')
  })
  it('아무도 접속하지 않았으면 그렇게 말한다', () => {
    expect(highlightText(h, live({}))).toBe('지금은 조용해요 · 전체 입주민 14명')
    expect(highlightText({ total: 0, topFloor: null, topBuilding: null }, live({}))).toBe('아직 입주민이 없어요 · 첫 입주민이 되어 보세요')
  })
  it('모르는 빌딩은 건너뛴다', () => {
    expect(highlightText(null, live({ online: 3, lounges: [{ building: 'samsunglife', floor: 5, count: 2 }, { building: 'semco', floor: 50, count: 1 }] }))).toBe(
      '지금 삼성전기 50층에 1명 상주중 · 접속 3명',
    )
  })
})

describe('첫 화면 현황 한 줄 (실시간 서버를 못 읽을 때: 입주 기록)', () => {
  it("'상주중' 대신 '입주'로 쓴다", () => {
    expect(highlightText(h)).toBe('삼성전자 17층에 8명 입주 · 전체 입주민 14명')
  })
  it('한 층에 한 명뿐이면 빌딩 단위로, 아무도 없으면 첫 입주 안내', () => {
    expect(highlightText({ total: 2, topFloor: { buildingId: 'skhynix', floor: 120, residents: 1 }, topBuilding: { buildingId: 'skhynix', residents: 2 } })).toBe(
      'SK하이닉스에 2명 입주 · 전체 입주민 2명',
    )
    expect(highlightText({ total: 0, topFloor: null, topBuilding: null })).toBe('아직 입주민이 없어요 · 첫 입주민이 되어 보세요')
    expect(highlightText(null)).toBeNull()
  })
})
