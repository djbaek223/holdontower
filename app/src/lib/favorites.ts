import { BUILDINGS, type BuildingId } from '../config/buildings'

/** 내 빌딩 바로가기: 처음 화면에 먼저 보여 주는 개수 (나머지는 목록에서) */
export const FAVORITES_SHOWN = 4
export const FAVORITES_KEY = 'sbc.favorites'

const known = new Set<string>(BUILDINGS.map((b) => b.id))

/** 저장된 값을 읽는다. 저장한 적이 없으면 null (보유 종목으로 처음 채운다) */
export function parseFavorites(raw: string | null): BuildingId[] | null {
  if (raw == null) return null
  try {
    const v = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return [...new Set(v.filter((x): x is BuildingId => typeof x === 'string' && known.has(x)))]
  } catch {
    return []
  }
}

export const toggleFavorite = (list: BuildingId[], id: BuildingId) =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

/** id 를 delta 칸 옮긴다 (-1 앞으로, +1 뒤로). 끝에서는 그대로 */
export function moveFavorite(list: BuildingId[], id: BuildingId, delta: number): BuildingId[] {
  const i = list.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= list.length) return list
  const next = [...list]
  next.splice(i, 1)
  next.splice(j, 0, id)
  return next
}

export function loadFavorites(): BuildingId[] | null {
  try {
    return parseFavorites(localStorage.getItem(FAVORITES_KEY))
  } catch {
    return null
  }
}

export function saveFavorites(list: BuildingId[]) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(list))
  } catch {
    // 저장이 막힌 브라우저에서는 이번 접속에서만
  }
}
