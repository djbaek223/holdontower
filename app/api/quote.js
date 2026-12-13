/**
 * 라운지 TV 주가 그래프용 시세 프록시 (Vercel 서버리스 함수: GET /api/quote?symbol=005930.KS).
 *
 * 브라우저는 CORS 때문에 Yahoo 를 직접 부를 수 없어서 여기서 대신 받아 필요한 것만 추려 준다.
 * - 정해 둔 종목만 받는다 (아무 주소나 대신 불러 주는 열린 프록시가 되지 않게).
 * - CDN 에 30초 캐시해서 이용자가 많아도 Yahoo 호출은 종목당 30초에 한 번 정도다.
 * - Yahoo 의 한국 종목 시세는 약 15~20분 늦다. 화면에도 그렇게 적는다.
 *
 * 다른 파일을 import 하지 않는다 (Vercel 에서 그대로 실행되도록). vite 개발 서버도 이 파일을 쓴다.
 */

// app/src/config/buildings.ts 의 ticker 와 같다
export const SYMBOLS = [
  '005930.KS', // 삼성전자
  '000660.KS', // SK하이닉스
  '402340.KS', // SK스퀘어
  '373220.KS', // LG에너지솔루션
  '009150.KS', // 삼성전기
  '207940.KS', // 삼성바이오로직스
  '005380.KS', // 현대자동차
  '028260.KS', // 삼성물산
  '105560.KS', // KB금융
  '068270.KS', // 셀트리온
]

/**
 * Yahoo chart API 응답 → 앱이 쓰는 모양.
 * @param {any} json
 * @returns {{ symbol: string, currency: string, price: number, prevClose: number, time: number,
 *   open: number, close: number, points: [number, number][] }}
 */
export function parseChart(json) {
  const r = json?.chart?.result?.[0]
  if (!r || !r.meta) throw new Error(json?.chart?.error?.description || 'no_data')
  const m = r.meta
  const ts = r.timestamp ?? []
  const closes = r.indicators?.quote?.[0]?.close ?? []
  /** @type {[number, number][]} [초, 가격] */
  const points = []
  for (let i = 0; i < ts.length; i++) {
    const p = closes[i]
    if (typeof p === 'number' && Number.isFinite(p)) points.push([ts[i], p])
  }
  const price = typeof m.regularMarketPrice === 'number' ? m.regularMarketPrice : points.at(-1)?.[1]
  const prevClose = m.chartPreviousClose ?? m.previousClose
  if (typeof price !== 'number' || typeof prevClose !== 'number') throw new Error('no_price')
  const reg = m.currentTradingPeriod?.regular ?? {}
  return {
    symbol: m.symbol,
    currency: m.currency ?? 'KRW',
    price,
    prevClose,
    time: m.regularMarketTime ?? points.at(-1)?.[0] ?? 0,
    open: reg.start ?? points[0]?.[0] ?? 0,
    close: reg.end ?? points.at(-1)?.[0] ?? 0,
    points,
  }
}

/** @param {any} res @param {number} status @param {unknown} body @param {string} cache */
function send(res, status, body, cache) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', cache)
  res.end(JSON.stringify(body))
}

/** @param {any} req @param {any} res */
export default async function handler(req, res) {
  const symbol = new URL(req.url ?? '/', 'http://x').searchParams.get('symbol') ?? ''
  if (!SYMBOLS.includes(symbol)) return send(res, 400, { error: 'unknown_symbol' }, 'no-store')
  try {
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=1d`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; stock-building-city/1.0)', Accept: 'application/json' },
    })
    if (!r.ok) return send(res, 502, { error: `upstream_${r.status}` }, 'no-store')
    send(res, 200, parseChart(await r.json()), 'public, s-maxage=30, stale-while-revalidate=60')
  } catch (e) {
    send(res, 502, { error: e instanceof Error ? e.message : 'upstream_error' }, 'no-store')
  }
}
