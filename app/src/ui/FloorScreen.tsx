import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReleaseFocus } from '../lib/keyboardInset'
import { getBuilding, type BuildingConfig } from '../config/buildings'
import { api, type NewsPost } from '../lib/api'
import { floorText } from '../lib/floor'
import { EMOTES, LoungeSession } from '../lib/lounge'
import { CHAT_MAX } from '../lib/moderation'
import { entryStartedAt, useApp } from '../store'
import { cancelLoungeBoarding, LoungeScene, spawnLounge, startLoungeBoarding, walkToBoard, walkToElevator, walkToTv, type LoungeNear } from '../scene/LoungeScene'
import { leaveBuilding } from './leave'
import { NewsPanel } from './NewsPanel'
import { PeoplePanel } from './PeoplePanel'
import { HeadButton } from './HeadButton'
import { StockPanel } from './StockPanel'
import { useBoarding } from './boarding'
import { useQuote } from '../lib/quote'

/**
 * 처음 층에 도착하면 진입부터 걸린 시간을 한 번 지표로만 기록한다 (화면에는 보이지 않는다).
 * 사용자별로 한 번만 기록한다.
 */
function useFirstArrivalMetric() {
  const userId = useApp((s) => s.session?.userId)
  useEffect(() => {
    if (!userId) return
    const key = `sbc.firstArrival.${userId}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch {
      return
    }
    const s = Math.round((Date.now() - entryStartedAt()) / 100) / 10
    api.recordMetric('first_arrival', s).catch(() => {})
  }, [userId])
}

const LOUNGE_HINT_KEY = 'sbc.loungeHintSeen'
/** 라운지에 처음 들어왔을 때 한 번만: 나가는 방법 안내 */
function useLoungeHint() {
  const [show, setShow] = useState(() => {
    try {
      return !localStorage.getItem(LOUNGE_HINT_KEY)
    } catch {
      return false
    }
  })
  const dismiss = useCallback(() => {
    setShow(false)
    try {
      localStorage.setItem(LOUNGE_HINT_KEY, '1')
    } catch {
      /* 저장이 막혀도 이번에는 닫는다 */
    }
  }, [])
  useEffect(() => {
    if (!show) return
    const t = window.setTimeout(dismiss, 9000)
    return () => window.clearTimeout(t)
  }, [show, dismiss])
  return [show, dismiss] as const
}

/**
 * 엘리베이터에서 내린 층 = 층 라운지 (PRD F6·F7·F16·F17).
 * 같은 층 사람들과 함께 걷고, 이모트·말풍선 채팅을 하고, 빌딩 전체 소식 게시판을 쓴다.
 */
export function FloorScreen() {
  const id = useApp((s) => s.insideBuilding)
  const floor = useApp((s) => s.atFloor)
  if (!id || floor === null) return null
  return <Lounge key={`${id}:${floor}`} b={getBuilding(id)} floor={floor} />
}

/** 빌딩 전체 소식 + 안 읽은 수 (마지막으로 본 글 번호를 브라우저에 기억) */
function useBuildingNews(b: BuildingConfig, session: LoungeSession) {
  const seenKey = `sbc.newsSeen.${b.id}`
  const [posts, setPosts] = useState<NewsPost[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(() => Number(localStorage.getItem(seenKey) ?? 0))
  // 늦게 도착한 예전 응답이 새 목록을 덮지 않게 (글 올린 직후 "아직 소식이 없어요"가 남던 문제)
  const seq = useRef(0)
  const refresh = useCallback(() => {
    const n = ++seq.current
    return api
      .listNews(b.id)
      .then((p) => {
        if (n !== seq.current) return
        setPosts(p)
        setError(null)
      })
      .catch((e) => {
        if (n === seq.current) setError((e as Error).message)
      })
  }, [b.id])
  useEffect(() => {
    refresh()
    return session.onNews(refresh)
  }, [refresh, session])
  const markSeen = useCallback(() => {
    const top = posts?.[0]?.id ?? 0
    if (top > seen) {
      setSeen(top)
      try {
        localStorage.setItem(seenKey, String(top))
      } catch {
        /* 기억 못 해도 괜찮다 */
      }
    }
  }, [posts, seen, seenKey])
  const unread = (posts ?? []).filter((p) => p.id > seen && !p.mine).length
  return { posts, error, refresh, unread, markSeen }
}

/** 이 층에 등록한 입주민 수 (현황판과 같은 숫자, 인원수만) */
function useFloorResidents(b: BuildingConfig, floor: number) {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    api
      .lobbyBoard(b.id)
      .then((r) => alive && setN(r.floors.find((f) => f.floor === floor)?.residents ?? null))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [b.id, floor])
  return n
}

const agoText = (ms: number) => {
  const m = Math.floor(ms / 60_000)
  return m < 1 ? '방금' : `${m}분 전`
}

function Lounge({ b, floor }: { b: BuildingConfig; floor: number }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useReleaseFocus(rootRef)
  const session0 = useApp((s) => s.session)
  const nickname = useApp((s) => s.nickname) ?? ''
  const toLobby = useApp((s) => s.toLobby)
  const [boarding, board] = useBoarding(startLoungeBoarding, cancelLoungeBoarding)
  /** 엘리베이터 타기: 칸 안으로 걸어 들어가 문이 닫히면 1층 로비로 */
  const backToElevator = useCallback(() => board(toLobby), [board, toLobby])
  const status = useApp((s) => s.status)
  const setCrisis = useApp((s) => s.setCrisis)
  const restricted = !!status.restricted_until
  const myId = session0?.userId ?? 'me'
  useState(() => spawnLounge())
  const session = useMemo(
    () => new LoungeSession(b.id, floor, { id: myId, nickname, x: -14, z: 7.2, yaw: Math.PI / 2 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b.id, floor, myId],
  )
  const [, force] = useState(0)
  useEffect(() => {
    const off = session.subscribe(() => force((n) => n + 1))
    // 이용 제한 중이면 라운지 채널에 들어가지 않는다 (서버 정책도 막는다)
    if (!useApp.getState().status.restricted_until) session.join()
    return () => {
      off()
      session.leave()
    }
  }, [session])

  // 차단 목록이 바뀌면 라운지에도 반영
  useEffect(() => session.setBlocked(status.blocked), [session, status.blocked])
  // 서버가 막은 채팅의 이유, 위기 표현 감지 (실시간 서버)
  useEffect(() => {
    const offNotice = session.onNotice((r) => setNotice(r))
    const offCrisis = session.onCrisis(() => {
      setCrisis(true)
      api.recordMetric('crisis', 1).catch(() => {})
    })
    return () => {
      offNotice()
      offCrisis()
    }
  }, [session, setCrisis])

  useFirstArrivalMetric()
  const [hint, closeHint] = useLoungeHint()
  const [peopleOpen, setPeopleOpen] = useState(false)
  const [near, setNear] = useState<LoungeNear>(null)
  const [boardOpen, setBoardOpen] = useState(false)
  const [stockOpen, setStockOpen] = useState(false)
  // TV 는 늘 켜져 있으니 1분마다, 자세히 볼 때는 30초마다 받는다 (서버는 30초 캐시)
  const quote = useQuote(b.ticker, stockOpen ? 30_000 : 60_000)
  const [text, setText] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [showLog, setShowLog] = useState(false)
  const residents = useFloorResidents(b, floor)
  const alone = session.peers.size === 0
  const hasPast = session.log.some((l) => l.past)
  // 들어오기 전 최근 대화가 있으면 대화 기록을 한 번 펼쳐 보여 준다
  const pastShown = useRef(false)
  useEffect(() => {
    if (hasPast && !pastShown.current) {
      pastShown.current = true
      setShowLog(true)
    }
  }, [hasPast])
  const [emoteOpen, setEmoteOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const news = useBuildingNews(b, session)
  const label = floorText(floor, b)
  const shortLabel = floorText(floor, b, { short: true })

  const openBoard = useCallback(() => {
    setBoardOpen(true)
    news.refresh()
  }, [news])
  useEffect(() => {
    if (boardOpen) news.markSeen()
  }, [boardOpen, news])

  // 알림 문구는 잠시 뒤 사라진다
  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(t)
  }, [notice])

  // Enter: 채팅칸으로, E: 엘리베이터 앞이면 타기 / 게시판 앞이면 열기
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLButtonElement) return
      if (e.code === 'Enter') {
        e.preventDefault()
        input.current?.focus()
      } else if (e.code === 'KeyE') {
        if (near === 'elevator' && !boarding) backToElevator()
        else if (near === 'board') openBoard()
        else if (near === 'tv') setStockOpen(true)
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [near, backToElevator, openBoard, boarding])

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    const err = session.say(text)
    if (err?.crisis) {
      // 보내지 않고, 나에게만 위로와 상담 안내 (감지 건수만 지표로 남긴다)
      setText('')
      setCrisis(true)
      api.recordMetric('crisis', 1).catch(() => {})
    } else if (err) setNotice(err.reason)
    else setText('')
  }

  return (
    <div ref={rootRef} className="lobby-screen lounge-screen" role="region" aria-label={`${b.name} ${label} 라운지`}>
      <LoungeScene
        nickname={nickname}
        myId={myId}
        floorLabel={shortLabel}
        newCount={news.unread}
        tvTitle={b.name}
        quote={quote.quote}
        session={session}
        onNear={setNear}
        onElevator={() => walkToElevator(backToElevator)}
      />

      <header className="elevator-head">
        <span className="chip">
          {b.name} · {label} 라운지
          <span className="room">
            {restricted ? '이용 제한 중' : session.error ? '연결 안 됨' : session.room ? `이 방 ${session.count}명 · 나 포함` : '연결 중…'}
          </span>
        </span>
        <span className="head-actions">
          <HeadButton icon="lift" tone="lift" onClick={() => walkToElevator(backToElevator)} disabled={boarding}>
            엘리베이터
          </HeadButton>
          <HeadButton icon="exit" tone="out" onClick={() => leaveBuilding(b)}>
            건물 나가기
          </HeadButton>
        </span>
      </header>

      {session.error && !restricted && <p className="toast warn">{session.error}</p>}
      {restricted && (
        <p className="toast warn">
          신고 처리로 {new Date(status.restricted_until!).toLocaleString('ko-KR')}까지 라운지 대화와 글쓰기가 제한돼요.
        </p>
      )}
      {hint && (
        <p className="toast lounge-tip" role="status">
          <span>
            나갈 때는 오른쪽 위 <b>엘리베이터</b>(1층 로비로) 또는 <b>건물 나가기</b>(마을로)를 누르세요.
          </span>
          <button type="button" className="tip-close" onClick={closeHint} aria-label="안내 닫기">
            ✕
          </button>
        </p>
      )}

      {showLog && session.log.length > 0 && (
        <ol className="chat-log" aria-label="최근 대화">
          {session.log.filter((l) => !session.isBlocked(l.id)).slice(-8).map((l, i, arr) => (
            <li key={`${l.id}:${l.at}`} className={`${l.mine ? 'mine' : ''} ${l.past ? 'past' : ''}`}>
              {l.past && i === 0 && <span className="log-sep">들어오기 전 30분 안의 대화</span>}
              <strong>{l.nickname}</strong> {l.text}
              {l.past && <span className="log-ago"> · {agoText(performance.now() - l.at)}</span>}
              {l.past && !arr[i + 1]?.past && arr[i + 1] && <span className="log-sep now">지금부터</span>}
            </li>
          ))}
        </ol>
      )}

      <div className="lounge-bar">
        {near === 'elevator' && !boarding && (
          <button className="primary near" onClick={backToElevator}>
            엘리베이터 타기 · 로비 <kbd>E</kbd>
          </button>
        )}
        {near === 'board' && !boardOpen && (
          <button className="primary near" onClick={openBoard}>
            빌딩 소식 보기 <kbd>E</kbd>
          </button>
        )}
        {near === 'tv' && !stockOpen && (
          <button className="primary near" onClick={() => setStockOpen(true)}>
            주가 보기 <kbd>E</kbd>
          </button>
        )}
        {notice && (
          <p className="error bar-notice" role="alert">
            {notice}
          </p>
        )}
        <p className="room-pill">
          <button className="who" aria-expanded={peopleOpen} onClick={() => setPeopleOpen(true)}>
            {!alone
              ? `이웃 ${session.peers.size}명과 함께 있어요`
              : residents && residents > 1
                ? `지금은 나뿐 · 이 층 입주민 ${residents}명`
                : '지금 이 방에는 나만 있어요'}
          </button>
          <button onClick={walkToBoard}>
            빌딩 소식 보기{news.unread ? <span className="dot-count">{news.unread}</span> : null}
          </button>
          <button onClick={walkToTv}>주가 보기</button>
        </p>
        <form className="chat-bar" onSubmit={send}>
          {emoteOpen && (
            <div className="emote-pop" role="group" aria-label="이모트">
              {EMOTES.map((e) => (
                <button
                  key={e}
                  type="button"
                  className="emote-btn"
                  aria-label={`이모트 ${e}`}
                  onClick={() => {
                    session.emote(e)
                    setEmoteOpen(false)
                  }}
                >
                  {e}
                </button>
              ))}
              <button type="button" className={`emote-btn log ${showLog ? 'on' : ''}`} aria-pressed={showLog} onClick={() => setShowLog((v) => !v)}>
                대화 기록
              </button>
            </div>
          )}
          <button type="button" className="emoji-toggle" aria-label="이모트" aria-expanded={emoteOpen} onClick={() => setEmoteOpen((v) => !v)}>
            🙂
          </button>
          <input
            ref={input}
            aria-label="채팅"
            maxLength={CHAT_MAX}
            placeholder={
              restricted ? '이용 제한 중이에요' : alone ? '남긴 말은 30분 동안 이 층에 남아요 (Enter)' : '같은 층 이웃에게 한마디 (Enter)'
            }
            disabled={restricted}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.target as HTMLInputElement).blur()}
          />
          <button className="send" disabled={!text.trim()}>
            보내기
          </button>
        </form>
      </div>

      {stockOpen && <StockPanel b={b} state={quote} onClose={() => setStockOpen(false)} />}

      {peopleOpen && <PeoplePanel session={session} onClose={() => setPeopleOpen(false)} />}

      {boardOpen && (
        <NewsPanel
          title={`${b.name} 전체 층 소식`}
          floorLabel={(f) => floorText(f, b)}
          posts={news.posts}
          error={news.error}
          onRefresh={news.refresh}
          onPost={async (body, url) => {
            await api.postNews(b.id, body, url)
          }}
          onPosted={() => {
            session.announceNews()
            return news.refresh()
          }}
          onEdit={(id, body, url) => api.editMyPost(id, body, url)}
          onDelete={(id) => api.deleteMyPost(id)}
          onClose={() => setBoardOpen(false)}
        />
      )}
    </div>
  )
}
