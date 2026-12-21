import { useEffect, useMemo, useRef, useState } from 'react'
import { BUILDINGS, getBuilding, type BuildingId } from '../config/buildings'
import { api } from '../lib/api'
import { searchBuildings } from '../lib/buildingSearch'
import { FAVORITES_SHOWN } from '../lib/favorites'
import { QUOTE_DELAY_NOTE } from '../lib/quote'
import { popularBuildings, useTownStats } from '../lib/townStats'
import { quickMove } from '../scene/quickMove'
import { useApp } from '../store'
import {
  ArrowDown,
  ArrowUp,
  BrandBadge,
  ChevronRight,
  CloseIcon,
  ListIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  CountMeta,
} from './townUi'

/** 목록 한 줄: 로고, 이름, 코드·입주민·붐비는 층, 접속 인원, 별(내 빌딩), 순서 바꾸기 */
function Row({ id, rank, reorder, onGo }: { id: BuildingId; rank?: number; reorder?: boolean; onGo: (id: BuildingId) => void }) {
  const b = getBuilding(id)
  const counts = useTownStats((s) => s.counts)
  const favorites = useApp((s) => s.favorites) ?? []
  const fav = favorites.includes(id)
  const i = favorites.indexOf(id)
  const { toggleFavorite, moveFavorite } = useApp.getState()
  return (
    <li className="dir-row">
      <button className="dir-go" onClick={() => onGo(id)} aria-label={`${b.name} 빌딩으로 이동`}>
        {rank != null && <span className="dir-rank">{rank}</span>}
        <BrandBadge b={b} size={40} />
        <span className="dir-text">
          <strong>{b.name}</strong>
          <CountMeta id={id} c={counts[id]} />
        </span>
      </button>
      {reorder && (
        <span className="dir-order">
          <button className="icon-btn" disabled={i <= 0} onClick={() => moveFavorite(id, -1)} aria-label={`${b.name} 앞으로`}>
            <ArrowUp size={18} />
          </button>
          <button className="icon-btn" disabled={i < 0 || i >= favorites.length - 1} onClick={() => moveFavorite(id, 1)} aria-label={`${b.name} 뒤로`}>
            <ArrowDown size={18} />
          </button>
        </span>
      )}
      <button
        className={`star-btn ${fav ? 'on' : ''}`}
        aria-pressed={fav}
        aria-label={fav ? `${b.name} 내 빌딩에서 빼기` : `${b.name} 내 빌딩에 추가`}
        onClick={() => toggleFavorite(id)}
      >
        <StarIcon on={fav} size={18} />
      </button>
    </li>
  )
}

/** 빌딩 목록 내용: 목록에서 찾기, 내 빌딩(순서 바꾸기), 인기 빌딩, 전체 빌딩 */
export function BuildingSections({ onGo, filter = true, autoFocus }: { onGo: (id: BuildingId) => void; filter?: boolean; autoFocus?: boolean }) {
  const [q, setQ] = useState('')
  const counts = useTownStats((s) => s.counts)
  const favorites = useApp((s) => s.favorites) ?? []
  const popular = useMemo(() => popularBuildings(counts).slice(0, 5), [counts])
  const found = q.trim() ? searchBuildings(q).map((h) => h.building.id) : null
  return (
    <div className="dir-sections">
      {filter && (
        <label className="dir-filter">
          <SearchIcon size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름·코드·초성으로 찾기" aria-label="목록에서 빌딩 찾기" autoFocus={autoFocus} />
        </label>
      )}
      <p className="count-legend">
        입주민 <b className="now">3</b>/8명 = <b className="now">지금 접속</b> / 평단가 등록
      </p>
      {found ? (
        <section>
          <h3>찾은 빌딩 {found.length}</h3>
          {found.length ? <ul>{found.map((id) => <Row key={id} id={id} onGo={onGo} />)}</ul> : <p className="dir-empty">맞는 빌딩이 없어요</p>}
        </section>
      ) : (
        <>
          <section>
            <h3>
              <StarIcon on size={15} /> 내 빌딩 <span className="dir-sub">{favorites.length ? `${favorites.length}곳 · 위 ${FAVORITES_SHOWN}곳을 바로가기에` : ''}</span>
            </h3>
            {favorites.length ? (
              <ul>{favorites.map((id) => <Row key={id} id={id} reorder onGo={onGo} />)}</ul>
            ) : (
              <p className="dir-empty">자주 가는 빌딩의 ☆을 눌러 내 빌딩에 추가해 보세요</p>
            )}
          </section>
          <section>
            <h3>인기 빌딩 <span className="dir-sub">지금 접속 순</span></h3>
            <ul>{popular.map((id, i) => <Row key={id} id={id} rank={i + 1} onGo={onGo} />)}</ul>
          </section>
          <section>
            <h3>전체 빌딩 <span className="dir-sub">{BUILDINGS.length}곳</span></h3>
            <ul>{BUILDINGS.map((b) => <Row key={b.id} id={b.id} onGo={onGo} />)}</ul>
          </section>
          <p className="dir-source">빌딩 위 등락률: 전일 종가 대비 · {QUOTE_DELAY_NOTE} · 출처 Yahoo Finance</p>
        </>
      )}
    </div>
  )
}

