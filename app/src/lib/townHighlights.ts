import { getBuilding, type BuildingId } from '../config/buildings'
import type { TownHighlights } from './api'
import { floorText } from './floor'

/** 실시간 서버 /stats 응답 (server/src/stats.ts 와 같은 모양) */
export type LiveStats = {
  online: number
  town: number
  lobbies: { building: string; count: number }[]
  lounges: { building: string; floor: number; count: number }[]
}

const known = (id: string): id is BuildingId => {
  try {
    getBuilding(id as BuildingId)
    return true
  } catch {
    return false
  }
}
const floorName = (id: BuildingId, floor: number) => floorText(floor, getBuilding(id)).replace(/ \(.*\)$/, '')
const n = (x: number) => x.toLocaleString('ko-KR')

/**
 * 첫 화면 한 줄.
 *  - 실시간 서버에서 지금 접속 현황을 받았으면 그걸로: 가장 붐비는 층 라운지 → 로비 → 마을 순으로 짚는다 ('상주중' = 지금 그 층에 접속해 있음)
 *  - 못 받았으면(서버가 잠들었거나 꺼짐) 입주 기록으로: '상주중' 대신 '입주'라고 쓴다
 *  - 전체 입주민 수(입주 기록)는 있으면 끝에 붙인다
 */
export function highlightText(h: TownHighlights | null, live: LiveStats | null = null): string | null {
  const residents = h && h.total > 0 ? `입주민 ${n(h.total)}명` : null
  if (live) {
    const tail = [`접속 ${n(live.online)}명`, residents].filter(Boolean).join(' · ')
    const lounge = live.lounges.find((l) => known(l.building) && l.count > 0)
    if (lounge) return `지금 ${getBuilding(lounge.building as BuildingId).name} ${floorName(lounge.building as BuildingId, lounge.floor)}에 ${lounge.count}명 상주중 · ${tail}`
    const lobby = live.lobbies.find((l) => known(l.building) && l.count > 0)
    if (lobby) return `지금 ${getBuilding(lobby.building as BuildingId).name} 로비에 ${lobby.count}명 · ${tail}`
    if (live.town > 0) return `지금 마을에 ${live.town}명 산책중${residents ? ` · ${residents}` : ''}`
    if (h) return residents ? `지금은 조용해요 · 전체 ${residents}` : '아직 입주민이 없어요 · 첫 입주민이 되어 보세요'
  }
  if (!h) return null
  if (h.total <= 0) return '아직 입주민이 없어요 · 첫 입주민이 되어 보세요'
  const all = `전체 입주민 ${n(h.total)}명`
  // 한 층에 두 명 이상 모였을 때만 층을 짚어 준다 (한 명뿐인 층은 빌딩 단위로)
  if (h.topFloor && h.topFloor.residents >= 2)
    return `${getBuilding(h.topFloor.buildingId).name} ${floorName(h.topFloor.buildingId, h.topFloor.floor)}에 ${h.topFloor.residents}명 입주 · ${all}`
  if (h.topBuilding) return `${getBuilding(h.topBuilding.buildingId).name}에 ${h.topBuilding.residents}명 입주 · ${all}`
  return all
}
