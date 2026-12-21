import { useEffect } from 'react'
import { create } from 'zustand'
import { BUILDINGS, type BuildingId } from '../config/buildings'
import { priceChange, type PriceChange } from './priceChange'

/** 마을 빌딩 이름표의 등락 (빌딩별). 아직 못 받았거나 실패한 종목은 없음 */
export const useTownQuotes = create<{
  changes: Partial<Record<BuildingId, PriceChange>>
  /** 현재가 (프로필의 내 평단가 대비 수익률용) */
  prices: Partial<Record<BuildingId, number>>
  /** 개발 서버 예시 데이터인지 */
  demo: boolean
}>(() => ({ changes: {}, prices: {}, demo: false }))

type Row = { symbol: string; price: number; prevClose: number }

/** 개발 서버에서 시세 서버에 닿지 않을 때만 쓰는 예시 등락 (실제 시세 아님) */
function demoRows(): Row[] {
  const pcts = [2.35, -1.82, 0, 12.5, -10.2, 0.8, -0.4, 5.1, -3.3, 1.1]
  return BUILDINGS.map((b, i) => ({ symbol: b.ticker, price: 100000 * (1 + pcts[i % pcts.length] / 100), prevClose: 100000 }))
}

async function load() {
  if (document.hidden) return
  let rows: Row[]
  let demo = false
  try {
    const r = await fetch('/api/quote?all=1')
    if (!r.ok) throw new Error(`quotes_${r.status}`)
    rows = (await r.json()) as Row[]
  } catch {
    if (!import.meta.env.DEV) return // 못 받으면 지난 값을 그대로 둔다
    rows = demoRows()
    demo = true
  }
  const changes: Partial<Record<BuildingId, PriceChange>> = {}
  const prices: Partial<Record<BuildingId, number>> = {}
  for (const b of BUILDINGS) {
    const row = rows.find((x) => x.symbol === b.ticker)
    const c = row && priceChange(row.price, row.prevClose)
    if (c) changes[b.id] = c
    if (row && row.price > 0) prices[b.id] = row.price
  }
  useTownQuotes.setState({ changes, prices, demo })
}

let users = 0
let timer = 0
/** 마을에 있는 동안 1분마다 등락을 새로 받는다 (서버도 1분 캐시, 탭이 안 보이면 쉰다) */
export function useTownQuotesPolling() {
  useEffect(() => {
    if (users++ === 0) {
      load()
      timer = window.setInterval(load, 60_000)
      document.addEventListener('visibilitychange', load)
    }
    return () => {
      if (--users === 0) {
        window.clearInterval(timer)
        document.removeEventListener('visibilitychange', load)
      }
    }
  }, [])
}
