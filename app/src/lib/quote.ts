import { useEffect, useState } from 'react'

/** /api/quote 응답 (api/quote.js parseChart). 시각은 모두 초 단위 */
export type Quote = {
  symbol: string
  currency: string
  price: number
  prevClose: number
  /** 마지막 체결 시각 */
  time: number
  /** 오늘 정규장 시작·끝 */
  open: number
  close: number
  /** [시각, 가격] 1분 간격 */
  points: [number, number][]
  /** 개발 서버에서 Yahoo 에 닿지 못해 만든 예시 데이터 (실제 시세 아님) */
  demo?: boolean
}

/** 시세는 약 15~20분 늦게 들어온다 (Yahoo, 한국 거래소) */
export const QUOTE_DELAY_NOTE = '약 20분 지연 시세'

export async function fetchQuote(ticker: string): Promise<Quote> {
  try {
    const r = await fetch(`/api/quote?symbol=${encodeURIComponent(ticker)}`)
    if (!r.ok) throw new Error(`quote_${r.status}`)
    return (await r.json()) as Quote
  } catch (e) {
    if (import.meta.env.DEV) return demoQuote(ticker)
    throw e
  }
}

/** 개발용 예시 데이터: 시세 서버에 닿지 않을 때만. 화면에 '예시 데이터'로 표시된다 */
function demoQuote(ticker: string): Quote {
  const base = ticker.startsWith('000660') ? 180_000 : 60_000
  const now = Math.floor(Date.now() / 1000)
  const open = now - 4 * 3600
  const points: [number, number][] = []
  let p = base
  let seed = 7
  for (let t = open; t <= now; t += 60) {
    seed = (seed * 16807) % 2147483647
    p = Math.round(p * (1 + ((seed / 2147483647) - 0.49) * 0.002) / 100) * 100
    points.push([t, p])
  }
  return { symbol: ticker, currency: 'KRW', price: p, prevClose: base, time: now, open, close: open + 6.5 * 3600, points, demo: true }
}

export type QuoteState = { quote: Quote | null; error: string | null; loading: boolean }

/** 시세를 받아 오고 everyMs 마다 다시 받는다 (탭이 안 보이면 쉰다) */
export function useQuote(ticker: string, everyMs: number): QuoteState {
  const [s, setS] = useState<QuoteState>({ quote: null, error: null, loading: true })
  useEffect(() => {
    let alive = true
    const load = () => {
      if (document.hidden) return
      fetchQuote(ticker)
        .then((quote) => alive && setS({ quote, error: null, loading: false }))
        .catch((e) => alive && setS((o) => ({ quote: o.quote, error: (e as Error).message, loading: false })))
    }
    load()
    const id = window.setInterval(load, everyMs)
    document.addEventListener('visibilitychange', load)
    return () => {
      alive = false
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', load)
    }
  }, [ticker, everyMs])
  return s
}

export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`
export function changeOf(q: Quote) {
  const diff = q.price - q.prevClose
  const pct = q.prevClose ? (diff / q.prevClose) * 100 : 0
  const sign = diff > 0 ? '▲' : diff < 0 ? '▼' : ''
  return { diff, pct, dir: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat', text: `${sign}${Math.abs(Math.round(diff)).toLocaleString('ko-KR')} (${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(pct).toFixed(2)}%)` } as const
}
/** 한국 시간 HH:MM */
export const kstTime = (sec: number) =>
  new Date(sec * 1000).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false })
/** 지금 정규장이 열려 있나 */
export const marketOpen = (q: Quote) => {
  const now = Date.now() / 1000
  return now >= q.open && now <= q.close
}
