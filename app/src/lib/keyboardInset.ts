/**
 * 모바일 화면 키보드 높이를 CSS 변수로 알려 준다.
 * iOS Safari 는 키보드가 열려도 레이아웃 뷰포트를 줄이지 않고 화면만 밀어 올려서,
 * 아래에 붙은 시트(안내 데스크·엘리베이터)와 키보드 사이에 하늘색 배경이 드러난다.
 * visualViewport 로 '보이는 영역의 아래 끝'을 구해 --kb(키보드가 가린 높이)와 --vv-top 을 넣는다.
 */
export function installKeyboardInset() {
  const vv = window.visualViewport
  if (!vv) return
  const root = document.documentElement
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