/** 처음 들어왔고 내 빌딩을 정한 적이 없으면 입주한 빌딩으로 채운다 */
export function useSeedFavorites() {
  useEffect(() => {
    if (useApp.getState().favorites !== null) return
    let alive = true
    api
      .myPrices()
      .then((rows) => {
        if (alive && useApp.getState().favorites === null) useApp.getState().setFavorites(rows.map((r) => r.buildingId))
      })
      .catch(() => {
        if (alive && useApp.getState().favorites === null) useApp.getState().setFavorites([])
      })
    return () => {
      alive = false
    }
  }, [])
}

// ---------- PC ----------

/** PC 아래 가운데 떠 있는 내 빌딩 바로가기: ★ 내 빌딩 | 삼성전자 | SK하이닉스 | … | + */
export function FavoritesBar({ onMore }: { onMore: () => void }) {
  const favorites = useApp((s) => s.favorites) ?? []
  const shown = favorites.slice(0, FAVORITES_SHOWN)
  return (
    <nav className="fav-bar" aria-label="내 빌딩 바로가기">
      <span className="fav-bar-title">
        <StarIcon on size={16} /> 내 빌딩
      </span>
      {shown.length === 0 && <span className="fav-bar-empty">자주 가는 빌딩을 추가해 보세요</span>}
      {shown.map((id) => {
        const b = getBuilding(id)
        return (
          <button key={id} className="fav-chip" onClick={() => quickMove(id)} title={`${b.name} 빌딩으로 이동`}>
            <BrandBadge b={b} size={26} />
            {b.name}
          </button>
        )
      })}
      {favorites.length > FAVORITES_SHOWN && (
        <button className="fav-chip more" onClick={onMore} aria-label={`내 빌딩 ${favorites.length - FAVORITES_SHOWN}곳 더 보기`}>
          +{favorites.length - FAVORITES_SHOWN}
        </button>
      )}
      <button className="fav-add" onClick={onMore} aria-label="내 빌딩 추가·순서 바꾸기" title="내 빌딩 추가·순서 바꾸기">
        <PlusIcon size={18} />
      </button>
    </nav>
  )
}

/** PC 왼쪽 빌딩 목록 패널 (왼쪽 '빌딩 목록' 버튼으로 연다) */
export function BuildingPanel({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])
  if (!open)
    return (
      <button className="dir-toggle" onClick={() => setOpen(true)} aria-expanded={false}>
        <ListIcon size={18} />
        빌딩 목록
      </button>
    )
  return (
    <aside className="dir-panel" aria-label="빌딩 목록">
      <header>
        <h2>빌딩 목록</h2>
        <button className="icon-btn" onClick={() => setOpen(false)} aria-label="빌딩 목록 닫기">
          <CloseIcon size={20} />
        </button>
      </header>
      <BuildingSections onGo={quickMove} />
    </aside>
  )
}

// ---------- 모바일 ----------

export type SheetSnap = 'peek' | 'mid' | 'full'
const SNAPS: SheetSnap[] = ['peek', 'mid', 'full']

/**
 * 각 단계의 높이(px): 기본 = 바로가기 한 줄(약 140px), 중간 ≈ 40% (최대 360px, 마을이 절반 넘게 보이게), 전체 ≈ 88%
 */
export function snapHeight(s: SheetSnap, vh: number, safe: number) {
  if (s === 'peek') return Math.round(140 + safe)
  if (s === 'mid') return Math.round(Math.max(Math.min(vh * 0.4, 360), 140 + safe + 80))
  // 위 검색창(약 100px)은 가리지 않는다
  return Math.round(Math.min(vh * 0.88, vh - 112))
}

function safeBottom() {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;bottom:0;height:env(safe-area-inset-bottom);visibility:hidden'
  document.body.appendChild(probe)
  const h = probe.getBoundingClientRect().height
  probe.remove()
  return h
}

