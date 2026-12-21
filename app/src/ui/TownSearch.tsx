import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { getBuilding, type BuildingId } from '../config/buildings'
import { searchBuildings } from '../lib/buildingSearch'
import { popularBuildings, useTownStats } from '../lib/townStats'
import { quickMove } from '../scene/quickMove'
import { useApp } from '../store'
import { BrandBadge, OnlineChip, SearchIcon, StarIcon, CloseIcon, countMeta } from './townUi'

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/**
 * 빌딩 검색 (PC: 위 가운데, 모바일: 위 전체 폭).
 * 종목명·코드·초성으로 찾고, 고르면 그 빌딩 입구로 곧바로 옮긴다.
 * 검색어가 비어 있으면 내 빌딩과 인기 빌딩을 먼저 보여 준다. ⌘K / Ctrl+K / '/' 로 바로 입력.
 */
export function TownSearch({ showShortcut }: { showShortcut: boolean }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()
  const counts = useTownStats((s) => s.counts)
  const favorites = useApp((s) => s.favorites) ?? []
  const toggleFavorite = useApp((s) => s.toggleFavorite)

  const items: { id: BuildingId; group?: string }[] = useMemo(() => {
    if (q.trim()) return searchBuildings(q).map((h) => ({ id: h.building.id }))
    const fav = favorites.slice(0, 4)
    const pop = popularBuildings(counts).filter((id) => !fav.includes(id)).slice(0, 5)
    return [...fav.map((id, i) => ({ id, group: i === 0 ? '내 빌딩' : undefined })), ...pop.map((id, i) => ({ id, group: i === 0 ? '인기 빌딩' : undefined }))]
  }, [q, favorites, counts])

  useEffect(() => setActive(0), [q])

  // ⌘K · Ctrl+K · '/' 로 검색창에
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) {
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const choose = (id: BuildingId) => {
    quickMove(id)
    setQ('')
    setOpen(false)
    input.current?.blur() // 모바일 키보드 닫기
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(items.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const it = items[active]
      if (it) choose(it.id)
    } else if (e.key === 'Escape') {
      setQ('')
      input.current?.blur()
    }
  }

  const showList = open && (items.length > 0 || !!q.trim())

  return (
    <div className={`town-search ${showList ? 'open' : ''}`}>
      <label className="town-search-box">
        <SearchIcon size={20} />
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
          placeholder="어떤 빌딩으로 갈까요?"
          aria-label="빌딩 검색"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && items[active] ? `${listId}-${items[active].id}` : undefined}
          enterKeyHint="go"
          autoComplete="off"
          spellCheck={false}
        />
        {q ? (
          <button
            type="button"
            className="town-search-clear"
            aria-label="검색어 지우기"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQ('')
              input.current?.focus()
            }}
          >
            <CloseIcon size={16} />
          </button>
        ) : (
          showShortcut && <kbd className="town-search-kbd">{IS_MAC ? '⌘K' : 'Ctrl K'}</kbd>
        )}
      </label>
      {showList && (
        <ul className="town-search-list" id={listId} role="listbox" aria-label="검색 결과">
          {items.length === 0 && <li className="town-search-empty">‘{q.trim()}’에 맞는 빌딩이 없어요</li>}
          {items.map((it, i) => {
            const b = getBuilding(it.id)
            const fav = favorites.includes(it.id)
            return (
              <li key={it.id} role="presentation">
                {it.group && <p className="town-search-group">{it.group}</p>}
                <div
                  id={`${listId}-${it.id}`}
                  role="option"
                  aria-selected={i === active}
                  className={`town-search-item ${i === active ? 'active' : ''}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(it.id)}
                >
                  <BrandBadge b={b} size={40} />
                  <span className="town-search-text">
                    <strong>{b.name}</strong>
                    <small>{countMeta(it.id, counts[it.id])}</small>
                  </span>
                  <OnlineChip n={counts[it.id]?.online} />
                  <button
                    type="button"
                    className={`star-btn ${fav ? 'on' : ''}`}
                    aria-pressed={fav}
                    aria-label={fav ? `${b.name} 내 빌딩에서 빼기` : `${b.name} 내 빌딩에 추가`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleFavorite(it.id)
                    }}
                  >
                    <StarIcon on={fav} size={18} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
