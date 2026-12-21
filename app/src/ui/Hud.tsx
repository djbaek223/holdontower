import { Fragment, useEffect, useRef, useState } from 'react'
import { getBuilding } from '../config/buildings'
import { cameraRig, player, useApp } from '../store'
import { api, LOGIN_ENABLED } from '../lib/api'
import { MyInfo } from './MyInfo'
import { onInteraction, type Interaction } from '../scene/touchGesture'
import { useTownStatsPolling } from '../lib/townStats'
import { useTownQuotesPolling } from '../lib/townQuotes'
import { TownSearch } from './TownSearch'
import { BuildingPanel, FavoritesBar, MobileSheet, useSeedFavorites } from './BuildingDirectory'
import { MiniMap } from './MiniMap'
import { LocateIcon, MapIcon, MinusIcon, PlusIcon, MOBILE_QUERY, useMedia } from './townUi'

const IS_TOUCH = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
const HINT_SEEN_KEY = 'sbc.touchHintSeen'
const TOUCH_HINT = ['탭: 이동/선택', '드래그: 화면 이동', '핀치: 확대/축소', '두 손가락 회전: 시점 회전']

/**
 * 터치 안내: 처음 들어왔을 때만 펼쳐 두고, 서로 다른 조작을 두 가지 해 보면(또는 첫 조작 15초 뒤) 접는다.
 * 도움말(?) 버튼으로 다시 펼치면 8초 뒤나 다음 조작 때 접는다. 데스크톱은 늘 짧은 안내를 보여 준다.
 */
function useTouchHint() {
  const [open, setOpen] = useState(() => {
    if (!IS_TOUCH) return false
    try {
      return localStorage.getItem(HINT_SEEN_KEY) !== '1'
    } catch {
      return true
    }
  })
  const reopened = useRef(false)
  useEffect(() => {
    if (!open) return
    const kinds = new Set<Interaction>()
    let timer = 0
    const close = () => {
      setOpen(false)
      try {
        localStorage.setItem(HINT_SEEN_KEY, '1')
      } catch {
        /* 저장이 막혀 있으면 다음에 또 보여 준다 */
      }
    }
    if (reopened.current) timer = window.setTimeout(close, 8000)
    const off = onInteraction((k) => {
      if (kinds.has(k)) return
      kinds.add(k)
      if (reopened.current || kinds.size >= 2) close()
      else if (!timer) timer = window.setTimeout(close, 15000)
    })
    return () => {
      off()
      window.clearTimeout(timer)
    }
  }, [open])
  const show = () => {
    reopened.current = true
    setOpen(true)
  }
  return { open, show }
}

const KEYMAP: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
}

