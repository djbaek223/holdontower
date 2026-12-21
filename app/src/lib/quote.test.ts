import { describe, expect, it } from 'vitest'
// @ts-expect-error JS 모듈 (Vercel 함수)
import { parseChart } from '../../api/quote.js'
import { changeOf } from './quote'

const yahoo = {
  chart: {
    result: [
      {
        meta: { symbol: '005930.KS', currency: 'KRW', regularMarketPrice: 61000, chartPreviousClose: 60000, regularMarketTime: 1700000300, currentTradingPeriod: { regular: { start: 1700000000, end: 1700023400 } } },
        timestamp: [1700000000, 1700000060, 1700000120],
        indicators: { quote: [{ close: [60100, null, 61000] }] },
      },
    ],
    error: null,
  },
}

describe('quote', () => {
  it('Yahoo 응답에서 필요한 것만 추린다 (빈 값은 버린다)', () => {
    const q = parseChart(yahoo)
    expect(q.price).toBe(61000)
    expect(q.prevClose).toBe(60000)
    expect(q.points).toEqual([[1700000000, 60100], [1700000120, 61000]])
    expect(q.open).toBe(1700000000)
  })
  it('결과가 없으면 오류', () => {
    expect(() => parseChart({ chart: { result: null, error: { description: 'No data found' } } })).toThrow('No data found')
  })
  it('등락 표시', () => {
    const c = changeOf(parseChart(yahoo))
    expect(c.dir).toBe('up')
    expect(c.text).toBe('▲1,000 (+1.67%)')
  })
})

describe('모든 종목 시세 (/api/quote?all=1)', () => {
  it('현재가·전일 종가만, 실패한 종목은 빼고 준다', async () => {
    // @ts-expect-error JS 모듈 (Vercel 함수)
    const { allQuotes, SYMBOLS } = await import('../../api/quote.js')
    const rows = await allQuotes(async (s: string) => {
      if (s === '000660.KS') throw new Error('upstream_500')
      return { ...parseChart(yahoo), symbol: s }
    })
    expect(rows).toHaveLength(SYMBOLS.length - 1)
    expect(rows[0]).toEqual({ symbol: '005930.KS', price: 61000, prevClose: 60000, time: 1700000300 })
    expect(rows.some((r: { symbol: string }) => r.symbol === '000660.KS')).toBe(false)
  })
})
