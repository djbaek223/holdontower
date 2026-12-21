import { useEffect } from 'react'
import { api, LOGIN_ENABLED, type Session } from './lib/api'
import { useApp } from './store'
import { World } from './scene/World'
import { Hud } from './ui/Hud'
import { LoginScreen } from './ui/LoginScreen'
import { NicknameGate } from './ui/NicknameGate'
import { GuestEntry } from './ui/GuestEntry'
import { Lobby } from './ui/Lobby'
import { FloorScreen } from './ui/FloorScreen'
import { ModelViewer } from './scene/ModelViewer'
import { IntroBackdrop } from './scene/IntroBackdrop'
import { CrisisCard } from './ui/CrisisCard'
import { AdminPage } from './ui/AdminPage'
import { useRouteSync } from './ui/useRouteSync'
import { HintToast } from './ui/HintToast'

const VIEWER = new URLSearchParams(location.search).has('viewer')
const ADMIN = new URLSearchParams(location.search).has('admin')

/** 로그인 상태와 닉네임을 확인해 store에 넣는다 */
function useAuthBootstrap() {
  const setAuth = useApp((s) => s.setAuth)
  useEffect(() => {
    let alive = true
    const apply = async (session: Session | null) => {
      const nickname = session ? await api.getNickname().catch(() => null) : null
      if (alive) setAuth({ session, nickname })
    }
    api.getSession().then(apply)
    const off = api.onAuthChange(apply)
    return () => {
      alive = false
      off()
    }
  }, [setAuth])
}

function Main() {
  useAuthBootstrap()
  const authReady = useApp((s) => s.authReady)
  const session = useApp((s) => s.session)
  const nickname = useApp((s) => s.nickname)
  const setStatus = useApp((s) => s.setStatus)
  const userId = session?.userId
  // 이용 제한, 운영자 여부, 차단 목록
  useEffect(() => {
    if (userId && nickname) api.myStatus().then(setStatus).catch(() => {})
  }, [userId, nickname, setStatus])
  // 주소(#/b/빌딩/층) ↔ 위치: 새로고침해도 그 자리, 링크로 빌딩 공유
  useRouteSync(!!(userId && nickname) && !ADMIN && !VIEWER)

  if (!authReady) return <div className="overlay" aria-busy="true" />
  // 첫 화면(로그인·별명): 흐릿한 마을이 천천히 도는 배경 위에 카드. 배경은 화면이 바뀌어도 이어진다
  // 로그인을 끈 동안은 별명만 넣고 들어온다 (다시 켜려면 VITE_LOGIN=google)
  const gate =
    !LOGIN_ENABLED && (!session || !nickname) ? <GuestEntry /> : !session ? <LoginScreen /> : !nickname ? <NicknameGate /> : null
  if (gate)
    return (
      <>
        <IntroBackdrop />
        {gate}
      </>
    )
  if (!nickname) return null // 위에서 걸러져 오지 않는다 (타입 좁히기)
  if (ADMIN) return <AdminPage />
  return (
    <>
      <CrisisCard />
      <World nickname={nickname} />
      <Hud nickname={nickname} />
      <Lobby />
      <FadeCover />
      <FloorScreen />
      <HintToast />
    </>
  )
}

/** 엘리베이터를 타고 내릴 때 화면을 잠깐 덮는다 */
function FadeCover() {
  const on = useApp((s) => s.fading)
  return <div className={`fade-cover ${on ? 'on' : ''}`} aria-hidden="true" />
}

export default function App() {
  return VIEWER ? <ModelViewer /> : <Main />
}
