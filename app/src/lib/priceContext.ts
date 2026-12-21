/**
 * 평단가 입력 화면의 도움말: 평단가가 현재가보다 얼마나 높고 낮은지.
 * 수익률 표현(+12% 수익)은 투자 조언처럼 읽힐 수 있어 "현재가보다 높아요/낮아요"로만 말한다.
 */
export type PriceVsQuote = { pct: number; text: string; level: 'above' | 'below' | 'same' }

export function priceVsQuote(avg: number, current: number): PriceVsQuote | null {
  if (!(avg > 0) || !(current > 0)) return null
  const pct = ((avg - current) / current) * 100
  const r = Math.round(Math.abs(pct) * 10) / 10
  if (r === 0) return { pct, level: 'same', text: '현재가와 거의 같아요' }
  const n = r >= 10 ? Math.round(r).toString() : r.toFixed(1)
  return pct > 0 ? { pct, level: 'above', text: `현재가보다 ${n}% 높아요` } : { pct, level: 'below', text: `현재가보다 ${n}% 낮아요` }
}

/** 통합 저층 설명 (예: 1~30층) */
export const mergedNote = (mergedFloorMax: number) =>
  `${mergedFloorMax}층 이하는 입주민이 너무 흩어지지 않도록 1층 라운지 하나로 합쳤어요.`