/**
 * 모바일 아래 슬라이드 패널 (지도 앱처럼 세 단계).
 *  - 기본(약 15%): 내 빌딩 바로가기를 좌우로 넘겨 본다
 *  - 중간(약 40%, 최대 360px): 내 빌딩·인기 빌딩
 *  - 전체(약 88%): 전체 빌딩 목록과 찾기
 * 손잡이를 위아래로 끌거나 눌러서 바꾼다. 평소엔 기본으로 두어 마을이 보이게 한다.
 */
export function MobileSheet() {
  const [snap, setSnap] = useState<SheetSnap>('peek')
  const [vh, setVh] = useState(() => window.innerHeight)
  const [safe] = useState(safeBottom)
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef({ y: 0, h: 0, t: 0, moved: false })
  const favorites = useApp((s) => s.favorites) ?? []

  useEffect(() => {
    const on = () => setVh(window.innerHeight)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  const height = drag ?? snapHeight(snap, vh, safe)
  // 다른 버튼(입장, 지도 도구)이 패널 위로 비켜 서도록 높이를 알린다 (끄는 중에는 손을 뗀 뒤에)
  useEffect(() => {
    if (drag != null) return
    document.documentElement.style.setProperty('--sheet-h', `${height}px`)
    document.documentElement.dataset.sheet = snap
  }, [height, drag, snap])
  useEffect(
    () => () => {
      document.documentElement.style.removeProperty('--sheet-h')
      delete document.documentElement.dataset.sheet
    },
    [],
  )

  const go = (id: BuildingId) => {
    quickMove(id)
    setSnap('peek') // 이동한 곳이 보이게 내린다
  }

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = { y: e.clientY, h: height, t: performance.now(), moved: false }
  }
  const onMove = (e: React.PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const dy = start.current.y - e.clientY
    if (!start.current.moved && Math.abs(dy) < 6) return
    start.current.moved = true
    setDrag(Math.max(snapHeight('peek', vh, safe) - 30, Math.min(vh * 0.92, start.current.h + dy)))
  }
  const onUp = (e: React.PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    e.currentTarget.releasePointerCapture(e.pointerId)
    const { moved, y, t, h } = start.current
    if (!moved) {
      // 손잡이를 누르기만 하면 한 단계씩 (전체에서는 기본으로)
      setSnap((s) => (s === 'full' ? 'peek' : SNAPS[SNAPS.indexOf(s) + 1]))
      return
    }
    const dy = y - e.clientY
    const v = dy / Math.max(1, performance.now() - t) // px/ms, 위로 +
    const cur = h + dy
    let next: SheetSnap
    if (Math.abs(v) > 0.6) {
      // 빠르게 튕기면 그 방향 다음 단계
      const i = SNAPS.indexOf(snap)
      next = SNAPS[Math.max(0, Math.min(2, i + (v > 0 ? 1 : -1)))]
    } else {
      next = SNAPS.reduce((a, s) => (Math.abs(snapHeight(s, vh, safe) - cur) < Math.abs(snapHeight(a, vh, safe) - cur) ? s : a), 'peek' as SheetSnap)
    }
    setDrag(null)
    setSnap(next)
  }

  return (
    <section className={`m-sheet ${snap} ${drag != null ? 'dragging' : ''}`} style={{ height }} aria-label="빌딩 바로가기와 목록">
      <div className="m-sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <span className="m-sheet-handle" />
        <div className="m-sheet-head">
          <strong>
            <StarIcon on size={16} /> 내 빌딩
          </strong>
          <button
            className="m-sheet-all"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setSnap(snap === 'full' ? 'peek' : 'full')}
            aria-expanded={snap === 'full'}
          >
            {snap === 'full' ? '접기' : '전체보기'}
            <span className={snap === 'full' ? 'chev-down' : undefined}>
              <ChevronRight size={16} />
            </span>
          </button>
        </div>
      </div>
      <div className="fav-scroll" role="list" aria-label="내 빌딩 바로가기">
        {favorites.map((id) => {
          const b = getBuilding(id)
          return (
            <button key={id} role="listitem" className="fav-round" onClick={() => go(id)} aria-label={`${b.name} 빌딩으로 이동`}>
              <BrandBadge b={b} size={48} />
              <span>{b.name}</span>
            </button>
          )
        })}
        <button className="fav-round add" onClick={() => setSnap('full')} aria-label="내 빌딩 추가">
          <span className="fav-round-plus">
            <PlusIcon size={22} />
          </span>
          <span>추가</span>
        </button>
      </div>
      {snap !== 'peek' && (
        <div className="m-sheet-body">
          <BuildingSections onGo={go} filter={snap === 'full'} />
        </div>
      )}
    </section>
  )
}
