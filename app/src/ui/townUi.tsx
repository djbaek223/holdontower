import { useEffect, useState, type ReactNode } from 'react'
import { getBuilding, type BuildingConfig, type BuildingId } from '../config/buildings'
import { floorText } from '../lib/floor'
import type { BuildingCount } from '../lib/townStats'

/** 모바일 배치 (화면 폭 760px 이하): 위 검색 전체 폭, 아래 슬라이드 패널 */
export const MOBILE_QUERY = '(max-width: 760px)'

export function useMedia(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches)
  useEffect(() => {
    const m = window.matchMedia?.(query)
    if (!m) return
    const on = () => setMatch(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}

/** 로고 배지에 쓰는 짧은 표기 (삼성 계열은 회사 구분이 되도록 뒤 두 글자) */
const MARK: Record<BuildingId, string> = {
  samsung: '전자',
  semco: '전기',
  samsungbio: '바이오',
  samsungcnt: '물산',
  skhynix: 'SK',
  sksquare: 'SQ',
  lges: 'LG',
  hyundai: 'H',
  kbfinancial: 'KB',
  celltrion: 'C',
}

/** 회사 색 동그라미 로고 */
export function BrandBadge({ b, size = 40 }: { b: BuildingConfig; size?: number }) {
  const mark = MARK[b.id]
  return (
    <span
      className="brand-badge"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        background: b.brand.color,
        color: b.brand.ink ?? '#fff',
        fontSize: size * (mark.length > 2 ? 0.27 : mark.length > 1 ? 0.33 : 0.42),
      }}
    >
      {mark}
    </span>
  )
}

/** 검색 결과·목록의 설명: "005930 · 입주민 8명 · 17층". 폭이 모자라면 항목 단위로 줄을 바꾼다 (중간에서 잘리지 않게) */
export function CountMeta({ id, c }: { id: BuildingId; c: BuildingCount | undefined }) {
  const parts = countMetaParts(id, c)
  return (
    <small className="count-meta">
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {p}
        </span>
      ))}
    </small>
  )
}

export function countMetaParts(id: BuildingId, c: BuildingCount | undefined) {
  const b = getBuilding(id)
  const parts = [b.code]
  if (c?.residents != null) parts.push(`입주민 ${c.residents.toLocaleString('ko-KR')}명`)
  if (c?.topFloor != null && c.residents) parts.push(floorText(c.topFloor, b).replace(/ \(.*\)$/, ''))
  return parts
}

/** 지금 접속 인원 표시 (0명이면 없음) */
export function OnlineChip({ n }: { n: number | undefined }) {
  if (!n) return null
  return (
    <span className="online-chip" aria-label={`지금 ${n}명 접속`}>
      <i />
      {n}명
    </span>
  )
}

// ---------- 아이콘 (Lucide 스타일: 24 격자, 2px 선, 둥근 끝) ----------

function Icon({ children, size = 20, fill }: { children: ReactNode; size?: number; fill?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}
export const SearchIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icon>
)
export const StarIcon = ({ on, size }: { on?: boolean; size?: number }) => (
  <Icon size={size} fill={on}>
    <path d="M12 2.8l2.84 5.75 6.35.92-4.6 4.48 1.09 6.32L12 17.29l-5.68 2.98 1.09-6.32-4.6-4.48 6.35-.92z" />
  </Icon>
)
export const PlusIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
)
export const MinusIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="M5 12h14" />
  </Icon>
)
export const CloseIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Icon>
)
export const ChevronRight = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="m9 18 6-6-6-6" />
  </Icon>
)
export const ArrowUp = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="m6 15 6-6 6 6" />
  </Icon>
)
export const ArrowDown = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
)
export const ListIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
  </Icon>
)
export const MapIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <path d="M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z" />
    <path d="M9 4v13.5M15 6.5V20" />
  </Icon>
)
export const ExpandIcon = ({ open, size }: { open: boolean; size?: number }) => (
  <Icon size={size}>
    {open ? <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /> : <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />}
  </Icon>
)
export const LocateIcon = (p: { size?: number }) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
    <path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" />
  </Icon>
)
