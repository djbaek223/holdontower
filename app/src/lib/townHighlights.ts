import { getBuilding } from '../config/buildings'
import type { TownHighlights } from './api'
import { floorText } from './floor'

/** 마을 현황 → 첫 화면 한 줄 */
export function highlightText(h: TownHighlights): string | null {
  if (h.total <= 0) return '아직 입주민이 없어요 · 첫 입주민이 되어 보세요'
  const all = `전체 입주민 ${h.total.toLocaleString('ko-KR')}명`
  // 한 층에 두 명 이상 모였을 때만 층을 짚어 준다 (한 명뿐인 층은 빌딩 단위로)
  if (h.topFloor && h.topFloor.residents >= 2) {
    const b = getBuilding(h.topFloor.buildingId)
    const floor = floorText(h.topFloor.floor, b).replace(/ \(.*\)$/, '')
    return `지금 ${b.name} ${floor}에 ${h.topFloor.residents}명 상주중 · ${all}`
  }
  if (h.topBuilding) return `지금 ${getBuilding(h.topBuilding.buildingId).name}에 ${h.topBuilding.residents}명 입주 · ${all}`
  return `지금 ${all}`
}
