import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, type MyActivity, type MyPost, type MyPrice } from '../lib/api'
import { BUILDINGS, type BuildingConfig, type BuildingId } from '../config/buildings'
import { floorText } from '../lib/floor'
import { NICK_RE } from '../lib/nickname'
import { contactLink, movesBanner, returnRate } from '../lib/profile'
import { QUOTE_DELAY_NOTE } from '../lib/quote'
import { useTownQuotes, useTownQuotesPolling } from '../lib/townQuotes'
import { useMyLook, type Look } from '../scene/Player'
import { useApp } from '../store'
import { EditPost } from './NewsPanel'
import { BrandBadge, ChevronRight, CloseIcon, StarIcon } from './townUi'

/** 문의하기·정식 개인정보 처리방침 주소 (배포 환경 변수로 정한다. 없으면 그 줄을 숨기거나 앱 안 요약만 보여 준다) */
const CONTACT_URL = (import.meta.env.VITE_CONTACT_URL as string | undefined) || ''
const PRIVACY_URL = (import.meta.env.VITE_PRIVACY_URL as string | undefined) || ''

type View = 'home' | 'posts' | 'settings' | 'guide' | 'privacy' | 'leave' | 'edit'

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`
const shortFloor = (floor: number, b: BuildingConfig) => floorText(floor, b).replace(/ \(.*\)$/, '')

/**
 * 내 정보 = 개인 활동 대시보드.
 *  - 머리: 캐릭터 얼굴, 별명, 프로필 편집(별명 바꾸기)
 *  - 활동 요약(입주 빌딩·올린 소식·받은 반응), 오늘 평단가 변경 횟수
 *  - 내 평단가: 평단가·현재가·내 평단가 대비 수익률, 내 층으로 바로 가기
 *  - 내가 쓴 소식(수정·삭제), 설정(이름표·내 빌딩·차단), 이용 안내, 개인정보 처리 안내, 문의하기
 *  - 계정 탈퇴는 아래 회색 글씨 링크 → 지워지는 내용과 대안을 보여 주고, 확인 체크 뒤에만 탈퇴
 * 모두 본인에게만 보인다. 다른 사람에게는 평단가·수익률이 어디에도 나가지 않는다.
 */
export function MyInfo({ onClose }: { onClose: () => void }) {
  useTownQuotesPolling()
  const nickname = useApp((s) => s.nickname) ?? ''
  const status = useApp((s) => s.status)
  const contact = contactLink(CONTACT_URL)
  /** 메일 앱을 열고, 메일 앱이 없는 PC 를 위해 주소도 복사해 둔다 */
  const sendContactMail = () => {
    const link = contactLink(CONTACT_URL, { nickname, agent: navigator.userAgent.slice(0, 160) })
    if (!link) return
    window.location.href = link.href
    const fallback = () => setNotice(`메일 앱이 열리지 않으면 ${link.address} 로 보내 주세요`)
    if (!navigator.clipboard) return fallback()
    navigator.clipboard.writeText(link.address).then(
      () => setNotice(`메일 앱이 열리지 않으면 복사된 주소(${link.address})로 보내 주세요`),
      fallback,
    )
  }
  const [notice, setNotice] = useState<string | null>(null)
  const look = useMyLook()
  const [view, setView] = useState<View>('home')
  const [prices, setPrices] = useState<MyPrice[] | null>(null)
  const [activity, setActivity] = useState<MyActivity | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api.myPrices().then(setPrices).catch((e) => setError((e as Error).message))
    // 0015 실행 전 서버에서는 활동 숫자가 없다 (그때는 줄을 숨긴다)
    api.myActivity().then(setActivity).catch(() => setActivity(null))
  }, [])
  useEffect(() => load(), [load])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (view === 'home') onClose()
      else setView('home')
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose, view])

  // 설정에 있는 빌딩 순서대로, 없어진 빌딩 기록은 뺀다
  const rows = useMemo(
    () => (prices ? BUILDINGS.flatMap((b) => (prices.find((x) => x.buildingId === b.id) ? [{ b, p: prices.find((x) => x.buildingId === b.id)! }] : [])) : null),
    [prices],
  )

  const go = (id: BuildingId, floor: number) => {
    onClose()
    const st = useApp.getState()
    st.enter(id)
    useApp.setState({ atFloor: floor, lobbyFrom: 'elevator' })
  }

  const titles: Record<Exclude<View, 'home'>, string> = {
    posts: '내가 쓴 소식',
    settings: '설정',
    guide: '이용 안내',
    privacy: '개인정보 처리 안내',
    leave: '계정 탈퇴',
    edit: '프로필 편집',
  }

  return (
    <div className="confirm pf-backdrop" role="dialog" aria-modal="true" aria-label={view === 'home' ? '내 정보' : titles[view]} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pf-card">
        {view === 'home' ? (
          <>
            {/* 키가 큰 화면에서는 위(프로필·활동·변경 배너)를 고정하고 "내 평단가"부터 스크롤 */}
            <div className="pf-body">
              <div className="pf-top">
              <header className="pf-head">
                <Avatar look={look} />
                <h2>{nickname}</h2>
                <button className="pf-edit" onClick={() => setView('edit')}>
                  <PencilIcon /> 프로필 편집
                </button>
              </header>
              {status.restricted_until && (
                <p className="error">신고 처리로 {new Date(status.restricted_until).toLocaleString('ko-KR')}까지 글쓰기와 라운지 입장이 제한돼요.</p>
              )}
              {activity && <ActivityCards a={activity} />}
              {prices && <MovesBanner prices={prices} />}
              </div>
              <div className="pf-scroll pf-under">
              <PriceSection rows={rows} onGo={go} />
              <nav className="pf-menu" aria-label="내 정보 메뉴">
                <MenuRow icon={<ChatIcon />} title="내가 쓴 소식" sub="빌딩별로 내가 올린 소식을 보고, 수정·삭제할 수 있어요." onClick={() => setView('posts')} />
              </nav>
              <nav className="pf-menu" aria-label="설정과 안내">
                <MenuRow icon={<GearIcon />} title="설정" sub="이름표 표시, 내 빌딩(즐겨찾기), 차단한 이웃" onClick={() => setView('settings')} />
                <MenuRow icon={<DocIcon />} title="이용 안내" onClick={() => setView('guide')} />
                <MenuRow icon={<ShieldIcon />} title="개인정보 처리 안내" onClick={() => setView('privacy')} />
                {contact && (
                  <MenuRow
                    icon={<HelpIcon />}
                    title="문의하기"
                    sub={contact.kind === 'mail' ? `메일로 보내기 · ${contact.address}` : undefined}
                    onClick={contact.kind === 'mail' ? sendContactMail : undefined}
                    href={contact.kind === 'web' ? contact.href : undefined}
                  />
                )}
              </nav>
              {notice && (
                <p className="pf-notice" role="status">
                  {notice}
                </p>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              </div>
            </div>
            <footer className="pf-foot">
              <button className="pf-close" onClick={onClose}>
                닫기
              </button>
              <span className="pf-sep" aria-hidden="true" />
              <button className="pf-leave-link" onClick={() => setView('leave')}>
                계정 탈퇴
              </button>
            </footer>
          </>
        ) : (
          <>
            <header className="pf-subhead">
              <button className="pf-back" onClick={() => setView('home')} aria-label="뒤로">
                <ChevronRight />
              </button>
              <h2>{titles[view]}</h2>
              <button className="pf-x" onClick={onClose} aria-label="닫기">
                <CloseIcon />
              </button>
            </header>
            <div className="pf-scroll">
              {view === 'posts' && <MyPosts />}
              {view === 'settings' && <Settings />}
              {view === 'guide' && <Guide />}
              {view === 'privacy' && <Privacy />}
              {view === 'edit' && <EditProfile onDone={() => setView('home')} />}
              {view === 'leave' && <Leave rows={rows ?? []} activity={activity} onChanged={load} onCancel={() => setView('home')} onSettings={() => setView('settings')} />}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 머리·요약

/** 마을 캐릭터와 같은 색(셔츠·머리·모자)으로 그린 작은 얼굴 */
function Avatar({ look, size = 72 }: { look: Look; size?: number }) {
  const skin = '#f3c9a0'
  return (
    <span className="pf-avatar" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 16 16" width={size * 0.78} height={size * 0.78} shapeRendering="crispEdges">
        <rect x="3" y="13" width="10" height="3" fill={look.shirt} />
        <rect x="7" y="12" width="2" height="1" fill={skin} />
        <rect x="4" y="5" width="8" height="7" fill={skin} />
        <rect x="4" y="3" width="8" height="3" fill={look.cap ?? look.hair} />
        <rect x="3" y="4" width="1" height="5" fill={look.hair} />
        <rect x="12" y="4" width="1" height="5" fill={look.hair} />
        {look.cap && <rect x="3" y="5" width="11" height="1" fill={look.cap} />}
        <rect x="6" y="8" width="1" height="1" fill="#2a2520" />
        <rect x="9" y="8" width="1" height="1" fill="#2a2520" />
        <rect x="7" y="10" width="2" height="1" fill="#c9826b" />
      </svg>
    </span>
  )
}

function ActivityCards({ a }: { a: MyActivity }) {
  const n = (x: number) => Number(x).toLocaleString('ko-KR')
  return (
    <div className="pf-stats">
      <div>
        <BuildingIcon />
        <span>
          입주 빌딩<b>{n(a.buildings)}곳</b>
        </span>
      </div>
      <div>
        <DocIcon />
        <span>
          올린 소식<b>{n(a.posts)}개</b>
        </span>
      </div>
      <div>
        <HeartIcon />
        <span>
          받은 반응<b>{n(a.reactions)}개</b>
        </span>
      </div>
    </div>
  )
}

function MovesBanner({ prices }: { prices: MyPrice[] }) {
  const m = movesBanner(prices)
  const [tip, setTip] = useState(false)
  if (!m) return null
  return (
    <div className={`pf-moves ${m.left === 0 ? 'none' : ''}`}>
      <BarsIcon />
      <span>{m.text}</span>
      <button className="pf-info" aria-label="평단가 변경 규칙" aria-expanded={tip} onClick={() => setTip((v) => !v)}>
        i
      </button>
      {tip && <p className="pf-tip">층이 바뀌는 평단가 변경과 엘리베이터 층 이동은 빌딩마다 하루 1번이에요 (한국 시간 자정에 다시 생겨요). 같은 층 안에서 바꾸는 건 언제든 돼요.</p>}
    </div>
  )
}

// ---------------------------------------------------------------- 내 평단가

const SHOWN = 3

function PriceSection({ rows, onGo }: { rows: { b: BuildingConfig; p: MyPrice }[] | null; onGo: (id: BuildingId, floor: number) => void }) {
  const [all, setAll] = useState(false)
  const prices = useTownQuotes((s) => s.prices)
  const demo = useTownQuotes((s) => s.demo)
  if (rows === null) return <p className="sub">불러오는 중…</p>
  const shown = all ? rows : rows.slice(0, SHOWN)
  return (
    <section className="pf-prices">
      <div className="pf-sec-head">
        <h3>내 평단가 ({rows.length}곳)</h3>
        {rows.length > SHOWN && (
          <button className="pf-more" onClick={() => setAll((v) => !v)}>
            {all ? '접기' : '전체보기'} <ChevronRight size={16} />
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="pf-empty">아직 입주한 빌딩이 없어요. 빌딩 로비 안내 데스크에서 평단가를 입력하면 입주할 수 있어요.</p>
      ) : (
        <ul>
          {shown.map(({ b, p }) => {
            const cur = prices[b.id]
            const r = cur ? returnRate(p.avgPrice, cur) : null
            return (
              <li key={b.id} className="pf-row">
                <BrandBadge b={b} size={40} />
                <span className="pf-name">
                  <b>{b.name}</b>
                  <small>
                    {shortFloor(p.floor, b)}
                    {p.floor !== p.baseFloor && ` · 평단가 기준 ${shortFloor(p.baseFloor, b)}`}
                  </small>
                </span>
                <span className="pf-val">
                  <b>{won(p.avgPrice)}</b>
                  {cur ? <small>(현재가 {won(cur)})</small> : <small>현재가 확인 중</small>}
                </span>
                {r ? (
                  <span className={`pf-rate ${r.level}`} aria-label={`내 평단가 대비 수익률 ${r.text}`}>
                    <i>{r.mark}</i>
                    {r.text}
                  </span>
                ) : (
                  <span className="pf-rate none" />
                )}
                <button className="pf-go" onClick={() => onGo(b.id, p.floor)} aria-label={`${b.name} ${shortFloor(p.floor, b)}로 가기`}>
                  가기
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {rows.length > 0 && (
        <p className="pf-note">
          수익률 = 내 평단가 대비 현재가 · {demo ? '예시 시세 (개발 서버)' : `${QUOTE_DELAY_NOTE} · Yahoo Finance`} · 나에게만 보여요
        </p>
      )}
    </section>
  )
}

function MenuRow({ icon, title, sub, onClick, href }: { icon: ReactNode; title: string; sub?: string; onClick?: () => void; href?: string }) {
  const inner = (
    <>
      <span className="pf-menu-icon">{icon}</span>
      <span className="pf-menu-text">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      <ChevronRight size={18} />
    </>
  )
  return href ? (
    <a className="pf-menu-row" href={href} target="_blank" rel="noopener noreferrer">
      {inner}
    </a>
  ) : (
    <button className="pf-menu-row" onClick={onClick}>
      {inner}
    </button>
  )
}

// ---------------------------------------------------------------- 내가 쓴 소식

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`
  return `${Math.floor(s / 86400)}일 전`
}

