import { CanvasTexture, SRGBColorSpace } from 'three'
import type { BuildingId } from '../config/buildings'

/**
 * 새로 추가한 8개 기업의 간판 로고를 캔버스에 그린다 (외부 이미지 없음).
 * 각 기업의 대표 색과 로고의 특징(심볼 모양 + 워드마크)을 코드로 단순화해 그린 것이라
 * 공식 로고 파일과 똑같지는 않다. 공식 파일을 쓰려면 각 회사의 사용 허락이 필요하다.
 *
 * 배치: 심볼(왼쪽) + 글씨(오른쪽) 한 줄, 또는 stack 이면 심볼 위·글씨 아래.
 * 전체가 캔버스 안에 들어가도록 크기를 자동으로 줄이고 가운데 맞춘다.
 */

type Seg = { text: string; color: string | ((ctx: CanvasRenderingContext2D, x: number, w: number) => string | CanvasGradient); weight?: number; latin?: boolean; spacing?: number }
/** 심볼: 높이 s 인 정사각형 영역(왼쪽 위 x,y)에 그리고, 쓴 가로 폭을 돌려준다 */
type Mark = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number) => number
type Brand = { mark?: Mark; markW: number; text: Seg[]; textScale?: number; /** 심볼을 글씨 오른쪽에 (SK 행복날개) */ markAfter?: boolean }

const KR = '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif'
const EN = '"Helvetica Neue", "Arial", "Pretendard", sans-serif'

export const BRAND_COLORS = {
  skRed: '#ea002c',
  skOrange: '#f47725',
  lgRed: '#a50034',
  lgGray: '#6b6b6b',
  samsungBlue: '#1428a0',
  hyundaiNavy: '#002c5f',
  kbYellow: '#ffbc00',
  kbGray: '#60584c',
  celltrionBlue: '#0058a8',
  celltrionTeal: '#00a5c8',
} as const
const C = BRAND_COLORS

/** SK 행복날개: 빨강 큰 날개 + 주황 작은 날개 */
const skWings: Mark = (ctx, x, y, s) => {
  const petal = (cx: number, cy: number, rx: number, ry: number, rot: number, color: string) => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot)
    ctx.beginPath()
    ctx.moveTo(-rx, 0)
    ctx.bezierCurveTo(-rx * 0.4, -ry * 1.25, rx * 0.9, -ry * 1.1, rx, -ry * 0.1)
    ctx.bezierCurveTo(rx * 0.7, ry * 0.9, -rx * 0.5, ry * 0.8, -rx, 0)
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
  }
  petal(x + s * 0.5, y + s * 0.4, s * 0.46, s * 0.28, -0.55, C.skRed)
  petal(x + s * 0.42, y + s * 0.7, s * 0.3, s * 0.17, 0.35, C.skOrange)
  return s * 0.95
}

/** LG 얼굴 심볼: 진홍 원 + 흰 L·G·점 */
const lgFace: Mark = (ctx, x, y, s) => {
  const r = s * 0.48
  const cx = x + r
  const cy = y + s / 2
  ctx.fillStyle = C.lgRed
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#fff'
  // 점 (한쪽 눈)
  ctx.beginPath()
  ctx.arc(cx - r * 0.34, cy - r * 0.36, r * 0.11, 0, Math.PI * 2)
  ctx.fill()
  // L (코)
  ctx.fillRect(cx - r * 0.06, cy - r * 0.52, r * 0.12, r * 0.78)
  ctx.fillRect(cx - r * 0.06, cy + r * 0.14, r * 0.32, r * 0.12)
  // G (얼굴 테두리 + 가로획)
  ctx.lineWidth = r * 0.12
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.72, -Math.PI * 0.03, Math.PI * 1.6)
  ctx.stroke()
  ctx.fillRect(cx + r * 0.3, cy - r * 0.06, r * 0.42, r * 0.12)
  return r * 2
}

