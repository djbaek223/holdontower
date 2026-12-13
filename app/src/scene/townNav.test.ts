import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { BUILDINGS } from '../config/buildings'
import { entrancePoint } from './layout'
import { townNav } from './townNav'
import { OBSTACLES, inRect, onIsland } from './townPlan'

/** 캐릭터 충돌 반지름(0.6) 안으로 시설을 파고들거나 섬 밖으로 나가는가 */
const hits = (x: number, z: number) => !onIsland(x, z) || OBSTACLES.some((o) => inRect(x, z, o, 0.6))
const length = (from: Vector3, path: Vector3[]) => {
  let d = 0
  let cur = from
  for (const p of path) {
    d += cur.distanceTo(p)
    cur = p
  }
  return d
}
/** 경로를 0.2m 간격으로 따라가며 시설에 부딪히는 곳이 없는지 (출발·도착 1m 안은 입구 앞이라 제외) */
const collides = (from: Vector3, path: Vector3[]) => {
  let cur = from
  const end = path[path.length - 1]
  for (const p of path) {
    const n = Math.ceil(cur.distanceTo(p) / 0.2)
    for (let k = 0; k <= n; k++) {
      const x = cur.x + ((p.x - cur.x) * k) / n
      const z = cur.z + ((p.z - cur.z) * k) / n
      if (Math.hypot(x - from.x, z - from.z) < 1 || Math.hypot(x - end.x, z - end.z) < 1) continue
      if (hits(x, z)) return true
    }
    cur = p
  }
  return false
}

describe('마을 길찾기', () => {
  it('어느 빌딩 입구에서 어느 빌딩 입구로든 건물을 피해 갈 수 있다', () => {
    for (const a of BUILDINGS)
      for (const b of BUILDINGS) {
        if (a === b) continue
        const from = entrancePoint(a)
        const to = entrancePoint(b)
        const path = townNav.findPath(from, to)
        expect(path[path.length - 1].distanceTo(to)).toBeLessThan(1e-6)
        expect(collides(from, path), `${a.id} → ${b.id}`).toBe(false)
      }
  })

  it('가로막는 건물이 없으면 곧장 간다', () => {
    const from = new Vector3(-10, 0, 25)
    const to = new Vector3(10, 0, 25)
    expect(townNav.findPath(from, to)).toEqual([to])
  })

  it('건물 뒤쪽에서 정문으로 갈 때 건물을 돌아가되, 크게 돌지 않는다', () => {
    const b = BUILDINGS.find((x) => x.id === 'samsung')!
    const [cx, cz] = b.position
    const o = OBSTACLES.find((r) => inRect(cx, cz, r))!
    const from = new Vector3(cx, 0, o.z0 - 3) // 건물 바로 뒤
    const to = entrancePoint(b)
    const path = townNav.findPath(from, to)
    expect(path.length).toBeGreaterThan(1)
    expect(collides(from, path)).toBe(false)
    // 건물 옆으로 한 번 돌아가는 거리 (뒤→옆→앞, 정문 앞 화단·가로등 우회 포함) 정도.
    // 반대편으로 크게 돌거나 섬을 한 바퀴 돌면 이보다 훨씬 길다
    const around = (o.z1 - o.z0) + (o.x1 - o.x0) + 16
    expect(length(from, path)).toBeLessThan(around)
  })

  it('길이 수십 개여도 빠르게 찾는다', () => {
    const t = performance.now()
    for (const a of BUILDINGS) townNav.findPath(entrancePoint(a), new Vector3(0, 0, 16))
    expect(performance.now() - t).toBeLessThan(1500)
  })
})
