import type { MyPrice } from './api'

/**
 * 프로필의 내 평단가 대비 수익률 (현재가 − 평단가) ÷ 평단가.
 * 마을 이름표의 "등락률"(전일 종가 대비)과 다른 숫자라 이름을 "수익률"로 구분한다.
 * 색은 한국 증시 관례: 오르면 빨강, 내리면 파랑, 0.0% 는 회색.
 */
export type ReturnRate = { pct: number; level: 'up' | 'down' | 'flat'; text: string; mark: string }

export function returnRate(avg: number, current: number): ReturnRate | null {
  if (!(avg > 0) || !(current > 0)) return null
  const pct = ((current - avg) / avg) * 100
  const r = Math.round(pct * 10) / 10
  if (r === 0) return { pct, level: 'flat', text: '0.0%', mark: '−' }
  return r > 0 ? { pct, level: 'up', text: `+${r.toFixed(1)}%`, mark: '▲' } : { pct, level: 'down', text: `${r.toFixed(1)}%`, mark: '▼' }
}

/**
 * 오늘 평단가 변경 배너 문구. 층이 바뀌는 변경(과 층 이동)은 빌딩마다 하루 1번이라
 * "오늘 N곳에서 바꿀 수 있어요"처럼 빌딩 수로 말한다. 0015 이전 서버(횟수 없음)면 null.
 */
export function movesBanner(prices: MyPrice[]): { left: number; total: number; text: string } | null {
  if (!prices.length || prices.some((p) => p.movesLeft == null)) return null
  const left = prices.filter((p) => (p.movesLeft ?? 0) > 0).length
  const total = prices.length
  const text = left === 0 ? '오늘은 층이 바뀌는 평단가 변경을 모두 했어요' : total === 1 ? '평단가 변경 오늘 1회 남음' : `평단가 변경 오늘 ${left}곳 가능 (빌딩마다 1회)`
  return { left, total, text }
}

const EMAIL_RE = /^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/

/**
 * 문의하기 주소. VITE_CONTACT_URL 이 메일 주소(또는 mailto:)면 제목·본문 틀을 채운 mailto 링크를,
 * 웹 주소면 그대로 돌려준다. 비었거나 알 수 없는 형식이면 null.
 */
export function contactLink(raw: string, ctx: { nickname?: string; when?: Date; agent?: string } = {}) {
  const v = raw.trim()
  if (!v) return null
  const addr = v.replace(/^mailto:/i, '').split('?')[0]
  if (EMAIL_RE.test(addr)) {
    const when = (ctx.when ?? new Date()).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
    const body = [
      '문의 내용을 적어 주세요.',
      '',
      '',
      '',
      '----- 아래 정보는 답변에 도움이 돼요 (지워도 괜찮아요) -----',
      `별명: ${ctx.nickname || '-'}`,
      `보낸 때: ${when}`,
      ...(ctx.agent ? [`사용 환경: ${ctx.agent}`] : []),
    ].join('\n')
    const q = `subject=${encodeURIComponent('[존버시티] 문의')}&body=${encodeURIComponent(body)}`
    return { kind: 'mail' as const, address: addr, href: `mailto:${addr}?${q}` }
  }
  if (/^https?:\/\//i.test(v)) return { kind: 'web' as const, address: v, href: v }
  return null
}
