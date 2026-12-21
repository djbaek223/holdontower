import { REALTIME_URL } from './lounge'
import type { LiveStats } from './townHighlights'

/**
 * 실시간 서버의 지금 접속 현황 (GET /stats, 방별 인원수만).
 * 무료 서버가 잠들어 있으면 깨어나는 데 수십 초 걸릴 수 있어 넉넉히 기다리고, 실패하면 null.
 */
export async function fetchLiveStats(timeoutMs = 60_000): Promise<LiveStats | null> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const res = await fetch(`${REALTIME_URL.replace(/\/$/, '')}/stats`, { signal: ctl.signal, cache: 'no-store' })
    if (!res.ok) return null
    const s = (await res.json()) as LiveStats
    return typeof s?.online === 'number' ? s : null
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}