function MyPosts() {
  const [posts, setPosts] = useState<MyPost[] | null>(null)
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [deleting, setDeleting] = useState<number | null>(null)
  const load = useCallback(() => {
    api
      .listMyPosts()
      .then(setPosts)
      .catch((e) => setNotice({ text: (e as Error).message, ok: false }))
  }, [])
  useEffect(() => load(), [load])
  const notify = (text: string, ok = false) => setNotice({ text, ok })

  if (posts === null) return notice ? <p className="error">{notice.text}</p> : <p className="sub">불러오는 중…</p>
  if (posts.length === 0) return <p className="pf-empty">아직 올린 소식이 없어요. 라운지의 빌딩 소식 게시판에서 첫 소식을 올려 보세요.</p>
  const groups = BUILDINGS.map((b) => ({ b, list: posts.filter((p) => p.buildingId === b.id) })).filter((g) => g.list.length)
  return (
    <div className="pf-posts">
      {notice && <p className={notice.ok ? 'done' : 'error'}>{notice.text}</p>}
      {groups.map(({ b, list }) => (
        <section key={b.id}>
          <h3 className="pf-post-group">
            <BrandBadge b={b} size={24} /> {b.name} <small>{list.length}개</small>
          </h3>
          <ul>
            {list.map((p) => (
              <li key={p.id} className="pf-post">
                <div className="pf-post-meta">
                  <span>{floorText(p.floor, b).replace(/ \(.*\)$/, '')}에서 · {ago(p.created_at)}</span>
                  {p.edited_at && <span>· 수정됨</span>}
                  {p.status === 'hidden' && <span className="pf-hidden">신고로 숨겨짐</span>}
                </div>
                {editing === p.id ? (
                  <EditPost
                    post={p}
                    notify={notify}
                    onCancel={() => setEditing(null)}
                    onSave={async (body, url) => {
                      await api.editMyPost(p.id, body, url)
                      setEditing(null)
                      notify('글을 고쳤어요.', true)
                      load()
                    }}
                  />
                ) : (
                  <p className="pf-post-body">{p.body}</p>
                )}
                <div className="pf-post-foot">
                  <span>
                    반응 {p.reactions} · 댓글 {p.comments}
                  </span>
                  {deleting === p.id ? (
                    <span className="post-menu">
                      <span className="muted">반응·댓글도 함께 지워져요.</span>
                      <button
                        className="chip-btn danger"
                        onClick={async () => {
                          setDeleting(null)
                          try {
                            await api.deleteMyPost(p.id)
                            notify('글을 지웠어요.', true)
                            load()
                          } catch (e) {
                            notify((e as Error).message)
                          }
                        }}
                      >
                        지우기
                      </button>
                      <button className="link tiny" onClick={() => setDeleting(null)}>
                        취소
                      </button>
                    </span>
                  ) : (
                    editing !== p.id && (
                      <span className="post-menu">
                        {p.status === 'visible' && (
                          <button className="chip-btn" onClick={() => setEditing(p.id)}>
                            수정
                          </button>
                        )}
                        <button className="chip-btn danger" onClick={() => setDeleting(p.id)}>
                          삭제
                        </button>
                      </span>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- 설정

function Settings() {
  const showLabels = useApp((s) => s.showLabels)
  const setShowLabels = useApp((s) => s.setShowLabels)
  const favorites = useApp((s) => s.favorites) ?? []
  const toggleFavorite = useApp((s) => s.toggleFavorite)
  const status = useApp((s) => s.status)
  const setStatus = useApp((s) => s.setStatus)
  const [blocks, setBlocks] = useState<{ id: string; nickname: string }[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    api.myBlocks().then(setBlocks).catch((e) => setError((e as Error).message))
  }, [])
  const unblock = async (id: string) => {
    try {
      await api.unblock(id)
      setBlocks((b) => (b ?? []).filter((x) => x.id !== id))
      setStatus({ ...status, blocked: status.blocked.filter((x) => x !== id) })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  return (
    <div className="pf-settings">
      <section>
        <label className="pf-switch">
          <span>
            <b>빌딩 이름표 보이기</b>
            <small>마을 빌딩 위의 기업명·등락률</small>
          </span>
          <input type="checkbox" role="switch" checked={showLabels} onChange={(e) => setShowLabels(e.target.checked)} />
        </label>
      </section>
      <section>
        <h3>내 빌딩 (즐겨찾기)</h3>
        <p className="pf-hint">★ 표시한 빌딩이 마을 아래 바로가기에 나와요.</p>
        <ul className="pf-favs">
          {BUILDINGS.map((b) => {
            const on = favorites.includes(b.id)
            return (
              <li key={b.id}>
                <BrandBadge b={b} size={28} />
                <span className="pf-fav-name">{b.name}</span>
                <button className={`pf-star ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`${b.name} 내 빌딩 ${on ? '빼기' : '추가'}`} onClick={() => toggleFavorite(b.id)}>
                  <StarIcon on={on} size={20} />
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      <section id="pf-blocks">
        <h3>차단한 이웃</h3>
        {blocks === null ? (
          <p className="sub">불러오는 중…</p>
        ) : blocks.length === 0 ? (
          <p className="pf-hint">차단한 이웃이 없어요. 라운지의 ‘이웃’ 목록이나 소식·댓글의 ‘차단’으로 차단할 수 있어요.</p>
        ) : (
          <ul className="block-list">
            {blocks.map((b) => (
              <li key={b.id}>
                {b.nickname}
                <button className="link tiny" onClick={() => unblock(b.id)}>
                  차단 해제
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- 안내

function Guide() {
  return (
    <div className="pf-doc">
      <h3>존버시티는</h3>
      <p>종목마다 빌딩이 있고, 내가 입력한 평단가가 그 빌딩에서의 내 층이 돼요. 비슷한 가격에 산 이웃끼리 같은 층에서 이야기해요.</p>
      <h3>층 정하기</h3>
      <ul>
        <li>빌딩 로비 안내 데스크에서 평단가를 입력하면 층이 정해져요.</li>
        <li>낮은 층은 입주민이 흩어지지 않도록 1층 라운지 하나로 합쳐요.</li>
        <li>층이 바뀌는 평단가 변경과 엘리베이터 층 이동은 빌딩마다 하루 1번이에요.</li>
      </ul>
      <h3>이야기 나누기</h3>
      <ul>
        <li>대화는 층 라운지에서만 할 수 있어요. 남긴 말은 30분 동안 그 층에 남아요.</li>
        <li>빌딩 소식 게시판은 그 빌딩의 모든 층 입주민이 함께 봐요. 내 글은 수정·삭제할 수 있어요.</li>
      </ul>
      <h3>지켜 주세요</h3>
      <ul>
        <li>매수·매도 권유, 수익 보장, 리딩방 유도는 금지예요.</li>
        <li>정확한 평단가, 전화번호·계좌번호 같은 개인정보는 올릴 수 없어요.</li>
        <li>불편한 이웃은 차단하고, 문제가 되는 글은 신고해 주세요.</li>
      </ul>
      <p className="pf-hint">이 서비스는 투자 조언이 아닌 커뮤니티예요. 주가는 {QUOTE_DELAY_NOTE}이며 Yahoo Finance 에서 받아요.</p>
    </div>
  )
}

function Privacy() {
  return (
    <div className="pf-doc">
      <p className="pf-hint">존버시티가 어떤 정보를 쓰고 언제 지우는지 요약했어요.</p>
      <h3>저장하는 정보</h3>
      <ul>
        <li>로그인 계정과 별명</li>
        <li>빌딩별 평단가와 층</li>
        <li>올린 소식·댓글·반응, 신고·차단 기록</li>
        <li>서비스 개선용 숫자 (처음 층에 도착하기까지 걸린 시간 등). 대화 내용은 저장하지 않아요.</li>
      </ul>
      <h3>다른 사람에게 보이는 것</h3>
      <ul>
        <li>별명, 캐릭터, 내가 올린 소식·댓글, 소식을 올린 층</li>
        <li>평단가와 수익률은 나에게만 보여요. 다른 사람에게는 층별 인원수만 보여요.</li>
        <li>라운지 대화는 실시간 서버에 30분 동안만 남고, 서버가 다시 시작되면 사라져요.</li>
      </ul>
      <h3>지우기</h3>
      <ul>
        <li>평단가는 빌딩 로비 안내 데스크에서 언제든 지울 수 있어요.</li>
        <li>소식은 ‘내가 쓴 소식’에서 지울 수 있어요.</li>
        <li>계정을 탈퇴하면 위 정보가 모두 지워져요.</li>
      </ul>
      {PRIVACY_URL && (
        <a className="pf-link" href={PRIVACY_URL} target="_blank" rel="noopener noreferrer">
          개인정보 처리방침 전문 보기
        </a>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- 프로필 편집 (별명)

function EditProfile({ onDone }: { onDone: () => void }) {
  const nickname = useApp((s) => s.nickname) ?? ''
  const setNickname = useApp((s) => s.setNickname)
  const look = useMyLook()
  const [value, setValue] = useState(nickname)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const v = value.trim()
  const valid = NICK_RE.test(v)
  return (
    <form
      className="pf-edit-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || v === nickname) return onDone()
        setBusy(true)
        setError(null)
        try {
          await api.claimNickname(v)
          setNickname(v)
          onDone()
        } catch (err) {
          setError((err as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      <Avatar look={look} size={88} />
      <p className="pf-hint">캐릭터 모습은 계정마다 정해져 있어요. 별명을 바꿔도 모습은 그대로예요.</p>
      <label htmlFor="pf-nick">별명</label>
      <input id="pf-nick" value={value} maxLength={12} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
      <p className={value && !valid ? 'error' : 'pf-hint'}>한글·영문·숫자·밑줄 2~12자</p>
      {error && <p className="error">{error}</p>}
      <button className="pf-primary" disabled={!valid || busy}>
        {busy ? '저장하는 중…' : '저장'}
      </button>
    </form>
  )
}

// ---------------------------------------------------------------- 계정 탈퇴

function Leave({
  rows,
  activity,
  onChanged,
  onCancel,
  onSettings,
}: {
  rows: { b: BuildingConfig; p: MyPrice }[]
  activity: MyActivity | null
  onChanged: () => void
  onCancel: () => void
  onSettings: () => void
}) {
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pricesOpen, setPricesOpen] = useState(false)
  const [removing, setRemoving] = useState<BuildingId | null>(null)

  const leave = async () => {
    setBusy(true)
    setError(null)
    try {
      await api.deleteAccount()
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith('sbc.')) localStorage.removeItem(k)
      } catch {
        /* 브라우저 기록을 못 지워도 서버 기록은 지워졌다 */
      }
      location.replace(location.pathname + location.search)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  const removePrice = async (id: BuildingId) => {
    setRemoving(id)
    setError(null)
    try {
      await api.leaveBuilding(id)
      onChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className="pf-leave">
      <div className="pf-warn">
        <WarnIcon />
        <p>
          탈퇴하면 계정과 관련된 기록이 <b>모두 지워지고 되돌릴 수 없어요.</b>
        </p>
      </div>
      <h3>지워지는 내용</h3>
      <ul className="pf-lose">
        <li>
          <BuildingIcon />
          <span>
            <b>입주 빌딩 {rows.length}곳</b>
            {rows.length > 0 && <small>{rows.map(({ b, p }) => `${b.name}(${shortFloor(p.floor, b)})`).join(', ')}</small>}
          </span>
        </li>
        {activity && (
          <>
            <li>
              <DocIcon />
              <b>내가 쓴 소식 {activity.posts}개</b>
            </li>
            <li>
              <HeartIcon />
              <b>받은 반응 {activity.reactions}개</b>
            </li>
          </>
        )}
        <li>
          <UserIcon />
          <span>
            <b>별명·댓글·차단·신고 기록</b>
          </span>
        </li>
      </ul>

      <h3>탈퇴 전에, 이런 방법은 어때요?</h3>
      <div className="pf-alts">
        {rows.length > 0 && (
          <div className="pf-alt">
            <button className="pf-alt-head" aria-expanded={pricesOpen} onClick={() => setPricesOpen((v) => !v)}>
              <MinusCircleIcon />
              <span>
                <b>평단가만 지우기</b>
                <small>계정과 소식은 그대로 두고, 고른 빌딩의 평단가만 지워요.</small>
              </span>
              <ChevronRight size={18} />
            </button>
            {pricesOpen && (
              <ul className="pf-alt-list">
                {rows.map(({ b, p }) => (
                  <li key={b.id}>
                    <span>
                      {b.name} <small>{shortFloor(p.floor, b)}</small>
                    </span>
                    <button className="chip-btn danger" disabled={removing === b.id} onClick={() => removePrice(b.id)}>
                      {removing === b.id ? '지우는 중…' : '평단가 지우기'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="pf-alt">
          <button className="pf-alt-head" onClick={onSettings}>
            <UserBlockIcon />
            <span>
              <b>특정 이웃 차단</b>
              <small>불편한 이웃의 소식·댓글·대화가 보이지 않아요. 설정에서 차단한 이웃을 관리해요.</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <label className="pf-check">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        되돌릴 수 없다는 걸 확인했어요.
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="pf-danger" disabled={!checked || busy} onClick={leave}>
        {busy ? '지우는 중…' : '계정 탈퇴하기'}
      </button>
      <button className="pf-cancel" onClick={onCancel} disabled={busy}>
        취소
      </button>
    </div>
  )
}

// ---------------------------------------------------------------- 아이콘 (24 격자, 2px 선)

function I({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}
const BuildingIcon = () => (
  <I>
    <rect x="4" y="3" width="10" height="18" rx="1" />
    <path d="M14 9h5a1 1 0 0 1 1 1v11M8 7h2M8 11h2M8 15h2M17 13h0M17 17h0M3 21h18" />
  </I>
)
const DocIcon = () => (
  <I>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </I>
)
const HeartIcon = () => (
  <I>
    <path d="M12 20s-7-4.4-9-8.6C1.6 8.4 3.5 5 6.8 5c2 0 3.4 1.1 4.2 2.4h2C13.8 6.1 15.2 5 17.2 5c3.3 0 5.2 3.4 3.8 6.4C19 15.6 12 20 12 20Z" />
  </I>
)
const ChatIcon = () => (
  <I>
    <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    <path d="M8.5 12h0M12 12h0M15.5 12h0" />
  </I>
)
const GearIcon = () => (
  <I>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </I>
)
const ShieldIcon = () => (
  <I>
    <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6Z" />
    <path d="m9 12 2 2 4-4" />
  </I>
)
const HelpIcon = () => (
  <I>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h0" />
  </I>
)
const PencilIcon = () => (
  <I size={16}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" />
  </I>
)
const BarsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
    <rect x="2" y="11" width="4" height="7" rx="1" />
    <rect x="8" y="7" width="4" height="11" rx="1" />
    <rect x="14" y="3" width="4" height="15" rx="1" />
  </svg>
)
const WarnIcon = () => (
  <I>
    <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9v4M12 17h0" />
  </I>
)
const MinusCircleIcon = () => (
  <I>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12h8" />
  </I>
)
const UserIcon = () => (
  <I>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </I>
)
const UserBlockIcon = () => (
  <I>
    <circle cx="9" cy="8" r="4" />
    <path d="M2 21a7 7 0 0 1 10.5-6" />
    <circle cx="17.5" cy="17.5" r="4" />
    <path d="m14.7 20.3 5.6-5.6" />
  </I>
)
