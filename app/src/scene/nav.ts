import { Vector3 } from 'three'

/** 바닥 위 막힌 사각형 (x0, x1, z0, z1) */
export type Rect = [number, number, number, number]
export type Bounds = { x0: number; x1: number; z0: number; z1: number }

export type NavOptions = {
  /** 사각형 말고도 못 가는 곳 (예: 섬 밖) */
  outside?: (x: number, z: number) => boolean
}

/**
 * 바닥 걷기: 장애물(사각형)을 피해 밀어내기와 격자 A* 길찾기.
 * 로비·라운지(작은 방)와 마을(넓은 섬)이 같이 쓴다.
 *  - 격자는 처음 길을 찾을 때 한 번만 만든다.
 *  - 열린 목록은 이진 힙이라 마을처럼 칸이 수만 개여도 빠르다.
 *  - 찾은 칸 경로는 '줄 당기기'로 직선이 통하는 지점만 남겨 지그재그 없이 걷는다.
 */
export function makeNav(blocks: Rect[], bounds: Bounds, radius = 0.42, cell = 0.5, opts: NavOptions = {}) {
  const blocked = (x: number, z: number) =>
    (opts.outside?.(x, z) ?? false) ||
    blocks.some(([x0, x1, z0, z1]) => x > x0 - radius && x < x1 + radius && z > z0 - radius && z < z1 + radius)

  /** 가구 안이나 방 밖으로 나가지 않게 밀어낸다 */
  function resolve(p: Vector3) {
    for (const [x0, x1, z0, z1] of blocks) {
      const ax0 = x0 - radius
      const ax1 = x1 + radius
      const az0 = z0 - radius
      const az1 = z1 + radius
      if (p.x <= ax0 || p.x >= ax1 || p.z <= az0 || p.z >= az1) continue
      const dx = Math.min(p.x - ax0, ax1 - p.x)
      const dz = Math.min(p.z - az0, az1 - p.z)
      if (dx < dz) p.x = p.x - ax0 < ax1 - p.x ? ax0 : ax1
      else p.z = p.z - az0 < az1 - p.z ? az0 : az1
    }
    p.x = Math.min(bounds.x1, Math.max(bounds.x0, p.x))
    p.z = Math.min(bounds.z1, Math.max(bounds.z0, p.z))
  }

  const GX = Math.ceil((bounds.x1 - bounds.x0) / cell) + 1
  const GZ = Math.ceil((bounds.z1 - bounds.z0) / cell) + 1
  const cellX = (i: number) => bounds.x0 + i * cell
  const cellZ = (j: number) => bounds.z0 + j * cell
  let free: Uint8Array | null = null
  const grid = () => {
    if (free) return free
    free = new Uint8Array(GX * GZ)
    for (let i = 0; i < GX; i++) for (let j = 0; j < GZ; j++) free[i + j * GX] = blocked(cellX(i), cellZ(j)) ? 0 : 1
    return free
  }
  const clearLine = (a: Vector3, b: Vector3) => {
    const n = Math.ceil(a.distanceTo(b) / 0.2)
    for (let k = 1; k < n; k++) {
      const t = k / n
      if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false
    }
    return true
  }
  /** 가장 가까운 빈 칸: 둘레를 한 겹씩 넓혀 가며 찾는다 */
  const nearestFree = (x: number, z: number): [number, number] => {
    const g = grid()
    const ci = Math.min(GX - 1, Math.max(0, Math.round((x - bounds.x0) / cell)))
    const cj = Math.min(GZ - 1, Math.max(0, Math.round((z - bounds.z0) / cell)))
    const maxR = Math.max(GX, GZ)
    for (let r = 0; r <= maxR; r++) {
      let best: [number, number] | null = null
      let bd = Infinity
      for (let i = ci - r; i <= ci + r; i++)
        for (let j = cj - r; j <= cj + r; j++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue // 이번 둘레만
          if (i < 0 || j < 0 || i >= GX || j >= GZ || !g[i + j * GX]) continue
          const d = (cellX(i) - x) ** 2 + (cellZ(j) - z) ** 2
          if (d < bd) {
            bd = d
            best = [i, j]
          }
        }
      if (best) return best
    }
    return [ci, cj]
  }

  /** 시작점에서 목표까지 장애물을 피해 가는 지점 목록 (직선으로 갈 수 있는 곳은 건너뛴다) */
  function findPath(from: Vector3, to: Vector3): Vector3[] {
    if (clearLine(from, to)) return [to]
    const g = grid()
    const [si, sj] = nearestFree(from.x, from.z)
    const [ti, tj] = nearestFree(to.x, to.z)
    const start = si + sj * GX
    const goal = ti + tj * GX
    const cost = new Float32Array(GX * GZ).fill(Infinity)
    const prev = new Int32Array(GX * GZ).fill(-1)
    const closed = new Uint8Array(GX * GZ)
    // 대각선 이동을 허용하는 격자의 거리 (옥틸): 과대평가하지 않아 최단 경로를 보장한다
    const h = (c: number) => {
      const dx = Math.abs((c % GX) - ti)
      const dz = Math.abs(Math.floor(c / GX) - tj)
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)
    }
    const heap = new MinHeap()
    cost[start] = 0
    heap.push(start, h(start))
    while (heap.size) {
      const c = heap.pop()
      if (closed[c]) continue
      closed[c] = 1
      if (c === goal) break
      const ci = c % GX
      const cj = Math.floor(c / GX)
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++) {
          if (!di && !dj) continue
          const ni = ci + di
          const nj = cj + dj
          if (ni < 0 || nj < 0 || ni >= GX || nj >= GZ) continue
          const nIdx = ni + nj * GX
          if (!g[nIdx] || closed[nIdx]) continue
          // 모서리를 비스듬히 가로지르지 않는다
          if (di && dj && (!g[ci + nj * GX] || !g[ni + cj * GX])) continue
          const nc = cost[c] + (di && dj ? Math.SQRT2 : 1)
          if (nc < cost[nIdx]) {
            cost[nIdx] = nc
            prev[nIdx] = c
            heap.push(nIdx, nc + h(nIdx))
          }
        }
    }
    if (prev[goal] < 0 && goal !== start) return [to]
    const cells: Vector3[] = []
    for (let c = goal; c >= 0; c = prev[c]) cells.unshift(new Vector3(cellX(c % GX), 0, cellZ(Math.floor(c / GX))))
    cells.push(to)
    // 줄 당기기: 지금 위치에서 직선으로 보이는 가장 먼 칸까지 바로 간다.
    // 앞쪽부터 보이는 데까지 늘려 가므로 칸이 수백 개여도 직선 검사 횟수가 경로 길이에 비례한다.
    const out: Vector3[] = []
    let cur = from
    let k = 0
    while (k < cells.length) {
      let far = k
      while (far + 1 < cells.length && clearLine(cur, cells[far + 1])) far++
      out.push(cells[far])
      cur = cells[far]
      k = far + 1
    }
    return out
  }

  return { blocked, resolve, findPath }
}

/** 우선순위(작을수록 먼저) 이진 힙. 같은 칸이 여러 번 들어갈 수 있고 꺼낼 때 닫힌 칸은 건너뛴다 */
class MinHeap {
  private ids: number[] = []
  private keys: number[] = []
  get size() {
    return this.ids.length
  }
  push(id: number, key: number) {
    const { ids, keys } = this
    let i = ids.length
    ids.push(id)
    keys.push(key)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (keys[p] <= key) break
      ids[i] = ids[p]
      keys[i] = keys[p]
      i = p
    }
    ids[i] = id
    keys[i] = key
  }
  pop(): number {
    const { ids, keys } = this
    const top = ids[0]
    const lastId = ids.pop()!
    const lastKey = keys.pop()!
    const n = ids.length
    if (n) {
      let i = 0
      for (;;) {
        const l = 2 * i + 1
        if (l >= n) break
        const r = l + 1
        const m = r < n && keys[r] < keys[l] ? r : l
        if (keys[m] >= lastKey) break
        ids[i] = ids[m]
        keys[i] = keys[m]
        i = m
      }
      ids[i] = lastId
      keys[i] = lastKey
    }
    return top
  }
}
