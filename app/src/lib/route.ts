/**
 * 주소(#해시)로 지금 있는 곳을 나타낸다. 새로고침해도 그 자리로 돌아오고, 링크로 빌딩을 공유할 수 있다.
 *   #/b/<빌딩>          1층 로비
 *   #/b/<빌딩>/<층>     층 라운지 (층은 본인 층일 때만 들어간다. 아니면 로비)
 *   #/near/<빌딩>       마을에서 그 빌딩 앞
 *   (없음)              마을
 * 평단가는 주소에 넣지 않는다. 층 번호는 본인 화면에만 있는 정보라, 공유한 링크로 다른 사람이 그 층에 들어갈 수는 없다.
 */
export type Route =
  | { kind: 'town' }
  | { kind: 'near'; building: string }
  | { kind: 'lobby'; building: string }
  | { kind: 'floor'; building: string; floor: number }

export function parseRoute(hash: string, known: (id: string) => boolean): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [kind, id, floor] = parts
  if (!id || !known(id)) return { kind: 'town' }
  if (kind === 'near' && parts.length === 2) return { kind: 'near', building: id }
  if (kind !== 'b') return { kind: 'town' }
  if (parts.length === 2) return { kind: 'lobby', building: id }
  const n = Number(floor)
  if (parts.length === 3 && Number.isInteger(n) && n >= 1 && n <= 999) return { kind: 'floor', building: id, floor: n }
  return { kind: 'lobby', building: id }
}

export function formatRoute(r: Route): string {
  switch (r.kind) {
    case 'town':
      return ''
    case 'near':
      return `#/near/${encodeURIComponent(r.building)}`
    case 'lobby':
      return `#/b/${encodeURIComponent(r.building)}`
    case 'floor':
      return `#/b/${encodeURIComponent(r.building)}/${r.floor}`
  }
}

/** 앱 상태 → 주소 */
export function routeOf(s: { insideBuilding: string | null; atFloor: number | null; townBuilding: string | null }): Route {
  if (s.insideBuilding) return s.atFloor != null ? { kind: 'floor', building: s.insideBuilding, floor: s.atFloor } : { kind: 'lobby', building: s.insideBuilding }
  return s.townBuilding ? { kind: 'near', building: s.townBuilding } : { kind: 'town' }
}
