import { describe, expect, it } from 'vitest'
import { changeLabel, priceChange } from './priceChange'

describe('빌딩 이름표 등락', () => {
  it('상승·하락·보합', () => {
    expect(priceChange(102350, 100000)).toMatchObject({ level: 'up', mark: '▲', text: '+2.35%' })
    expect(priceChange(98180, 100000)).toMatchObject({ level: 'down', mark: '▼', text: '-1.82%' })
    expect(priceChange(100000, 100000)).toMatchObject({ level: 'flat', mark: '−', text: '0.00%' })
  })
  it('소수 둘째 자리에서 0 이면 보합', () => {
    expect(priceChange(100004, 100000)?.level).toBe('flat')
    expect(priceChange(100005, 100000)?.level).toBe('up')
  })
  it('±5% 이상이면 급등·급락', () => {
    expect(priceChange(112500, 100000)).toMatchObject({ level: 'surge', text: '+12.50%' })
    expect(priceChange(89800, 100000)).toMatchObject({ level: 'plunge', text: '-10.20%' })
    expect(priceChange(105000, 100000)?.level).toBe('surge')
    expect(priceChange(104990, 100000)?.level).toBe('up')
  })
  it('전일 종가가 없으면 표시 안 함', () => {
    expect(priceChange(100, 0)).toBeNull()
    expect(priceChange(NaN, 100)).toBeNull()
  })
  it('읽어 주는 말', () => {
    expect(changeLabel(priceChange(102350, 100000)!)).toBe('2.35% 상승')
    expect(changeLabel(priceChange(89800, 100000)!)).toBe('10.20% 급락')
    expect(changeLabel(priceChange(1, 1)!)).toBe('보합')
  })
})
