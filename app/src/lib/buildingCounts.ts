import { BUILDINGS, type BuildingId } from '../config/buildings'
import type { BuildingStat } from './api'
import type { LiveStats } from './townHighlights'

/** 빌딩 하나의 지금 현황: 접속(로비 + 층 라운지) 인원, 입주민 수, 가장 붐비는 층 */
export type BuildingCount = { online: number; residents: number | null; topFloor: number | null }

/** 실시간 접속 현황과 입주 기록을 빌딩별로 합친다 */
export function buildingCounts(live: LiveStats | null, stats: BuildingStat[] | null): Record<BuildingId, BuildingCount> {
  const out = {} as Record<BuildingId, BuildingCount>
  for (const b of BUILDINGS) {
    const s = stats?.find((x) => x.buildingId === b.id)
    out[b.id] = { online: 0, residents: stats ? (s?.residents ?? 0) : null, topFloor: s?.topFloor ?? null }
  }
  for (const l of live?.lobbies ?? []) if (l.building in out) out[l.building as BuildingId].online += l.count
  for (const l of live?.lounges ?? []) if (l.building in out) out[l.building as BuildingId].online += l.count
  return out
}

/** 인기 빌딩 순위: 지금 접속 → 입주민 → 설정 순서 */
export function popularBuildings(counts: Record<BuildingId, BuildingCount>): BuildingId[] {
  return BUILDINGS.map((b, i) => ({ id: b.id, i, c: counts[b.id] }))
    .sort((a, b) => b.c.online - a.c.online || (b.c.residents ?? 0) - (a.c.residents ?? 0) || a.i - b.i)
    .map((x) => x.id)
}
