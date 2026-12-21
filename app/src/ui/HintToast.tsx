import { useEffect, useState } from 'react'
import { useApp } from '../store'

const SHOW_MS = 1800

/** 화면 아래 잠깐 뜨는 짧은 안내 (마을·로비·라운지 공통) */
export function HintToast() {
  const hint = useApp((s) => s.hint)
  const [shown, setShown] = useState<typeof hint>(null)
  useEffect(() => {
    if (!hint) return
    setShown(hint)
    const t = window.setTimeout(() => setShown(null), SHOW_MS)
    return () => window.clearTimeout(t)
  }, [hint])
  if (!shown) return null
  return (
    <p key={shown.at} className="hint-toast" role="status">
      {shown.text}
    </p>
  )
}
