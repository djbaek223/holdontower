import { CanvasTexture, SRGBColorSpace } from 'three'

const cache = new Map<string, CanvasTexture>()

/**
 * 한글 텍스트를 캔버스 텍스처로 만든다. 외부 폰트 로딩 없이 시스템 폰트 사용.
 * 같은 텍스트·스타일은 캐시해서 재사용.
 */
export function textTexture(
  text: string,
  opts: { color?: string; bg?: string; size?: number; width?: number; height?: number; weight?: number } = {},
) {
  const { color = '#fff', bg = 'transparent', size = 64, width = 512, height = 128, weight = 800 } = opts
  const key = [text, color, bg, size, width, height, weight].join('|')
  const hit = cache.get(key)
  if (hit) return hit

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (bg !== 'transparent') {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }
  ctx.fillStyle = color
  ctx.font = `${weight} ${size}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, width / 2, height / 2 + size * 0.04)

  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}

/**
 * 여러 색 글씨를 한 줄로 (예: "SK" 빨강 + "hynix" 주황). 가운데 정렬, 캐시.
 * 로고 도형은 그리지 않고 글씨만 쓴다.
 */
export function multiColorTextTexture(
  segments: { text: string; color: string }[],
  opts: { bg?: string; size?: number; width?: number; height?: number; weight?: number; gap?: number } = {},
) {
  const { bg = 'transparent', size = 64, width = 512, height = 128, weight = 800, gap = 0.25 } = opts
  const key = ['multi', ...segments.map((s) => `${s.text}:${s.color}`), bg, size, width, height, weight, gap].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (bg !== 'transparent') {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }
  ctx.font = `${weight} ${size}px "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  const space = size * gap
  const widths = segments.map((s) => ctx.measureText(s.text).width)
  let x = (width - (widths.reduce((a, b) => a + b, 0) + space * (segments.length - 1))) / 2
  segments.forEach((s, i) => {
    ctx.fillStyle = s.color
    ctx.fillText(s.text, x, height / 2 + size * 0.04)
    x += widths[i] + space
  })
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}
