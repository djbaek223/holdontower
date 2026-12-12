import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture } from 'three'

/**
 * 외부 이미지 없이 캔버스로 그리는 작은 패턴 텍스처들.
 * 같은 원본은 캐시하고, 반복 횟수가 다른 곳에서는 clone 해서 쓴다.
 */
const cache = new Map<string, CanvasTexture>()

function make(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 4
  cache.set(key, t)
  return t
}

export function repeated(base: Texture, x: number, y: number) {
  const t = base.clone()
  t.repeat.set(x, y)
  t.needsUpdate = true
  return t
}

/** 붉은 벽돌 (1장 = 가로 4장 × 세로 8줄) */
export function brickTexture() {
  return make('brick', 256, 256, (ctx) => {
    ctx.fillStyle = '#c9a493' // 줄눈
    ctx.fillRect(0, 0, 256, 256)
    const rows = 8
    const bh = 256 / rows
    const bw = 64
    const tones = ['#b5533c', '#a84a35', '#bf5c44', '#ad5039', '#b85840']
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? bw / 2 : 0
      for (let x = -bw; x < 256 + bw; x += bw) {
        ctx.fillStyle = tones[(r * 3 + Math.floor((x + off) / bw) * 7 + 50) % tones.length]
        ctx.fillRect(x + off + 2, r * bh + 2, bw - 4, bh - 4)
      }
    }
  })
}

/** 밝은 콘크리트 외벽 패널 */
export function concreteTexture() {
  return make('concrete', 256, 256, (ctx) => {
    ctx.fillStyle = '#d9dadc'
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#d2d3d6'
    ctx.fillRect(0, 0, 128, 128)
    ctx.fillRect(128, 128, 128, 128)
    ctx.strokeStyle = '#b9bbbf'
    ctx.lineWidth = 3
    ctx.strokeRect(1.5, 1.5, 253, 253)
    ctx.beginPath()
    ctx.moveTo(0, 128)
    ctx.lineTo(256, 128)
    ctx.moveTo(128, 0)
    ctx.lineTo(128, 256)
    ctx.stroke()
  })
}

/** 인도 보도블록 (1장 = 2 × 2 타일) */
export function tileTexture() {
  return make('tile', 128, 128, (ctx) => {
    ctx.fillStyle = '#b9bcc0'
    ctx.fillRect(0, 0, 128, 128)
    const tones = ['#cfd1d4', '#c8cace', '#d4d6d9', '#cbcdd1']
    tones.forEach((c, i) => {
      ctx.fillStyle = c
      ctx.fillRect((i % 2) * 64 + 2, Math.floor(i / 2) * 64 + 2, 60, 60)
    })
  })
}

/** 파랑·흰색 줄무늬 차양 */
export function stripeTexture() {
  return make('stripe', 128, 16, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f4f6fb' : '#2f4f9e'
      ctx.fillRect(i * 16, 0, 16, 16)
    }
  })
}

/** 하늘 그라데이션 배경 */
export function skyTexture() {
  return make('sky', 4, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#7dbdf0')
    g.addColorStop(0.55, '#b5dbf6')
    g.addColorStop(1, '#eef7fc')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 4, 256)
  })
}

