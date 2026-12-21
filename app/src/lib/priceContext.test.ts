import { describe, expect, it } from 'vitest'
import { mergedNote, priceVsQuote } from './priceContext'

describe('priceVsQuote', () => {
  it('평단가가 현재가보다 높으면/낮으면 퍼센트로 말한다', () => {
    expect(priceVsQuote(450_000, 400_000)).toMatchObject({ level: 'above', text: '현재가보다 13% 높아요' })
    expect(priceVsQuote(170_000, 200_000)).toMatchObject({ level: 'below', text: '현재가보다 15% 낮아요' })
    expect(priceVsQuote(103_000, 100_000)).toMatchObject({ text: '현재가보다 3.0% 높아요' })
  })
  it('거의 같으면 같다고 한다', () => {
    expect(priceVsQuote(100_020, 100_000)).toMatchObject({ level: 'same', text: '현재가와 거의 같아요' })
  })
  it('값이 없거나 0이면 null', () => {
    expect(priceVsQuote(0, 100)).toBeNull()
    expect(priceVsQuote(100, 0)).toBeNull()
    expect(priceVsQuote(NaN, 100)).toBeNull()
  })
  it('통합 저층 설명', () => {
    expect(mergedNote(30)).toContain('30층 이하')
  })
})
