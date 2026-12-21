import { describe, expect, it } from 'vitest'
import { movesBanner, returnRate } from './profile'

const p = (movesLeft?: number) => ({ buildingId: 'samsung' as const, avgPrice: 1, floor: 1, baseFloor: 1, movesLeft })

describe('returnRate (내 평단가 대비 수익률)', () => {
  it('오르면 빨강 +, 내리면 파랑 −, 소수 첫째 자리', () => {
    expect(returnRate(290_000, 324_800)).toMatchObject({ level: 'up', text: '+12.0%', mark: '▲' })
    expect(returnRate(180_000, 173_800)).toMatchObject({ level: 'down', text: '-3.4%', mark: '▼' })
    expect(returnRate(100_000, 100_020)).toMatchObject({ level: 'flat', text: '0.0%' })
  })
  it('값이 없으면 null', () => {
    expect(returnRate(0, 100)).toBeNull()
    expect(returnRate(100, 0)).toBeNull()
  })
})

describe('movesBanner', () => {
  it('빌딩 하나면 "1회 남음"', () => {
    expect(movesBanner([p(1)])?.text).toBe('평단가 변경 오늘 1회 남음')
  })
  it('여러 곳이면 가능한 빌딩 수', () => {
    expect(movesBanner([p(1), p(0), p(1)])).toMatchObject({ left: 2, total: 3, text: '평단가 변경 오늘 2곳 가능 (빌딩마다 1회)' })
  })
  it('모두 썼으면 안내, 횟수를 모르면 null', () => {
    expect(movesBanner([p(0)])?.left).toBe(0)
    expect(movesBanner([p(undefined)])).toBeNull()
    expect(movesBanner([])).toBeNull()
  })
})
