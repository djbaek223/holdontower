import { useRef, useState } from 'react'
import type { BuildingConfig } from '../config/buildings'
import { changeOf, kstTime, marketOpen, QUOTE_DELAY_NOTE, won, type Quote, type QuoteState } from '../lib/quote'

const W = 320
const H = 150
const PAD = { l: 4, r: 4, t: 10, b: 18 }

/** 오늘 분봉 선 그래프 + 전일 종가 점선. 마우스·손가락을 대면 그 시각 가격을 보여 준다 */
function Chart({ q }: { q: Quote }) {
  const [hover, setHover] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const pts = q.points
  const t0 = Math.min(q.open, pts[0]?.[0] ?? q.open)
  const t1 = Math.max(q.close, pts.at(-1)?.[0] ?? q.close)
  const prices = pts.map((p) => p[1]).concat(q.prevClose)
  let lo = Math.min(...prices)
  let hi = Math.max(...prices)
  const padY = Math.max((hi - lo) * 0.08, q.prevClose * 0.002)
  lo -= padY
  hi += padY
  const x = (t: number) => PAD.l + ((t - t0) / Math.max(1, t1 - t0)) * (W - PAD.l - PAD.r)
  const y = (p: number) => PAD.t + (1 - (p - lo) / (hi - lo)) * (H - PAD.t - PAD.b)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('')
  const dir = changeOf(q).dir
  const move = (clientX: number) => {
    const r = svg.current?.getBoundingClientRect()
    if (!r || !pts.length) return
    const t = t0 + ((((clientX - r.left) / r.width) * W - PAD.l) / (W - PAD.l - PAD.r)) * (t1 - t0)
    let best = 0
    for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[best][0] - t)) best = i
    setHover(best)
  }
  const h = hover !== null ? pts[hover] : null
  const mid = t0 + (t1 - t0) / 2
  return (
    <div className="stock-chart">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`오늘 주가 그래프, 전일 종가 ${won(q.prevClose)}, 현재 ${won(q.price)}`}
        onPointerMove={(e) => move(e.clientX)}
        onPointerDown={(e) => move(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        <line className="stock-base" x1={PAD.l} x2={W - PAD.r} y1={y(q.prevClose)} y2={y(q.prevClose)} />
        <path className={`stock-line ${dir}`} d={d} />
        {pts.length > 0 && <circle className={`stock-dot ${dir}`} cx={x(pts.at(-1)![0])} cy={y(pts.at(-1)![1])} r={4} />}
        {h && (
          <>
            <line className="stock-cross" x1={x(h[0])} x2={x(h[0])} y1={PAD.t} y2={H - PAD.b} />
            <circle className={`stock-dot ${dir}`} cx={x(h[0])} cy={y(h[1])} r={4} />
          </>
        )}
        <text className="stock-axis" x={PAD.l} y={H - 4}>
          {kstTime(t0)}
        </text>
        <text className="stock-axis" x={x(mid)} y={H - 4} textAnchor="middle">
          {kstTime(mid)}
        </text>
        <text className="stock-axis" x={W - PAD.r} y={H - 4} textAnchor="end">
          {kstTime(t1)}
        </text>
      </svg>
      {h && (
        <span className="stock-tip" style={{ left: `${(x(h[0]) / W) * 100}%` }}>
          {kstTime(h[0])} · <strong>{won(h[1])}</strong>
        </span>
      )}
    </div>
  )
}

/** 라운지 TV 앞: 이 건물 종목의 오늘 주가 */
export function StockPanel({ b, state, onClose }: { b: BuildingConfig; state: QuoteState; onClose: () => void }) {
  const q = state.quote
  const c = q ? changeOf(q) : null
  const highLow = q?.points.length ? [Math.max(...q.points.map((p) => p[1])), Math.min(...q.points.map((p) => p[1]))] : null
  return (
    <div className="elevator-sheet stock-sheet" role="dialog" aria-label={`${b.name} 주가`}>
      <div className="desk-head">
        <p className="desk-speech">
          <strong>
            {b.name} <span className="stock-code">{b.code}</span>
          </strong>
          {q ? (marketOpen(q) ? '장 중 · 1분마다 새로 받아요' : '장 마감 · 마지막 거래일 기준') : state.error ? '시세를 불러오지 못했어요. 잠시 뒤 다시 받아 올게요.' : '시세를 불러오는 중…'}
        </p>
        <button className="desk-close" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </div>
      {q && c && (
        <>
          <p className="stock-price">
            <strong>{won(q.price)}</strong>
            <span className={`stock-change ${c.dir}`}>{c.text}</span>
          </p>
          <Chart q={q} />
          <dl className="stock-facts">
            <div>
              <dt>전일 종가</dt>
              <dd>{won(q.prevClose)}</dd>
            </div>
            {highLow && (
              <>
                <div>
                  <dt>오늘 고가</dt>
                  <dd>{won(highLow[0])}</dd>
                </div>
                <div>
                  <dt>오늘 저가</dt>
                  <dd>{won(highLow[1])}</dd>
                </div>
              </>
            )}
          </dl>
          <p className="stock-note">
            {q.demo ? '예시 데이터 (개발 서버, 실제 시세 아님)' : `${kstTime(q.time)} 기준 · ${QUOTE_DELAY_NOTE} · Yahoo Finance`}
            <br />
            투자 조언이 아니에요. 매매 판단은 스스로 해 주세요.
          </p>
        </>
      )}
    </div>
  )
}
