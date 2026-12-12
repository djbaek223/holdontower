import type { ReactNode } from 'react'

type Icon = 'lift' | 'exit'

/** 상단 이동 버튼 아이콘: 엘리베이터(위아래 화살표), 나가기(문과 화살표) */
function HeadIcon({ icon }: { icon: Icon }) {
  return (
    <svg className="head-btn-icon" viewBox="0 0 20 20" aria-hidden="true">
      {icon === 'lift' ? (
        <>
          <rect x="2.5" y="2.5" width="15" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M7 8.5 10 5.5 13 8.5M7 11.5 10 14.5 13 11.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <path d="M11 3H4.5v14H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M8.5 10h9M14.5 6.8 17.7 10l-3.2 3.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  )
}

/** 정보 칩과 구분되는 상단 이동 버튼 (진한 색 + 아이콘 + 눌리는 그림자) */
export function HeadButton({
  icon,
  tone,
  onClick,
  disabled,
  children,
}: {
  icon: Icon
  tone: 'lift' | 'out'
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button type="button" className={`head-btn ${tone}`} onClick={onClick} disabled={disabled}>
      <HeadIcon icon={icon} />
      <span>{children}</span>
    </button>
  )
}
