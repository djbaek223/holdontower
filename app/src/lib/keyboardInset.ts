import { useLayoutEffect, type RefObject } from 'react'

/**
 * 모바일 화면 키보드와 아래에 붙은 시트(안내 데스크·엘리베이터·소식 패널) 사이에
 * 하늘색 틈이 보이지 않게 한다.
 *
 * 1) 새 iOS Safari 는 키보드 위 자동완성 막대 주변을 페이지의 theme-color·바탕색으로 칠한다.
 *    앱 바탕(하늘색)이 그대로 칠해져 시트와 키보드 사이가 떠 보이므로,
 *    시트 안 입력칸에 포커스가 있는 동안 theme-color 와 바탕색을 그 시트 색으로 바꾼다.
 * 2) 옛 iOS Safari 는 키보드가 열려도 레이아웃 뷰포트를 줄이지 않고 화면만 밀어 올린다.
 *    visualViewport 로 키보드가 가린 높이를 --kb 로 알려 시트를 키보드 위로 올린다.
 * 3) 입력 중에 시트를 닫으면(입력칸이 포커스를 가진 채 사라지면) iOS Safari 는 focusout 을 보내지 않고,
 *    키보드가 내려간 뒤에도 화면을 덮는 fixed 층이 줄어든 높이로 남아 아래에 바탕색 띠가 보인다.
 *    키보드가 닫히는 순간을 visualViewport 로 잡아 스크롤을 0 으로 되돌려 레이아웃을 다시 계산하게 한다.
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
  document.addEventListener('focusout', () => {
    setTimeout(tint, 0)
    settle()
  })

  // 3) 키보드가 내려가는 동안·직후 몇 번 스크롤을 0 으로 (iOS 가 레이아웃 뷰포트를 늦게 되돌린다)
  let timers: number[] = []
  function settle() {
    timers.forEach(clearTimeout)
    timers = [0, 150, 400, 800].map((t) =>
      window.setTimeout(() => {
        if (isField(document.activeElement)) return
        if (window.scrollX || window.scrollY) window.scrollTo(0, 0)
        const se = document.scrollingElement
        if (se && se.scrollTop) se.scrollTop = 0
      }, t),
    )
  }

  // 2) 키보드가 가린 높이
  const vv = window.visualViewport
  if (!vv) return
  let frame = 0
  let wasOpen = false
  const update = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      const hidden = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      // 주소창 높이 변화 같은 작은 차이는 무시하고, 키보드처럼 크게 가릴 때만 띄운다
      const kb = hidden > 80 ? Math.round(hidden) : 0
      root.style.setProperty('--kb', `${kb}px`)
      root.classList.toggle('kb-open', kb > 0)
      if (wasOpen && kb === 0) {
        // 포커스를 쥔 입력칸이 사라진 채 키보드가 닫힌 경우 (focusout 이 오지 않는다)
        if (!isField(document.activeElement)) tint()
        settle()
      }
      wasOpen = kb > 0
    })
  }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  update()
}

/**
 * 입력칸을 품은 시트·폼이 사라질 때, 그 안에 포커스가 있으면 먼저 놓는다.
 * iOS Safari 는 포커스를 쥔 채 사라진 입력칸에 focusout 을 보내지 않아 키보드·레이아웃 정리가 늦어진다.
 * (useLayoutEffect 의 정리는 DOM 에서 떼어 내기 전에 불린다)
 */
export function useReleaseFocus(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(
    () => () => {
      const a = document.activeElement
      if (a instanceof HTMLElement && ref.current?.contains(a)) a.blur()
    },
    [ref],
  )
}