/** 키보드 이동 (접근성: 키보드·터치 모두 지원) */
function useKeyboard() {
  useEffect(() => {
    const pressed = new Set<string>()
    const sync = () => {
      let x = 0
      let z = 0
      pressed.forEach((code) => {
        const k = KEYMAP[code]
        if (k) {
          x += k[0]
          z += k[1]
        }
      })
      player.keys.x = Math.sign(x)
      player.keys.z = Math.sign(z)
    }
    const isTyping = (e: KeyboardEvent) =>
      e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
    const down = (e: KeyboardEvent) => {
      if (isTyping(e)) return
      const st = useApp.getState()
      if ((e.code === 'KeyE' || e.code === 'Enter') && st.nearBuilding && !st.insideBuilding) {
        // 막 열린 평단가 입력창에 키가 들어가지 않도록
        e.preventDefault()
        pressed.clear()
        sync()
        st.enter(st.nearBuilding)
        return
      }
      if (KEYMAP[e.code]) {
        e.preventDefault()
        pressed.add(e.code)
        sync()
      }
    }
    const up = (e: KeyboardEvent) => {
      pressed.delete(e.code)
      sync()
    }
    const blur = () => {
      pressed.clear()
      sync()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [])
}

export function Hud({ nickname }: { nickname: string }) {
  useKeyboard()
  const near = useApp((s) => s.nearBuilding)
  const inside = useApp((s) => s.insideBuilding)
  const enter = useApp((s) => s.enter)
  const isAdmin = useApp((s) => s.status.is_admin)
  const [info, setInfo] = useState(false)
  const selected = useApp((s) => s.selected)
  const select = useApp((s) => s.select)
  const cameraFree = useApp((s) => s.cameraFree)
  const showLabels = useApp((s) => s.showLabels)
  const setShowLabels = useApp((s) => s.setShowLabels)
  const hint = useTouchHint()
  const mobile = useMedia(MOBILE_QUERY)
  const [panel, setPanel] = useState(false)
  const [mapBig, setMapBig] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)

  return (
    <>
      <header className="topbar">
        <strong>
          존버시티<span className="place"> · 코리아타운</span>
        </strong>
        <button className="who" onClick={() => setInfo(true)} aria-label={`내 정보: ${nickname}`}>
          {nickname}
        </button>
        {isAdmin && (
          <a className="logout" href="?admin">
            신고 검토
          </a>
        )}
        {LOGIN_ENABLED && (
          <button className="logout" onClick={() => api.signOut()}>
            로그아웃
          </button>
        )}
      </header>

      {!inside && !IS_TOUCH && !near && (
        <p className="hint town-hint">땅을 클릭해 이동 · 드래그 회전 · 휠 줌 · WASD/화살표</p>
      )}

      {!inside && IS_TOUCH && hint.open && !near && (
        <p className="hint touch town-hint" role="note">
          {TOUCH_HINT.map((t, i) => (
            // 항목 사이 공백은 span 밖에 둬야 그 자리에서 줄이 바뀔 수 있다
            <Fragment key={t}>
              {i > 0 && ' '}
              <span className="hint-item">{i > 0 ? `· ${t}` : t}</span>
            </Fragment>
          ))}
        </p>
      )}

      {!inside && <TownStats />}
      {!inside && <TownSearch showShortcut={!mobile && !IS_TOUCH} />}

      {!inside &&
        (mobile ? (
          <MobileSheet />
        ) : (
          <>
            <BuildingPanel open={panel} setOpen={setPanel} />
            <FavoritesBar onMore={() => setPanel(true)} />
          </>
        ))}

      {/* 미니맵: PC 왼쪽 아래 늘 보임, 모바일은 지도 버튼으로 */}
      {!inside && !mobile && !panel && <MiniMap big={mapBig} setBig={setMapBig} />}
      {!inside && mobile && mapOpen && <MiniMap big={mapBig} setBig={setMapBig} onClose={() => setMapOpen(false)} />}

      {/* 데스크톱 전용: 마우스 끌기는 회전이라 지도를 옮길 방법이 없다 (터치는 한 손가락으로 옮긴다). 가운데는 내 위치 */}
      {!inside && !mobile && <MapPad locate={<LocateButton away={cameraFree} />} />}

      {!inside && (
        <div className="map-tools">
          {IS_TOUCH && !hint.open && (
            <button className="map-tool help" onClick={hint.show} aria-label="조작 방법 보기" title="조작 방법">
              ?
            </button>
          )}
          {mobile && (
            <button
              className={`map-tool map-toggle ${mapOpen ? 'on' : ''}`}
              onClick={() => setMapOpen(!mapOpen)}
              aria-pressed={mapOpen}
              aria-label={mapOpen ? '미니맵 닫기' : '미니맵 보기'}
              title="미니맵"
            >
              <MapIcon size={20} />
            </button>
          )}
          <button
            className={`map-tool labels ${showLabels ? 'on' : ''}`}
            onClick={() => setShowLabels(!showLabels)}
            aria-pressed={showLabels}
            aria-label={showLabels ? '빌딩 이름표 숨기기' : '빌딩 이름표 보이기'}
            title={showLabels ? '빌딩 이름표 숨기기' : '빌딩 이름표 보이기'}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M3 5.5A2.5 2.5 0 0 1 5.5 3h6.6c.66 0 1.3.26 1.77.73l7.4 7.4a2.5 2.5 0 0 1 0 3.54l-6.6 6.6a2.5 2.5 0 0 1-3.54 0l-7.4-7.4A2.5 2.5 0 0 1 3 12.1Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="8" cy="8" r="1.8" fill="currentColor" />
              {!showLabels && <path d="M3 21 21 3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />}
            </svg>
          </button>
        </div>
      )}

      {/* 모바일: 오른쪽 아래 확대·축소와 내 위치 (아래 패널 위) */}
      {!inside && mobile && (
        <div className="zoom-tools">
          <div className="zoom-pair" role="group" aria-label="확대·축소">
            <button onClick={() => (cameraRig.zoomBy *= 1.4)} aria-label="확대">
              <PlusIcon size={22} />
            </button>
            <button onClick={() => (cameraRig.zoomBy /= 1.4)} aria-label="축소">
              <MinusIcon size={22} />
            </button>
          </div>
          <LocateButton away={cameraFree} />
        </div>
      )}

      {selected && !inside && (
        <div className="selection" role="status">
          <strong>{selected.kind === 'building' ? `${getBuilding(selected.id).name} 빌딩` : selected.name}</strong>
          <span>{selected.kind === 'building' ? (near === selected.id ? '입구 앞' : '입구로 가는 중') : '마을 주민'}</span>
          <button onClick={() => select(null)} aria-label="선택 해제">
            ✕
          </button>
        </div>
      )}

      {info && <MyInfo onClose={() => setInfo(false)} />}

      {near && !inside && (
        <button className="enter primary town-enter" onClick={() => enter(near)}>
          {getBuilding(near).name} 빌딩 입장 <kbd>E</kbd>
        </button>
      )}
    </>
  )
}

/** 지도 이동 버튼 (상하좌우, 데스크톱). 누르고 있으면 계속, 짧게 누르면 조금 움직인다. 화면 기준 방향 */
const PAD = [
  { key: 'up', x: 0, y: 1, label: '위쪽 보기', d: 'M12 6 6 14h12z' },
  { key: 'left', x: -1, y: 0, label: '왼쪽 보기', d: 'M6 12l8-6v12z' },
  { key: 'right', x: 1, y: 0, label: '오른쪽 보기', d: 'M18 12l-8-6v12z' },
  { key: 'down', x: 0, y: -1, label: '아래쪽 보기', d: 'M12 18 6 10h12z' },
] as const

/** 마을 현황 읽기(접속·입주민·빌딩 등락)와 처음 내 빌딩 채우기: 마을에 있는 동안만 */
function TownStats() {
  useTownStatsPolling()
  useTownQuotesPolling()
  useSeedFavorites()
  return null
}

/** 내 위치 찾기: 카메라를 내 캐릭터로. 카메라가 캐릭터를 떠나 있으면 주 색으로 눈에 띄게 */
function LocateButton({ away }: { away: boolean }) {
  return (
    <button
      className={`map-tool focus-me ${away ? 'away' : ''}`}
      onClick={() => {
        cameraRig.focusRequested = true
      }}
      aria-label="내 위치 찾기"
      title="내 위치 찾기"
    >
      <LocateIcon size={22} />
    </button>
  )
}

function MapPad({ locate }: { locate: React.ReactNode }) {
  const stop = () => {
    cameraRig.nudge = { x: 0, y: 0 }
  }
  useEffect(() => stop, [])
  return (
    <div className="map-pad" role="group" aria-label="지도 이동">
      {PAD.map((p) => (
        <button
          key={p.key}
          className={`map-pad-btn ${p.key}`}
          aria-label={p.label}
          title={p.label}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            cameraRig.nudge = { x: p.x, y: p.y }
            cameraRig.tap = { x: p.x, y: p.y, until: performance.now() + 180 }
          }}
          onPointerUp={stop}
          onPointerCancel={stop}
          onLostPointerCapture={stop}
          onClick={(e) => {
            // 키보드(Enter·Space)로 누르면 조금 움직인다
            if (e.detail === 0) cameraRig.tap = { x: p.x, y: p.y, until: performance.now() + 300 }
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d={p.d} fill="currentColor" />
          </svg>
        </button>
      ))}
      <div className="map-pad-center">{locate}</div>
    </div>
  )
}
