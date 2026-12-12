import { useCallback, useEffect, useState } from 'react'
import { getBuilding, type BuildingConfig } from '../config/buildings'
import { api, type Residency } from '../lib/api'
import { floorText } from '../lib/floor'
import { useApp } from '../store'
import {
  LobbyScene,
  setLobbyLiftLocked,
  spawnLobby,
  startBoarding,
  walkToDesk,
  walkToElevator,
  type LobbyAction,
  type LobbyNear,
} from '../scene/LobbyScene'
import { leaveBuilding } from './leave'
import { HeadButton } from './HeadButton'
import { DeskDialog } from './Desk'

/**
 * 빌딩에 들어오면 1층 로비.
 * 안내 데스크에서 평단가를 내고 층을 배정받은 뒤, 엘리베이터에 타면 내 층 라운지로 간다.
 */
export function Lobby() {
  const id = useApp((s) => s.insideBuilding)
  const atFloor = useApp((s) => s.atFloor)
  if (!id || atFloor !== null) return null
  return <LobbyRoom key={id} b={getBuilding(id)} />
}

function LobbyRoom({ b }: { b: BuildingConfig }) {
  const nickname = useApp((s) => s.nickname) ?? ''
  const rideTo = useApp((s) => s.rideTo)
  // 첫 렌더 전에 시작 위치를 잡는다
  useState(() => spawnLobby(useApp.getState().lobbyFrom))
  const [near, setNear] = useState<LobbyNear>(null)
  /** undefined = 확인 중, null = 입주 전 */
  const [res, setRes] = useState<Residency | null | undefined>(undefined)
  const [deskOpen, setDeskOpen] = useState(false)
  const [boarding, setBoarding] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api
      .getResidency(b.id)
      .then((r) => alive && setRes(r))
      .catch(() => alive && setRes(null))
    return () => {
      alive = false
    }
  }, [b.id])
  // 입주 전이면 엘리베이터 문이 열리지 않는다
  useEffect(() => setLobbyLiftLocked(!res), [res])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(t)
  }, [notice])

  /** 엘리베이터 타기: 입주했으면 칸 안으로 걸어 들어가 문이 닫히고 내 층으로 */
  const board = useCallback(() => {
    if (boarding || res === undefined) return
    if (!res) {
      setNotice('먼저 안내 데스크에서 입주 등록을 해 주세요.')
      return
    }
    setDeskOpen(false)
    setBoarding(true)
    startBoarding(() => rideTo(res.floor))
  }, [boarding, res, rideTo])

  const act = (a: LobbyAction) => (a === 'board' ? board() : a === 'desk' ? setDeskOpen(true) : leaveBuilding(b))

  // E / Enter: 엘리베이터 타기, 안내 데스크, 건물 나가기
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.repeat) return
      if (e.code !== 'KeyE' && e.code !== 'Enter') return
      if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return // 버튼 자체 클릭에 맡긴다
      if (near === 'elevator') {
        e.preventDefault()
        board()
      } else if (near === 'desk') {
        e.preventDefault()
        setDeskOpen(true)
      } else if (near === 'exit') {
        e.preventDefault()
        leaveBuilding(b)
      }
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [near, board, b])

  const goElevator = () => {
    setDeskOpen(false)
    walkToElevator()
  }

  return (
    <div className="lobby-screen" role="dialog" aria-label={`${b.name} 1층 로비`}>
      <LobbyScene
        building={b.id}
        nickname={nickname}
        onNear={setNear}
        onAction={act}
        deskBubble={res === null && !deskOpen ? '입주 등록은 여기서!' : null}
      />
      <header className="elevator-head">
        <span className="chip">
          {b.name} · 1층 로비{res ? <span className="room"> · 내 층 {floorText(res.floor, b)}</span> : null}
        </span>
        <HeadButton icon="exit" tone="out" onClick={() => leaveBuilding(b)} disabled={boarding}>
          건물 나가기
        </HeadButton>
      </header>
      {notice && <p className="toast warn">{notice}</p>}
      {!deskOpen && (
        <>
          <p className="hint lobby-hint">
            <span className="fine">바닥을 클릭해 이동 · 휠 줌 · WASD/화살표 · 엘리베이터·안내 데스크 앞에서 E</span>
            <span className="coarse">탭: 이동 · 드래그: 화면 이동 · 핀치: 확대/축소</span>
          </p>
          {!boarding && (
            <div className="lobby-actions">
              {near === 'elevator' && res ? (
                <button className="primary" onClick={board}>
                  엘리베이터 타기 · {floorText(res.floor, b)} <kbd>E</kbd>
                </button>
              ) : near === 'elevator' && res === null ? (
                <button className="primary" onClick={walkToDesk}>
                  안내 데스크에서 입주 등록하기
                </button>
              ) : near === 'desk' ? (
                <button className="primary" onClick={() => setDeskOpen(true)}>
                  안내원에게 말 걸기 <kbd>E</kbd>
                </button>
              ) : near === 'exit' ? (
                <button className="primary" onClick={() => leaveBuilding(b)}>
                  건물 나가기 <kbd>E</kbd>
                </button>
              ) : res === null ? (
                <button className="primary soft" onClick={walkToDesk}>
                  안내 데스크로 가기
                </button>
              ) : (
                <button className="primary soft" onClick={walkToElevator} disabled={res === undefined}>
                  엘리베이터로 걸어가기
                </button>
              )}
            </div>
          )}
        </>
      )}
      {deskOpen && res !== undefined && (
        <DeskDialog b={b} res={res} onResidency={setRes} onClose={() => setDeskOpen(false)} onGoElevator={goElevator} />
      )}
    </div>
  )
}
