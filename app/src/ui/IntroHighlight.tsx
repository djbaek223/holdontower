import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { highlightText } from '../lib/townHighlights'

/** 첫 화면 별명 카드 위에 띄우는 한 줄 (불러오지 못하면 보이지 않는다) */
export function IntroHighlight() {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const load = () =>
      api
        .townHighlights()
        .then((h) => alive && setText(highlightText(h)))
        .catch(() => {})
    load()
    const id = setInterval(load, 30_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  if (!text) return null
  return (
    <p className="intro-highlight" role="status">
      <span className="live-dot" aria-hidden="true" />
      {text}
    </p>
  )
}
