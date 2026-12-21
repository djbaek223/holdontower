import { describe, expect, it } from 'vitest'
import { formatRoute, parseRoute, routeOf, type Route } from './route'

const known = (id: string) => ['samsung', 'sksquare'].includes(id)

describe('주소 ↔ 위치', () => {
  it('로비·층·마을 앞을 읽는다', () => {
    expect(parseRoute('#/b/sksquare', known)).toEqual({ kind: 'lobby', building: 'sksquare' })
    expect(parseRoute('#/b/sksquare/45', known)).toEqual({ kind: 'floor', building: 'sksquare', floor: 45 })
    expect(parseRoute('#/near/samsung', known)).toEqual({ kind: 'near', building: 'samsung' })
    expect(parseRoute('', known)).toEqual({ kind: 'town' })
  })
  it('없는 빌딩·이상한 층은 안전하게 처리한다', () => {
    expect(parseRoute('#/b/apple', known)).toEqual({ kind: 'town' })
    expect(parseRoute('#/b/samsung/abc', known)).toEqual({ kind: 'lobby', building: 'samsung' })
    expect(parseRoute('#/b/samsung/0', known)).toEqual({ kind: 'lobby', building: 'samsung' })
    expect(parseRoute('#/b/samsung/1.5', known)).toEqual({ kind: 'lobby', building: 'samsung' })
    expect(parseRoute('#/x/samsung', known)).toEqual({ kind: 'town' })
  })
  it('쓰고 다시 읽으면 같다', () => {
    const all: Route[] = [{ kind: 'town' }, { kind: 'near', building: 'samsung' }, { kind: 'lobby', building: 'sksquare' }, { kind: 'floor', building: 'sksquare', floor: 61 }]
    for (const r of all) expect(parseRoute(formatRoute(r), known)).toEqual(r)
  })
  it('앱 상태에서 주소를 만든다', () => {
    expect(routeOf({ insideBuilding: 'samsung', atFloor: 17, townBuilding: null })).toEqual({ kind: 'floor', building: 'samsung', floor: 17 })
    expect(routeOf({ insideBuilding: 'samsung', atFloor: null, townBuilding: 'x' })).toEqual({ kind: 'lobby', building: 'samsung' })
    expect(routeOf({ insideBuilding: null, atFloor: null, townBuilding: 'samsung' })).toEqual({ kind: 'near', building: 'samsung' })
    expect(routeOf({ insideBuilding: null, atFloor: null, townBuilding: null })).toEqual({ kind: 'town' })
  })
})
