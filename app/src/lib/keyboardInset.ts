/**
 * 모바일 화면 키보드와 아래에 붙은 시트(안내 데스크·엘리베이터·소식 패널) 사이에
 * 하늘색 틈이 보이지 않게 한다.
 *
 * 1) 새 iOS Safari 는 키보드 위 자동완성 막대 주변을 페이지의 theme-color·바탕색으로 칠한다.
 *    앱 바탕(하늘색)이 그대로 칠해져 시트와 키보드 사이가 떠 보이므로,
 *    시트 안 입력칸에 포커스가 있는 동안 theme-color 와 바탕색을 그 시트 색으로 바꾼다.
 * 2) 옛 iOS Safari 는 키보드가 열려도 레이아웃 뷰포트를 줄이지 않고 화면만 밀어 올린다.
 *    visualViewport 로 키보드가 가린 높이를 --kb 로 알려 시트를 키보드 위로 올린다.
 */
const SHEETS = '.elevator-sheet, .news-panel'

export function installKeyboardInset() {
  const root = document.documentElement
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  const baseTheme = meta?.content ?? ''

  // 1) 입력 중에는 Safari 가 칠하는 색을 시트 색으로
  const isField = (el: EventTarget | null): el is HTMLElement =>
    el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
  const tint = () => {
    const el = document.activeElement
    const sheet = isField(el) ? el.closest<HTMLElement>(SHEETS) : null
    const color = sheet ? getComputedStyle(sheet).backgroundColor : ''
    if (color) {
      root.style.setProperty('--page-bg', color)
      if (meta) meta.content = color
    } else {
      root.style.removeProperty('--page-bg')
      if (meta) meta.content = baseTheme
    }
  }
  document.addEventListener('focusin', tint)
  // focusout 직후엔 activeElement 가 아직 바뀌지 않았을 수 있다
  document.addEventListener('focusout', () => setTimeout(tint, 0))

  // 2) 키보드가 가린 높이
  const vv = window.visualViewport
  if (!vv) return
  let frame = 0
  const update = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      // 주소창 높이 변화 같은 작은 차이는 무시하고, 키보드처럼 크게 가릴 때만 띄운다
      const kb = hidden > 80 ? Math.round(hidden) : 0
      root.style.setProperty('--kb', `${kb}px`)
      root.classList.toggle('kb-open', kb > 0)
    })
  }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  update()
}
