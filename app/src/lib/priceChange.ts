/**
 * 마을 빌딩 이름표의 등락 표시 (전일 종가 대비).
 *  - 상승 ▲ +2.35% 빨강, 하락 ▼ -1.82% 파랑, 보합 − 0.00% 회색
 *  - ±5% 이상이면 급등·급락 (같은 색 + 은은한 발광)
 */
export type ChangeLevel = 'surge' | 'up' | 'flat' | 'down' | 'plunge'

/** 급등·급락 기준 (%) */
export const SURGE_PCT = 5

export type PriceChange = { level: ChangeLevel; mark: string; text: string; pct: number }

export function priceChange(price: number, prevClose: number): PriceChange | null {
  if (!(prevClose > 0) || !Number.isFinite(price)) return null
  const pct = ((price - prevClose) / prevClose) * 100
  const shown = Math.round(pct * 100) / 100 // 화면에 보이는 값 (소수 둘째 자리)
  if (shown === 0) return { level: 'flat', mark: '−', text: '0.00%', pct: 0 }
  const up = shown > 0
  const level: ChangeLevel = Math.abs(shown) >= SURGE_PCT ? (up ? 'surge' : 'plunge') : up ? 'up' : 'down'
  return { level, mark: up ? '▲' : '▼', text: `${up ? '+' : '-'}${Math.abs(shown).toFixed(2)}%`, pct: shown }
}

/** 화면 낭독용: "2.35% 상승" */
export function changeLabel(c: PriceChange) {
  const word = { surge: '급등', up: '상승', flat: '보합', down: '하락', plunge: '급락' }[c.level]
  return c.level === 'flat' ? '보합' : `${c.text.replace(/^[+-]/, '')} ${word}`
}
