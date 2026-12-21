import { useEffect } from 'react'
import { create } from 'zustand'
import type { BuildingId } from '../config/buildings'
import { api, type BuildingStat } from './api'
import { buildingCounts, type BuildingCount } from './buildingCounts'
import { fetchLiveStats } from './liveStats'

export { popularBuildings, type BuildingCount } from './buildingCounts'

type TownStats = { counts: Record<BuildingId, BuildingCount>; live: boolean; loaded: boolean }
export const useTownStats = create<TownStats>(() => ({ counts: buildingCounts(null, null), live: false, loaded: false }))

let users = 0
let timer = 0
let stats: BuildingStat[] | null = null
let statsAt = 0

async function refresh() {
  const now = Date.now()
  const [live, s] = await Promise.all([
    fetchLiveStats(20_000),
    now - statsAt > 60_000
      ? api.buildingStats().catch(() => stats) // 13단계 SQL 을 아직 안 돌렸으면 접속 인원만
      : Promise.resolve(stats),
  ])
  if (s !== stats) statsAt = now
  stats = s
  useTownStats.setState({ counts: buildingCounts(live, stats), live: !!live, loaded: true })
}

/** 마을 화면에 있는 동안 30초마다 현황을 새로 읽는다 (여러 곳에서 써도 한 번만) */
export function useTownStatsPolling() {
  useEffect(() => {
    if (users++ === 0) {
      refresh()
      timer = window.setInterval(refresh, 30_000)
    }
    return () => {
      if (--users === 0) window.clearInterval(timer)
    }
  }, [])
}
