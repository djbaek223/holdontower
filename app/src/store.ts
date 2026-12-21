import { create } from 'zustand'
import { Vector3 } from 'three'
import type { BuildingConfig } from './config/buildings'
import type { MyStatus, Session } from './lib/api'
import { loadFavorites, moveFavorite, saveFavorites, toggleFavorite } from './lib/favorites'

type BuildingId = BuildingConfig['id']

/**
 * 매 프레임 바뀌는 값은 리렌더를 피하려고 store 밖의 가변 객체로 둔다.
 */
export const player = {
  position: new Vector3(0, 0, 16),
  /** 이동 목표(최종 목적지). null이면 정지 */
  target: null as Vector3 | null,
  /** 목적지까지 장애물을 피해 거쳐 갈 지점 (scene/townNav.ts 가 채운다). 비면 target 으로 곧장 */
  path: [] as Vector3[],
  /** 키보드 입력 방향 (x, z) */
  keys: { x: 0, z: 0 },
  moving: false,
  /** 바라보는 방향 (마을 실시간 방에 보낸다) */
  yaw: 0,
}

/** 아이소메트릭 카메라 기준값 (World가 화면 크기에 맞춰 정한다) */
export const cameraRig = {
  /** 섬 전체가 보이는 배율 */
  baseZoom: 10,
  /** 섬 전체를 볼 때 바라보는 점 */
  center: new Vector3(0, 0, 0),
  /** 사용자가 화면을 옮기거나 핀치했으면 true: 캐릭터 자동 추적을 멈춘다 (캐릭터 보기 버튼으로 해제) */
  free: false,
  /** 캐릭터 보기 버튼을 눌렀다 (CameraGestures 가 0.4초 동안 카메라를 캐릭터로 옮긴다) */
  focusRequested: false,
  /** 캐릭터로 돌아가는 중 */
  focusing: false,
  /** 지도 이동 버튼(상하좌우)으로 누르고 있는 화면 방향: x 오른쪽 +, y 위쪽 + (0 이면 멈춤) */
  nudge: { x: 0, y: 0 },
  /** 짧게 눌렀다 떼거나 키보드로 누르면 이 방향으로 until(performance.now)까지 조금 움직인다 */
  tap: { x: 0, y: 0, until: 0 },
  /** 캐릭터 보기 전환 시간(ms). 빠른 이동은 조금 길게 (CameraGestures 가 쓰고 기본값으로 되돌린다) */
  focusMs: 400,
  /** 캐릭터 보기 배율 (baseZoom 의 배수). 0 이면 기본 (추적 배율, 지금보다 멀어지지 않음) */
  focusZoom: 0,
  /** 카메라가 바라보는 방위각 (미니맵을 화면 방향에 맞춰 돌린다) */
  azimuth: 0,
}

/** 마을에서 누른 대상 (빌딩 또는 주민) */
export type Selection = { kind: 'building'; id: BuildingId } | { kind: 'npc'; name: string } | null

/**
 * 처음 들어온 시각 (PRD 10장 '입주까지 걸린 시간' 측정용).
 * 구글 로그인으로 페이지를 떠났다 돌아와도 이어지도록 sessionStorage에 둔다.
 */
export function entryStartedAt(): number {
  try {
    const saved = Number(sessionStorage.getItem('sbc.entryStart'))
    if (saved > 0) return saved
    const now = Date.now()
    sessionStorage.setItem('sbc.entryStart', String(now))
    return now
  } catch {
    return Date.now()
  }
}
entryStartedAt() // 앱을 연 순간 기록

