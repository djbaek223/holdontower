import { useEffect, useState } from 'react'
import { api, type TownHighlights } from '../lib/api'
import { fetchLiveStats } from '../lib/liveStats'
import { highlightText, type LiveStats } from '../lib/townHighlights'

/**
 * 첫 화면 별명 카드 위에 띄우는 한 줄.
 * 실시간 서버의 지금 접속 현황(어느 층에 몇 명)과 입주 기록(전체 입주민 수)을 함께 쓰고, 30초마다 다시 읽는다.
 * 둘 다 못 받으면 보이지 않는다.
 */
export function IntroHighlight() {
  const [h, setH] = useState<TownHighlights | null>(null)
  const [live, setLive] = useState<LiveStats | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => {
      api
        .townHighlights()
        .then((x) => alive && setH(x))
        .catch(() => {})
      // 서버가 잠깐 응답하지 않으면 지난 값을 그대로 둔다
      fetchLiveStats().then((x) => alive && x && setLive(x))
    }
    load()
    const id = setInterval(load, 30_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  const text = h || live ? highlightText(h, live) : null
  if (!text) return null
  return (
    <p className="intro-highlight" role="status">
      <span className={`live-dot ${live ? '' : 'idle'}`} aria-hidden="true" />
      {text}
    </p>
  )
}
