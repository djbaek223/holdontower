import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three'
import type { Part } from './lowpoly'

/** 블록으로 쌓은 화분 나무 (원점 = 화분 바닥) */
export function voxelPlant(x: number, z: number, seed: number, scale = 1): Part[] {
  const s = scale
  const parts: Part[] = [
    { p: [x, 0.35 * s, z], s: [0.62 * s, 0.7 * s, 0.62 * s], c: '#fbfaf6', rad: 0.06 },
    { p: [x, 0.95 * s, z], s: [0.09 * s, 0.6 * s, 0.09 * s], c: '#7a5233', rad: 0.02 },
  ]
  const greens = ['#7cc35a', '#8fd06a', '#68b24c', '#a2da7c']
  const cubes: [number, number, number][] = [
    [0, 1.35, 0], [0.22, 1.5, 0.05], [-0.2, 1.45, -0.08], [0.05, 1.7, 0.12], [-0.12, 1.75, 0.1],
    [0.18, 1.85, -0.1], [-0.25, 1.65, 0.18], [0.3, 1.3, -0.15], [-0.3, 1.25, 0.05], [0, 1.95, -0.02],
    [0.12, 1.6, -0.25], [-0.08, 1.55, 0.28],
  ]
  cubes.forEach(([dx, dy, dz], i) => {
    const size = (0.24 + ((i * 7 + seed) % 3) * 0.04) * s
    parts.push({ p: [x + dx * s, dy * s, z + dz * s], s: [size, size, size], c: greens[(i + seed) % greens.length], rad: 0.015 })
  })
  return parts
}

// ---------- 층 표시등: 주황 픽셀 글씨 ----------

export type Arrow = '▲' | '▼' | ''

const pixelCache = new Map<string, CanvasTexture>()
/** 작은 캔버스에 글씨를 그리고 알파를 0/1로 잘라 픽셀 글꼴처럼 만든다 */
export function pixelTexture(arrow: Arrow, label: string) {
  const key = `${arrow}|${label}`
  const hit = pixelCache.get(key)
  if (hit) return hit
  const W = 40
  const H = 36
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ff9d1c'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // 화살표: 픽셀 삼각형
  if (arrow) {
    for (let r = 0; r < 5; r++) {
      const y = arrow === '▲' ? 3 + r : 7 - r
      ctx.fillRect(W / 2 - r - 1, y, (r + 1) * 2, 1)
    }
  }
  ctx.font = `bold ${label.length > 2 ? 15 : 19}px "Courier New", monospace`
  ctx.fillText(label, W / 2, 23)
  // 알파 이진화 → 또렷한 픽셀
  const img = ctx.getImageData(0, 0, W, H)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0
  ctx.putImageData(img, 0, 0)
  const tex = new CanvasTexture(c)
  tex.magFilter = NearestFilter
  tex.minFilter = NearestFilter
  tex.colorSpace = SRGBColorSpace
  pixelCache.set(key, tex)
  return tex
}

/**
 * 방을 올려 둔 나무 받침 (디오라마 받침대). 바닥 아래로 크림색 테두리 → 밝은 나무판(가로 홈) → 짙은 아래 띠.
 * 앞(+z)·오른쪽(+x) 면만 보이므로 홈은 그 두 면에만 둔다.
 */
/** lipZ1: 크림색 테두리가 끝나는 z (앞쪽 계단참처럼 한 단 낮은 자리를 둘 때) */
export function plinth(x0: number, x1: number, z0: number, z1: number, lipZ1 = z1): Part[] {
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const w = x1 - x0
  const d = z1 - z0
  const parts: Part[] = [
    { k: 'box', p: [cx, -0.2, (z0 + lipZ1) / 2], s: [w, 0.4, lipZ1 - z0], c: '#efe4d2' },
    { p: [cx + 0.05, -1.15, cz + 0.05], s: [w + 0.5, 1.5, d + 0.5], c: '#dcaa72', rad: 0.12 },
    { p: [cx, -2.15, cz], s: [w + 0.2, 0.6, d + 0.2], c: '#b98352', rad: 0.08 },
  ]
  for (const y of [-0.8, -1.3]) {
    parts.push({ k: 'box', p: [cx + 0.05, y, z1 + 0.31], s: [w + 0.2, 0.05, 0.02], c: '#c8925c' })
    parts.push({ k: 'box', p: [x1 + 0.31, y, cz + 0.05], s: [0.02, 0.05, d + 0.2], c: '#c08a55' })
  }
  return parts
}
