import { useEffect, useState } from 'react'
import type { BuildingConfig } from '../config/buildings'
import { api, type Residency } from '../lib/api'
import { calcFloor, floorNumber, floorText, parsePrice } from '../lib/floor'

type View = 'home' | 'price'

/**
 * 1층 안내 데스크 (안내원에게 말 걸기).
 *  - 입주 전: 평단가를 내면 층을 배정해 준다
 *  - 입주 후: 평단가 변경 (층이 달라지는 변경은 하루 1번)
 * 층은 평단가로만 정해진다 (평단가 = 층). 엘리베이터는 언제나 '내 층 ↔ 로비'만 오간다.
 */
export function DeskDialog({
  b,
  res,
  onResidency,
  onClose,
  onGoElevator,
}: {
  b: BuildingConfig
  res: Residency | null
  onResidency: (r: Residency) => void
  onClose: () => void
  onGoElevator: () => void
}) {
  const [view, setView] = useState<View>(res ? 'home' : 'price')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** 방금 배정·변경한 층 (안내 문구) */
  const [done, setDone] = useState<string | null>(null)

  const run = async (job: () => Promise<Residency>, message: (r: Residency) => string) => {
    setBusy(true)
    setError(null)
    try {
      const r = await job()
      onResidency(r)
      setDone(message(r))
      setView('home')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submitPrice = (price: number) =>
    run(
      () => api.enterWithPrice(b.id, price),
      (r) => (res ? `평단가를 바꿨어요. 지금 층은 ${floorText(r.floor, b)}이에요.` : `${floorText(r.floor, b)}으로 배정했어요. 엘리베이터를 타면 바로 올라가요.`),
    )

  const speech = done ?? (res ? `${floorText(res.floor, b)} 입주민이시군요! 무엇을 도와드릴까요?` : '어서 오세요! 평단가를 알려주시면 층을 배정해 드릴게요.')

  return (
    <div className="elevator-sheet desk-sheet" role="dialog" aria-label={`${b.name} 안내 데스크`}>
      <div className="desk-head">
        <p className="desk-speech">
          <strong>안내원</strong> {speech}
        </p>
        <button className="desk-close" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </div>

      {view === 'home' && res && (
        <div className="panel">
          <button className="primary big" onClick={onGoElevator}>
            엘리베이터로 가기 · {floorText(res.floor, b)}
          </button>
          <button className="ghost" onClick={() => setView('price')}>
            평단가 변경
          </button>
        </div>
      )}

      {view === 'price' && (
        <PriceForm
          b={b}
          resident={res}
          busy={busy}
          onSubmit={submitPrice}
          onCancel={res ? () => setView('home') : undefined}
        />
      )}

      {error && (
        <p className="error center" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** 평단가 입력 (첫 입주 또는 변경) */
function PriceForm({
  b,
  resident,
  busy,
  onSubmit,
  onCancel,
}: {
  b: BuildingConfig
  resident: Residency | null
  busy: boolean
  onSubmit: (price: number) => void
  onCancel?: () => void
}) {
  const [input, setInput] = useState('')
  const price = parsePrice(input)
  const valid = price !== null && price > 0 && price <= 1e11
  const preview = valid ? floorNumber(calcFloor(price, b), b) : null
  useEffect(() => setInput(''), [resident?.baseFloor])

  return (
    <form
      className="price-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && !busy) onSubmit(price)
      }}
    >
      <label htmlFor="price">내 {b.name} 평단가 (원)</label>
      <input
        id="price"
        inputMode="numeric"
        autoFocus
        autoComplete="off"
        placeholder="예: 170000 또는 17만"
        value={input}
        onChange={(e) => setInput(e.target.value)}
      />
      <p className="hint-line">
        {input && !valid ? '숫자로 입력해 주세요. 예: 170000 또는 17만' : preview ? `${floorText(preview, b)}으로 배정돼요` : `1층 = ${b.floorUnit.toLocaleString()}원`}
      </p>
      {resident && <p className="todo">평단가를 바꿔 층이 달라지는 건 하루 1번만 할 수 있어요.</p>}
      <button type="submit" className="primary" disabled={!valid || busy}>
        {busy ? '확인하는 중…' : resident ? '평단가 바꾸기' : '입주 등록'}
      </button>
      {onCancel && (
        <button type="button" className="ghost" onClick={onCancel}>
          돌아가기
        </button>
      )}
      <p className="notice">평단가는 자기 신고이며 다른 입주민에게는 층수만 보여요. 이 서비스는 투자 조언이 아닌 커뮤니티입니다.</p>
    </form>
  )
}
