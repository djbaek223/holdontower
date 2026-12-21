import { createEndpoint, createRouter, matchMaker } from 'colyseus'
import { BUILDING_IDS } from './rules.ts'

/**
 * 지금 접속 현황 (첫 화면 '지금 삼성전자 17층에 3명 상주중' 한 줄용). GET /stats
 *  - 방별 접속자 수만 모은다. 누가 어디 있는지(별명·아이디)는 내보내지 않는다
 *  - 로그인 전 첫 화면이 읽으므로 토큰 없이, 어느 출처에서나(CORS *) 읽을 수 있다
 */
export type LiveStats = {
  /** 지금 접속한 사람 수 (마을 + 로비 + 라운지) */
  online: number
  town: number
  lobbies: { building: string; count: number }[]
  lounges: { building: string; floor: number; count: number }[]
  at: string
}

export async function liveStats(): Promise<LiveStats> {
  const rooms = await matchMaker.query({})
  let town = 0
  const lobbies = new Map<string, number>()
  const lounges = new Map<string, number>()
  for (const r of rooms) {
    const n = r.clients ?? 0
    if (!n) continue
    const meta = (r.metadata ?? {}) as { building?: unknown; floor?: unknown }
    const building = String(meta.building ?? '')
    if (r.name === 'town') town += n
    else if (r.name === 'lobby' && BUILDING_IDS.includes(building)) lobbies.set(building, (lobbies.get(building) ?? 0) + n)
    else if (r.name === 'lounge' && BUILDING_IDS.includes(building) && Number.isInteger(Number(meta.floor))) {
      const key = `${building}:${Number(meta.floor)}`
      lounges.set(key, (lounges.get(key) ?? 0) + n)
    }
  }
  const byCount = <T extends { count: number }>(a: T, b: T) => b.count - a.count
  const lobbyList = [...lobbies].map(([building, count]) => ({ building, count })).sort(byCount)
  const loungeList = [...lounges]
    .map(([k, count]) => ({ building: k.split(':')[0], floor: Number(k.split(':')[1]), count }))
    .sort(byCount)
  const online = town + lobbyList.reduce((s, x) => s + x.count, 0) + loungeList.reduce((s, x) => s + x.count, 0)
  return { online, town, lobbies: lobbyList, lounges: loungeList, at: new Date().toISOString() }
}

export const routes = createRouter({
  stats: createEndpoint('/stats', { method: 'GET' }, async () => {
    return new Response(JSON.stringify(await liveStats()), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': '*',
        // 잠깐은 캐시해도 된다 (첫 화면이 30초마다 다시 읽는다)
        'cache-control': 'public, max-age=10',
      },
    })
  }),
})
