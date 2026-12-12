import type { BuildingConfig } from '../config/buildings'
import type { LobbyBoard } from '../lib/api'

const label = (f: number, b: BuildingConfig) => (f > b.maxFloor ? '옥상' : `${f}층`)

/** 로비 현황판 자세히: 사람 많은 층 순서, 내 층 표시, 오늘 소식 수 */
export function StatusSheet({
  b,
  board,
  myFloor,
  error,
  onClose,
}: {
  b: BuildingConfig
  board: LobbyBoard | null
  myFloor: number | null
  error: string | null
  onClose: () => void
}) {
  const rows = board?.floors.slice(0, 12) ?? []
  const max = Math.max(1, ...rows.map((r) => r.residents))
  const mine = board && myFloor !== null ? board.floors.find((f) => f.floor === myFloor) : null
  return (
    <div className="elevator-sheet status-sheet" role="dialog" aria-label={`${b.name} 층 현황판`}>
      <div className="desk-head">
        <p className="desk-speech">
          <strong>층 현황판</strong>
          {board ? `${b.name}에 ${board.total}명이 입주해 있어요. 사람 많은 층 순서예요.` : error ? '현황판을 불러오지 못했어요.' : '불러오는 중…'}
        </p>
        <button className="desk-close" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </div>
      {mine && (
        <p className="status-mine">
          내 층 <strong>{label(mine.floor, b)}</strong> · 입주민 {mine.residents}명{mine.news ? ` · 오늘 소식 ${mine.news}개` : ''}
        </p>
      )}
      {rows.length > 0 && (
        <ol className="status-list">
          {rows.map((r) => (
            <li key={r.floor} className={r.floor === myFloor ? 'mine' : ''}>
              <span className="status-floor">{label(r.floor, b)}</span>
              <span className="status-bar">
                <span style={{ width: `${Math.max(6, (100 * r.residents) / max)}%` }} />
              </span>
              <span className="status-num">{r.residents}명</span>
              <span className="status-news">{r.news ? `소식 ${r.news}` : ''}</span>
            </li>
          ))}
        </ol>
      )}
      {board && rows.length === 0 && <p className="sub center">아직 입주민이 없어요. 첫 입주민이 되어 보세요!</p>}
      <p className="notice">입주민 수는 평단가로 배정된 층 기준이에요. 소식은 최근 24시간 동안 올라온 글 수예요.</p>
    </div>
  )
}