export interface AppState {
  /** 로그인 상태를 처음 확인했는지 */
  authReady: boolean
  session: Session | null
  nickname: string | null
  setAuth: (a: { session: Session | null; nickname: string | null }) => void
  setNickname: (n: string) => void
  /** 입구 근처에 있는 빌딩 (입장 버튼 표시) */
  nearBuilding: BuildingId | null
  setNearBuilding: (id: BuildingId | null) => void
  /** 입장한 빌딩 */
  insideBuilding: BuildingId | null
  /** 로비에 어디로 들어왔는지 (시작 위치) */
  lobbyFrom: 'entrance' | 'elevator'
  /** 엘리베이터로 올라간 층 (층 라운지). null이면 1층 로비 */
  atFloor: number | null
  /** 엘리베이터를 타고 내릴 때 화면을 잠깐 어둡게 덮는다 */
  fading: boolean
  enter: (id: BuildingId) => void
  /** 로비에서 엘리베이터를 타고 그 층 라운지 엘리베이터 앞으로 */
  rideTo: (floor: number) => void
  /** 층에서 엘리베이터를 타고 1층 로비 엘리베이터 앞으로 */
  toLobby: () => void
  exit: () => void
  /** 이용 제한, 운영자 여부, 차단한 사람 (로그인 뒤 서버에서 읽는다) */
  status: MyStatus
  setStatus: (s: MyStatus) => void
  /** 위기 표현 감지 → 위로·상담 안내 카드 (본인에게만) */
  crisis: boolean
  setCrisis: (v: boolean) => void
  /** 마을에서 누른 빌딩·주민 */
  selected: Selection
  select: (s: Selection) => void
  /** 카메라가 캐릭터를 따라가지 않는 중 (캐릭터 보기 버튼 표시) */
  cameraFree: boolean
  setCameraFree: (v: boolean) => void
  /** 마을 빌딩 이름표 보이기 (사용자 설정, 브라우저에 기억) */
  showLabels: boolean
  setShowLabels: (v: boolean) => void
  /** 내 빌딩 바로가기 (브라우저에 기억). null 이면 아직 정한 적 없음 → 보유 종목으로 채운다 */
  favorites: BuildingId[] | null
  setFavorites: (list: BuildingId[]) => void
  toggleFavorite: (id: BuildingId) => void
  moveFavorite: (id: BuildingId, delta: number) => void
  /** 빠른 이동으로 막 도착한 빌딩을 2초 동안 강조 (at = performance.now) */
  highlight: { id: BuildingId; at: number } | null
  flash: (id: BuildingId) => void
  /** 화면 아래 잠깐 뜨는 짧은 안내 (예: 갈 수 없는 곳) */
  hint: { text: string; at: number } | null
  showHint: (text: string) => void
}

const LABELS_KEY = 'sbc.showLabels'
function readShowLabels() {
  try {
    return localStorage.getItem(LABELS_KEY) !== '0'
  } catch {
    return true
  }
}

/** 화면을 어둡게 덮은 뒤 장면을 바꾸고 다시 밝힌다 (엘리베이터 이동) */
function travel(set: (p: Partial<AppState>) => void, next: Partial<AppState>) {
  set({ fading: true })
  window.setTimeout(() => {
    set(next)
    window.setTimeout(() => set({ fading: false }), 120)
  }, 380)
}

export const useApp = create<AppState>((set) => ({
  authReady: false,
  session: null,
  nickname: null,
  setAuth: ({ session, nickname }) =>
    // 같은 사람의 닉네임을 늦게 도착한 '없음'으로 지우지 않는다
    set((s) => ({
      authReady: true,
      session,
      nickname: nickname ?? (session && s.session?.userId === session.userId ? s.nickname : null),
    })),
  setNickname: (n) => set({ nickname: n }),
  nearBuilding: null,
  setNearBuilding: (id) => set((s) => (s.nearBuilding === id ? s : { nearBuilding: id })),
  insideBuilding: null,
  lobbyFrom: 'entrance',
  atFloor: null,
  fading: false,
  enter: (id) => {
    player.target = null
    set({ insideBuilding: id, lobbyFrom: 'entrance', atFloor: null, selected: null, fading: false })
  },
  rideTo: (floor) => travel(set, { atFloor: floor }),
  toLobby: () => travel(set, { atFloor: null, lobbyFrom: 'elevator' }),
  exit: () => set({ insideBuilding: null, atFloor: null, fading: false }),
  status: { restricted_until: null, is_admin: false, blocked: [] },
  setStatus: (status) => set({ status }),
  crisis: false,
  setCrisis: (crisis) => set({ crisis }),
  selected: null,
  select: (selected) => set({ selected }),
  cameraFree: false,
  setCameraFree: (v) => set((s) => (s.cameraFree === v ? s : { cameraFree: v })),
  showLabels: readShowLabels(),
  setShowLabels: (v) => {
    try {
      localStorage.setItem(LABELS_KEY, v ? '1' : '0')
    } catch {
      // 저장이 막힌 브라우저에서는 이번 접속에서만 유지
    }
    set({ showLabels: v })
  },
  favorites: loadFavorites(),
  setFavorites: (list) => {
    saveFavorites(list)
    set({ favorites: list })
  },
  toggleFavorite: (id) =>
    set((s) => {
      const next = toggleFavorite(s.favorites ?? [], id)
      saveFavorites(next)
      return { favorites: next }
    }),
  moveFavorite: (id, delta) =>
    set((s) => {
      const next = moveFavorite(s.favorites ?? [], id, delta)
      saveFavorites(next)
      return { favorites: next }
    }),
  highlight: null,
  flash: (id) => set({ highlight: { id, at: performance.now() } }),
  hint: null,
  showHint: (text) => set({ hint: { text, at: performance.now() } }),
}))

// 개발 중 브라우저 콘솔·자동 테스트에서 상태를 보기 위해 (배포 빌드에는 없음)
if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __useApp: useApp })
