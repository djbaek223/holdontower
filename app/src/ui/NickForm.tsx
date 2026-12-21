import { useRef, useState } from 'react'
import { api } from '../lib/api'
import { suggestUniqueNickname } from '../lib/nickname'

/**
 * 첫 화면 카드 조각 (GuestEntry·NicknameGate 가 같이 쓴다):
 * 제목 + 빌딩 그림, 별명 입력(사람 아이콘·그라데이션 테두리) + 별명 추천, 그라데이션 '마을로 들어가기' 버튼.
 */

export const APP_NAME = '존버 타운'

export function IntroTitle({ sub }: { sub: string }) {
  return (
    <div className="intro-head">
      <div>
        <h1>{APP_NAME}</h1>
        <p className="sub">{sub}</p>
      </div>
      <TownArt />
    </div>
  )
}

/** 별명 칸. 추천은 다른 사람이 쓰지 않는 주식 별명을 골라 넣는다 */
export function NickField({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid: boolean }) {
  const shown = useRef(new Set<string>())
  const [suggesting, setSuggesting] = useState(false)
  const suggest = async () => {
    setSuggesting(true)
    try {
      onChange(await suggestUniqueNickname((n) => api.nicknameAvailable(n), shown.current))
    } finally {
      setSuggesting(false)
    }
  }
  return (
    <div className="nick-field">
      <div className="nick-label">
        <label htmlFor="nick">별명</label>
        <span className="nick-hint" id="nick-hint">
          <InfoIcon />
          2~12자, 한글·영문·숫자
        </span>
      </div>
      <div className="nick-row">
        <div className={`nick-input ${invalid ? 'bad' : ''}`}>
          <PersonIcon />
          <input
            id="nick"
            autoFocus
            maxLength={12}
            autoComplete="off"
            aria-describedby="nick-hint"
            aria-invalid={invalid}
            placeholder="별명을 입력하세요"
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
          />
        </div>
        <button type="button" className="nick-suggest" onClick={suggest} disabled={suggesting}>
          <SparkleIcon />
          별명 추천
        </button>
      </div>
    </div>
  )
}

export function EnterButton({ busy, disabled }: { busy: boolean; disabled: boolean }) {
  return (
    <button type="submit" className="intro-enter" disabled={disabled}>
      <BuildingIcon />
      <span>{busy ? '들어가는 중…' : '마을로 들어가기'}</span>
      <ArrowIcon />
    </button>
  )
}

// ---------- 아이콘 ----------

const PersonIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c1.5-3.6 4.4-5.4 8-5.4s6.5 1.8 8 5.4" />
  </svg>
)
const InfoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
    <circle cx="10" cy="10" r="8.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <path d="M10 8.6v5.2M10 5.8v.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)
const SparkleIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M10 2.5c.5 4.3 2.6 6.4 7 7-4.4.6-6.5 2.7-7 7-.5-4.3-2.6-6.4-7-7 4.4-.6 6.5-2.7 7-7z" />
    <path d="M18.5 13c.25 2 1.2 3 3.2 3.2-2 .3-2.95 1.2-3.2 3.3-.3-2.1-1.2-3-3.2-3.3 2-.2 2.9-1.2 3.2-3.2z" />
    <path d="M18 2.5c.15 1.2.75 1.8 1.9 1.9-1.15.2-1.75.8-1.9 1.9-.2-1.1-.8-1.7-1.9-1.9 1.1-.1 1.7-.7 1.9-1.9z" />
  </svg>
)
const BuildingIcon = () => (
  <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="3" y="10" width="8" height="15" rx="1" fill="#dbeafe" />
    <rect x="11" y="3" width="13" height="22" rx="1" fill="#eef2ff" />
    <g fill="#818cf8">
      <rect x="5" y="13" width="2" height="2" />
      <rect x="5" y="17" width="2" height="2" />
      <rect x="14" y="6" width="2.2" height="2.2" />
      <rect x="19" y="6" width="2.2" height="2.2" />
      <rect x="14" y="11" width="2.2" height="2.2" />
      <rect x="19" y="11" width="2.2" height="2.2" />
      <rect x="14" y="16" width="2.2" height="2.2" />
      <rect x="19" y="16" width="2.2" height="2.2" />
      <rect x="16" y="21" width="3" height="4" />
    </g>
  </svg>
)
const ArrowIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
)

/** 카드 오른쪽 위 작은 마을 그림 (잔디 위 파란 빌딩 셋과 나무 둘) */
function TownArt() {
  const windows = (x: number, y: number, cols: number, rows: number, w = 3, g = 2.2) =>
    Array.from({ length: cols * rows }, (_, i) => (
      <rect key={`${x}-${i}`} x={x + (i % cols) * (w + g)} y={y + Math.floor(i / cols) * (w + g)} width={w} height={w} rx={0.4} />
    ))
  return (
    <svg className="intro-art" width="96" height="74" viewBox="0 0 96 74" aria-hidden="true">
      <defs>
        <linearGradient id="ia-glass" x1="0" x2="1">
          <stop offset="0" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
        <linearGradient id="ia-side" x1="0" x2="1">
          <stop offset="0" stopColor="#2563eb" />
          <stop offset="1" stopColor="#1d4ed8" />
        </linearGradient>
      </defs>
      <ellipse cx="48" cy="64" rx="44" ry="8.5" fill="#4ade80" />
      <ellipse cx="48" cy="62" rx="42" ry="7" fill="#86efac" />
      {/* 뒤 큰 빌딩 */}
      <rect x="36" y="10" width="20" height="50" fill="url(#ia-glass)" />
      <rect x="56" y="13" width="7" height="47" fill="url(#ia-side)" />
      <polygon points="36,10 43,6 63,9 56,13" fill="#bfdbfe" />
      <g fill="#eff6ff" opacity="0.9">{windows(39, 15, 3, 8)}</g>
      {/* 왼쪽 빌딩 */}
      <rect x="20" y="28" width="16" height="33" fill="url(#ia-glass)" />
      <polygon points="20,28 26,24 42,27 36,28" fill="#bfdbfe" />
      <g fill="#eff6ff" opacity="0.9">{windows(22.5, 32, 3, 5, 2.6, 2)}</g>
      {/* 오른쪽 빌딩 */}
      <rect x="62" y="32" width="14" height="29" fill="url(#ia-glass)" />
      <rect x="76" y="34" width="5" height="27" fill="url(#ia-side)" />
      <polygon points="62,32 67,29 81,31 76,34" fill="#bfdbfe" />
      <g fill="#eff6ff" opacity="0.9">{windows(64.5, 36, 2, 5, 2.8, 2.6)}</g>
      {/* 나무 */}
      <rect x="9.5" y="54" width="2.2" height="8" fill="#92400e" />
      <ellipse cx="10.6" cy="49" rx="6" ry="8" fill="#16a34a" />
      <rect x="85" y="55" width="2.2" height="7" fill="#92400e" />
      <ellipse cx="86" cy="50.5" rx="5.5" ry="7.5" fill="#22c55e" />
    </svg>
  )
}
