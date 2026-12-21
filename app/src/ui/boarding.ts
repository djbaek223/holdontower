import { useCallback, useEffect, useRef, useState } from 'react'

/** 타기 연출이 이 시간 안에 끝나지 않으면 멈춘 것으로 보고 풀어 준다 */
export const BOARDING_TIMEOUT_MS = 8000

/**
 * 엘리베이터 타기 상태. 연출이 실제로 시작될 때만 켜지고,
 * 멈추거나 화면을 떠나면 저절로 풀려 버튼이 계속 잠기지 않는다.
 */
export function useBoarding(start: (onDone: () => void) => boolean, cancel: () => void) {
  const [boarding, setBoarding] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useEffect(() => {
    if (!boarding) return
    const t = window.setTimeout(() => {
      cancel()
      setBoarding(false)
    }, BOARDING_TIMEOUT_MS)
    return () => window.clearTimeout(t)
  }, [boarding, cancel])
  const board = useCallback(
    (go: () => void) => {
      if (boarding) return
      // 화면을 떠난 뒤(건물 나가기 등)에는 층 이동을 하지 않는다
      const done = () => {
        if (alive.current) go()
      }
      if (!start(done)) {
        // 지난 연출이 멈춰 남아 있으면 정리하고 다시
        cancel()
        if (!start(done)) return
      }
      setBoarding(true)
    },
    [boarding, start, cancel],
  )
  return [boarding, board] as const
}