/** 삼성 파란 타원 + 흰 SAMSUNG */
const samsungOval: Mark = (ctx, x, y, s) => {
  const w = s * 2.6
  const h = s * 0.82
  ctx.save()
  ctx.translate(x + w / 2, y + s / 2)
  ctx.rotate(-0.13)
  ctx.fillStyle = C.samsungBlue
  ctx.beginPath()
  ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.rotate(0.13)
  ctx.fillStyle = '#fff'
  ctx.font = `800 ${s * 0.3}px ${EN}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  spaced(ctx, 'SAMSUNG', 0, s * 0.01, s * 0.035)
  ctx.restore()
  return w
}

/** 현대 타원 테두리 + 기울어진 H */
const hyundaiH: Mark = (ctx, x, y, s) => {
  const w = s * 1.45
  const h = s * 0.9
  const cx = x + w / 2
  const cy = y + s / 2
  ctx.strokeStyle = C.hyundaiNavy
  ctx.lineWidth = s * 0.075
  ctx.beginPath()
  ctx.ellipse(cx, cy, w / 2 - ctx.lineWidth / 2, h / 2 - ctx.lineWidth / 2, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = C.hyundaiNavy
  ctx.save()
  ctx.translate(cx, cy)
  ctx.transform(1, 0, -0.32, 1, 0, 0) // 오른쪽으로 기울임
  const u = s * 0.1
  ctx.beginPath()
  // 왼쪽 기둥
  ctx.moveTo(-u * 3.4, -u * 3.1)
  ctx.lineTo(-u * 1.9, -u * 3.4)
  ctx.lineTo(-u * 1.9, u * 3.1)
  ctx.lineTo(-u * 3.4, u * 3.4)
  ctx.closePath()
  // 오른쪽 기둥
  ctx.moveTo(u * 1.9, -u * 3.1)
  ctx.lineTo(u * 3.4, -u * 3.4)
  ctx.lineTo(u * 3.4, u * 3.1)
  ctx.lineTo(u * 1.9, u * 3.4)
  ctx.closePath()
  // 가로획 (비스듬히)
  ctx.moveTo(-u * 1.9, u * 0.2)
  ctx.lineTo(u * 1.9, -u * 0.9)
  ctx.lineTo(u * 1.9, u * 0.4)
  ctx.lineTo(-u * 1.9, u * 1.5)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  return w
}

/** KB 노란 별 */
const kbStar: Mark = (ctx, x, y, s) => {
  const r = s * 0.48
  const cx = x + r
  const cy = y + s / 2 + r * 0.06
  ctx.fillStyle = C.kbYellow
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rr = i % 2 ? r * 0.45 : r
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
  return r * 2
}

/** 셀트리온: 파랑→청록 원형 심볼 (세포를 닮은 겹친 원) */
const celltrionCell: Mark = (ctx, x, y, s) => {
  const r = s * 0.44
  const cx = x + r
  const cy = y + s / 2
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
  g.addColorStop(0, C.celltrionBlue)
  g.addColorStop(1, C.celltrionTeal)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(cx + r * 0.18, cy - r * 0.12, r * 0.42, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(cx + r * 0.3, cy - r * 0.2, r * 0.18, 0, Math.PI * 2)
  ctx.fill()
  return r * 2
}

const celltrionGrad: Seg['color'] = (ctx, x, w) => {
  const g = ctx.createLinearGradient(x, 0, x + w, 0)
  g.addColorStop(0, C.celltrionBlue)
  g.addColorStop(1, C.celltrionTeal)
  return g
}

const BRANDS: Partial<Record<BuildingId, Brand>> = {
  sksquare: { mark: skWings, markW: 0.95, markAfter: true, text: [{ text: 'SK', color: C.skRed, latin: true }, { text: 'square', color: C.skOrange, weight: 700, latin: true }] },
  lges: { mark: lgFace, markW: 0.96, text: [{ text: 'LG', color: C.lgGray, latin: true }, { text: 'Energy Solution', color: C.lgGray, weight: 600, latin: true }] },
  semco: { mark: samsungOval, markW: 2.6, text: [{ text: '삼성전기', color: C.samsungBlue }] },
  samsungbio: { mark: samsungOval, markW: 2.6, text: [{ text: 'BIOLOGICS', color: C.samsungBlue, latin: true, spacing: 0.06 }] },
  hyundai: { mark: hyundaiH, markW: 1.45, text: [{ text: 'HYUNDAI', color: C.hyundaiNavy, latin: true, spacing: 0.12 }] },
  samsunglife: { mark: samsungOval, markW: 2.6, text: [{ text: '삼성생명', color: C.samsungBlue }] },
  kbfinancial: { mark: kbStar, markW: 0.96, text: [{ text: 'KB', color: C.kbGray, latin: true }, { text: '금융그룹', color: C.kbGray, weight: 700 }] },
  celltrion: { mark: celltrionCell, markW: 0.88, text: [{ text: 'CELLTRION', color: celltrionGrad, latin: true, spacing: 0.04 }] },
}

export const hasBrandLogo = (id: BuildingId) => id in BRANDS

/** 자간을 준 글씨 (textAlign center 기준) */
function spaced(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, gap: number) {
  if (!gap) return ctx.fillText(text, cx, cy)
  const chars = [...text]
  const ws = chars.map((c) => ctx.measureText(c).width)
  const total = ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1)
  const align = ctx.textAlign
  ctx.textAlign = 'left'
  let x = cx - total / 2
  chars.forEach((c, i) => {
    ctx.fillText(c, x, cy)
    x += ws[i] + gap
  })
  ctx.textAlign = align
}

function segWidth(ctx: CanvasRenderingContext2D, s: Seg, size: number) {
  ctx.font = `${s.weight ?? 800} ${size}px ${s.latin ? EN : KR}`
  const gap = (s.spacing ?? 0) * size
  return [...s.text].reduce((a, c) => a + ctx.measureText(c).width, 0) + gap * ([...s.text].length - 1)
}

const cache = new Map<string, CanvasTexture>()

export function brandLogoTexture(id: BuildingId, opts: { width?: number; height?: number; bg?: string; stack?: boolean } = {}) {
  const { width = 1024, height = 200, bg = '#ffffff', stack = false } = opts
  const key = [id, width, height, bg, stack].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  const brand = BRANDS[id]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (bg !== 'transparent') {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)
  }
  if (brand) {
    // 기준 크기 1 로 배치를 재고, 캔버스에 맞게 배율을 정한다
    const S = 100
    const markS = S
    const size = S * (brand.textScale ?? 0.56)
    const segGap = size * 0.28
    const textW = brand.text.reduce((a, s) => a + segWidth(ctx, s, size), 0) + segGap * (brand.text.length - 1)
    const markW = brand.mark ? brand.markW * markS : 0
    const gap = brand.mark ? S * 0.22 : 0
    const totalW = stack ? Math.max(markW, textW) : markW + gap + textW
    const totalH = stack ? markS + S * 0.15 + size : markS
    const k = Math.min((width * 0.88) / totalW, (height * 0.8) / totalH)
    ctx.save()
    ctx.translate((width - totalW * k) / 2, (height - totalH * k) / 2)
    ctx.scale(k, k)
    const after = !stack && brand.markAfter
    if (brand.mark) brand.mark(ctx, stack ? (totalW - markW) / 2 : after ? textW + gap : 0, 0, markS)
    let x = stack ? (totalW - textW) / 2 : after ? 0 : markW + gap
    const cy = stack ? markS + S * 0.15 + size / 2 : markS / 2
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    for (const s of brand.text) {
      const w = segWidth(ctx, s, size)
      ctx.fillStyle = typeof s.color === 'function' ? s.color(ctx, x, w) : s.color
      spaced(ctx, s.text, x + w / 2, cy + size * 0.04, (s.spacing ?? 0) * size)
      x += w + segGap
    }
    ctx.restore()
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  cache.set(key, tex)
  return tex
}