/** 캐릭터 얼굴 (눈 + 미소). 오리지널 디자인 */
export function faceTexture() {
  return make('face', 128, 128, (ctx) => {
    ctx.fillStyle = '#f2c49b'
    ctx.fillRect(0, 0, 128, 128)
    // 눈썹
    ctx.fillStyle = '#5a3420'
    ctx.fillRect(30, 40, 22, 5)
    ctx.fillRect(76, 40, 22, 5)
    // 눈
    ctx.fillStyle = '#1f2430'
    for (const x of [41, 87]) {
      ctx.beginPath()
      ctx.ellipse(x, 60, 7, 10, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#ffffff'
    for (const x of [43, 89]) {
      ctx.beginPath()
      ctx.arc(x, 56, 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
    // 볼
    ctx.fillStyle = 'rgba(240,120,110,0.35)'
    for (const x of [26, 102]) {
      ctx.beginPath()
      ctx.ellipse(x, 80, 9, 5, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // 미소
    ctx.strokeStyle = '#3a2418'
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(64, 78, 14, 0.2 * Math.PI, 0.8 * Math.PI)
    ctx.stroke()
  })
}

/** 캐릭터 발밑 둥근 그림자 (실시간 그림자 대신) */
export function blobTexture() {
  return make('blob', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32)
    g.addColorStop(0, 'rgba(0,0,0,0.45)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
  })
}

/** 창 너머로 보이는 실내 (조명, 책상, 모니터). 창 유리에 씌워 따뜻한 실내 느낌을 낸다 */
export function interiorTexture() {
  return make('interior', 256, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#eadbbd')
    g.addColorStop(1, '#b49c74')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 128)
    // 천장과 조명
    ctx.fillStyle = '#efe7d6'
    ctx.fillRect(0, 0, 256, 18)
    ctx.fillStyle = '#fffbe6'
    for (let x = 14; x < 256; x += 64) ctx.fillRect(x, 6, 36, 6)
    // 뒷벽 액자
    ctx.fillStyle = '#9aa7b4'
    ctx.fillRect(150, 34, 34, 22)
    // 바닥
    ctx.fillStyle = '#9b8a72'
    ctx.fillRect(0, 108, 256, 20)
    // 책상, 모니터, 의자
    for (const x of [18, 140]) {
      ctx.fillStyle = '#4a3f35'
      ctx.fillRect(x, 84, 96, 6)
      ctx.fillRect(x + 4, 90, 5, 20)
      ctx.fillRect(x + 87, 90, 5, 20)
      ctx.fillStyle = '#262a30'
      ctx.fillRect(x + 14, 62, 26, 20)
      ctx.fillRect(x + 56, 62, 26, 20)
      ctx.fillStyle = '#2f343b'
      ctx.fillRect(x + 22, 92, 18, 6)
      ctx.fillRect(x + 22, 74, 5, 20)
    }
    // 화분
    ctx.fillStyle = '#7b5a3c'
    ctx.fillRect(122, 96, 12, 12)
    ctx.fillStyle = '#4f9a4f'
    ctx.beginPath()
    ctx.arc(128, 88, 11, 0, Math.PI * 2)
    ctx.fill()
    // 유리 반사
    ctx.fillStyle = 'rgba(170,205,230,0.22)'
    ctx.fillRect(0, 0, 256, 128)
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.beginPath()
    ctx.moveTo(30, 0)
    ctx.lineTo(70, 0)
    ctx.lineTo(20, 128)
    ctx.lineTo(-20, 128)
    ctx.fill()
  })
}

/**
 * 사무동 유리창 (텍스처 한 장에 2×2 칸, 칸마다 배치가 조금 다르다): 내부가 비치는 투명 유리.
 * 옅은 하늘색 유리 너머로 밝은 사무실(천장 조명 줄, 크림색 뒷벽, 나무 바닥, 흰 책상·모니터·의자·화분)이 보이고,
 * 유리에는 은은한 사선 반사가 있다. kind = 'lobby' 는 틴트 없이 더 밝고 따뜻한 로비 실내.
 * 실내 그림 하나가 창 두 칸에 걸치도록 쓴다 (repeated(officeGlassTexture(), 칸/4, 층/2)): 창틀 뒤로 공간이 이어져 보인다.
 */
export function officeGlassTexture(kind: 'office' | 'lobby' = 'office') {
  const lobby = kind === 'lobby'
  return make(`office-glass-${kind}`, 512, 512, (ctx) => {
    const S = 256
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * S
      const oy = Math.floor(k / 2) * S
      // 뒷벽 (따뜻한 크림색)
      const wall = ctx.createLinearGradient(0, oy, 0, oy + S)
      wall.addColorStop(0, lobby ? '#fff4dc' : '#ffe6a2')
      wall.addColorStop(1, lobby ? '#f6e2b8' : '#f6c873')
      ctx.fillStyle = wall
      ctx.fillRect(ox, oy, S, S)
      // 천장과 조명 줄
      ctx.fillStyle = '#fffaf0'
      ctx.fillRect(ox, oy, S, 42)
      ctx.fillStyle = '#ffffff'
      for (let x = 14 + (k % 2) * 18; x < S - 30; x += 74) ctx.fillRect(ox + x, oy + 16, 50, 8)
      ctx.fillStyle = 'rgba(255, 236, 180, 0.35)' // 조명 아래 번지는 빛
      for (let x = 4 + (k % 2) * 18; x < S - 30; x += 74) ctx.fillRect(ox + x, oy + 24, 70, 40)
      // 뒷벽 창틀·액자
      ctx.fillStyle = '#e4d3b0'
      ctx.fillRect(ox + 150 - k * 20, oy + 70, 46, 30)
      ctx.fillStyle = '#c9dbe6'
      ctx.fillRect(ox + 154 - k * 20, oy + 74, 38, 22)
      // 나무 바닥
      const floor = ctx.createLinearGradient(0, oy + 196, 0, oy + S)
      floor.addColorStop(0, '#d8bc8c')
      floor.addColorStop(1, '#c6a675')
      ctx.fillStyle = floor
      ctx.fillRect(ox, oy + 196, S, 60)
      // 책상 두 개 (흰 상판 + 다리), 모니터, 의자
      for (const [dx, dw] of k % 2 ? [[24, 92], [140, 92]] : [[10, 104], [150, 80]]) {
        ctx.fillStyle = '#5b6573' // 의자 등받이 (책상 뒤)
        ctx.fillRect(ox + dx + dw / 2 - 12, oy + 150, 24, 30)
        ctx.fillStyle = '#2f3a4a' // 모니터
        ctx.fillRect(ox + dx + 14, oy + 150, 30, 22)
        ctx.fillStyle = '#7fb3e0'
        ctx.fillRect(ox + dx + 17, oy + 153, 24, 16)
        ctx.fillStyle = '#f7f4ee' // 상판
        ctx.fillRect(ox + dx, oy + 176, dw, 9)
        ctx.fillStyle = '#b9b3a8' // 다리
        ctx.fillRect(ox + dx + 4, oy + 185, 5, 22)
        ctx.fillRect(ox + dx + dw - 9, oy + 185, 5, 22)
      }
      // 화분
      const px = k < 2 ? 214 : 118
      ctx.fillStyle = '#4f9a3f'
      ctx.fillRect(ox + px, oy + 152, 22, 20)
      ctx.fillStyle = '#66b24f'
      ctx.fillRect(ox + px + 4, oy + 140, 14, 16)
      ctx.fillStyle = '#c98f5a'
      ctx.fillRect(ox + px + 3, oy + 172, 16, 22)
      if (!lobby) {
        // 옅은 하늘색 유리 틴트 (위가 조금 더 푸르다)
        const tint = ctx.createLinearGradient(0, oy, 0, oy + S)
        // 윗부분은 파란 반사, 아래로 갈수록 투명해져 따뜻한 실내가 또렷하게 보인다
        tint.addColorStop(0, 'rgba(50, 122, 214, 0.78)')
        tint.addColorStop(0.22, 'rgba(70, 145, 225, 0.5)')
        tint.addColorStop(0.36, 'rgba(110, 175, 236, 0.12)')
        tint.addColorStop(1, 'rgba(120, 180, 236, 0.05)')
        ctx.fillStyle = tint
        ctx.fillRect(ox, oy, S, S)
      } else {
        ctx.fillStyle = 'rgba(255, 240, 205, 0.12)'
        ctx.fillRect(ox, oy, S, S)
      }
      // 유리 반사 (굵은 사선 하나 + 가는 사선 하나)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'
      ctx.beginPath()
      ctx.moveTo(ox + 120 + k * 10, oy)
      ctx.lineTo(ox + 170 + k * 10, oy)
      ctx.lineTo(ox + 70 + k * 10, oy + S)
      ctx.lineTo(ox + 20 + k * 10, oy + S)
      ctx.fill()
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.beginPath()
      ctx.moveTo(ox + 190 + k * 10, oy)
      ctx.lineTo(ox + 202 + k * 10, oy)
      ctx.lineTo(ox + 102 + k * 10, oy + S)
      ctx.lineTo(ox + 90 + k * 10, oy + S)
      ctx.fill()
      // 칸 테두리 안쪽 그림자
      ctx.strokeStyle = lobby ? 'rgba(60, 50, 40, 0.25)' : 'rgba(25, 60, 110, 0.35)'
      ctx.lineWidth = 6
      ctx.strokeRect(ox + 3, oy + 3, S - 6, S - 6)
    }
  })
}

/**
 * 복셀 타일 (텍스처 한 장에 4×4 칸): 줄눈 + 칸마다 위·왼쪽은 밝고 아래·오른쪽은 어두운 테두리로
 * 블록이 쌓인 듯한 외벽. 사무동 흰 외벽·회색 석재에 쓴다.
 */
export function voxelTileTexture(base: string, grout: string) {
  return make(`voxel-tile-${base}-${grout}`, 128, 128, (ctx) => {
    ctx.fillStyle = grout
    ctx.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 32 + 1
        const y = j * 32 + 1
        ctx.fillStyle = base
        ctx.fillRect(x, y, 30, 30)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)' // 위·왼쪽 밝은 테두리
        ctx.fillRect(x, y, 30, 3)
        ctx.fillRect(x, y, 3, 30)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.07)' // 아래·오른쪽 그늘
        ctx.fillRect(x, y + 27, 30, 3)
        ctx.fillRect(x + 27, y, 3, 30)
        if ((i * 5 + j * 3) % 7 === 0) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.025)' // 칸마다 살짝 다른 톤
          ctx.fillRect(x + 3, y + 3, 24, 24)
        }
      }
  })
}
