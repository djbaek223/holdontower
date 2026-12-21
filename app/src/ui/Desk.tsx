import { useEffect, useRef, useState } from 'react'
import type { BuildingConfig } from '../config/buildings'
import { api, type Residency } from '../lib/api'
import { calcFloor, floorNumber, floorText, parsePrice } from '../lib/floor'
import { mergedNote, priceVsQuote } from '../lib/priceContext'
import { useReleaseFocus } from '../lib/keyboardInset'
import { kstTime, QUOTE_DELAY_NOTE, useQuote, won } from '../lib/quote'

type View = 'home' | 'price' | 'leave'

/**
 * 1층 안내 데스크 (안내원에게 말 걸기).
 *  - 입주 전: 평단가를 내면 층을 배정해 준다
 *  - 입주 후: 평단가 변경 (층이 달라지는 변경은 하루 1번), 평단가 삭제 (= 퇴거)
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
  onResidency: (r: Residency | null) => void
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

  const leave = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.leaveBuilding(b.id)
      onResidency(null)
      setDone('평단가를 지웠어요. 다시 입주하시려면 평단가를 알려 주세요.')
      setView('price')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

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
          <button className="ghost danger-text" onClick={() => setView('leave')}>
            평단가 삭제
          </button>
        </div>
      )}

      {view === 'leave' && res && (
        <div className="panel leave-desk">
          <p className="sub">
            평단가를 지우면 {b.name} 빌딩에서 퇴거해요. {floorText(res.floor, b)} 라운지에 들어갈 수 없고, 다시 입주하려면 평단가를 새로 입력해야 해요. 올린 소식은 그대로 남아요.
          </p>
          <p className="todo">다시 입주할 때 층이 달라지면 평단가 변경처럼 하루 1번으로 쳐요.</p>
          <button className="primary danger" onClick={leave} disabled={busy}>
            {busy ? '지우는 중…' : '평단가 지우기'}
          </button>
          <button className="ghost" onClick={() => setView('home')} disabled={busy}>
            돌아가기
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
  const formRef = useRef<HTMLFormElement>(null)
  useReleaseFocus(formRef)
  const price = parsePrice(input)
  const valid = price !== null && price > 0 && price <= 1e11
  const preview = valid ? floorNumber(calcFloor(price, b), b) : null
  useEffect(() => setInput(''), [resident?.baseFloor])
  // 내 평단가가 어디쯤인지 감이 오도록 현재가를 함께 보여 준다
  const { quote } = useQuote(b.ticker, 60_000)
  const current = quote?.price ?? null
  const currentFloor = current ? floorNumber(calcFloor(current, b), b) : null
  const vs = valid && current ? priceVsQuote(price, current) : null

  return (
    <form
      ref={formRef}
      className="price-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && !busy) onSubmit(price)
      }}
    >
      {current && currentFloor && (
        <div className="quote-ref" aria-label="현재가">
          <span className="qr-label">현재가</span>
          <b>{won(current)}</b>
          <span className="qr-floor">≈ {currentFloor > b.maxFloor ? '옥상' : `${currentFloor}층`}</span>
          <span className="qr-time">{quote!.demo ? '예시 데이터 · 실제 시세 아님' : `${kstTime(quote!.time)} 기준 · ${QUOTE_DELAY_NOTE} · Yahoo Finance`}</span>
        </div>
      )}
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
      {input && !valid ? (
        <p className="price-bad" role="alert">
          숫자로 입력해 주세요. 예: 170000 또는 17만
        </p>
      ) : valid ? (
        <p className="price-ok">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <circle cx="9" cy="9" r="9" fill="#2f9e5b" />
            <path d="M5 9.2 7.8 12 13 6.6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {price.toLocaleString('ko-KR')}원으로 인식했어요
          {vs && <span className={`vs ${vs.level}`}>{vs.text}</span>}
        </p>
      ) : (
        <p className="price-info">
          1층 = {b.floorUnit.toLocaleString('ko-KR')}원이에요
          {b.floorStep > 1 ? ` · ${b.mergedFloorMax}층 위로는 ${b.floorStep}층씩 묶어요` : ''}
        </p>
      )}
      {preview && (
        <p className="floor-preview">
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" fill="currentColor">
            <rect x="3" y="9" width="9" height="17" rx="1" />
            <rect x="13" y="2" width="12" height="24" rx="1" />
            <g fill="#fbeedb">
              <rect x="5.5" y="12" width="2" height="2" /><rect x="5.5" y="16" width="2" height="2" /><rect x="5.5" y="20" width="2" height="2" />
              <rect x="16" y="6" width="2" height="2" /><rect x="20" y="6" width="2" height="2" /><rect x="16" y="10" width="2" height="2" /><rect x="20" y="10" width="2" height="2" />
              <rect x="16" y="14" width="2" height="2" /><rect x="20" y="14" width="2" height="2" /><rect x="17.5" y="20" width="3" height="6" />
            </g>
          </svg>
          {resident && preview !== resident.floor ? `${floorText(preview, b)}으로 이동 예정` : `${floorText(preview, b)} 배정 예정`}
        </p>
      )}
      {preview === 1 && b.mergedFloorMax > 1 && <p className="merged-note">{mergedNote(b.mergedFloorMax)}</p>}
      <p className="price-info">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7v4.2M8 4.6v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        다른 입주민에게는 층별 인원수만 보여요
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
      <p className="fine-print">평단가는 자기 신고예요. 이 서비스는 투자 조언이 아닌 커뮤니티입니다.</p>
    </form>
  )
}
