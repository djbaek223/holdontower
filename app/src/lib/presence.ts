import { Callbacks, Client, type Room } from '@colyseus/sdk'
import { api } from './api'
import { REALTIME_URL } from './lounge'

/**
 * 함께 걷는 모습만 보는 실시간 세션: 마을(town)과 빌딩 1층 로비(lobby) (server/src/PresenceRoom.ts).
 *  - 위치(x, z, 방향)와 별명만 주고받는다. 채팅·이모트·층 정보는 없다 (대화는 층 라운지에서만)
 *  - 혼자인 상태로 바로 들어가고, 연결은 뒤에서 한다. 서버가 잠들어 있어(무료 플랜) 늦게 깨거나
 *    연결에 실패해도 화면은 그대로 쓸 수 있고, 잠시 뒤 다시 시도한다
 *  - 로그인이 안 돼 있거나 이용 제한 중이면(서버가 거절) 다시 시도하지 않는다
 */

type ServerPlayer = { id: string; nickname: string; x: number; z: number; yaw: number }
export type PresencePeer = { id: string; nickname: string; x: number; z: number; yaw: number; tx: number; tz: number; tyaw: number }
type Me = { id: string; nickname: string; x: number; z: number; yaw: number }

/** 움직이는 동안 위치를 보내는 최소 간격 (초당 5번) */
const SEND_MS = 200
/** 연결 실패 뒤 다시 시도하는 간격 (점점 늘린다) */
const RETRY_MS = [3000, 10000, 30000, 60000]

export type PresenceRoomName = 'town' | 'lobby'

export class PresenceSession {
  /** 다른 사람들 (키: 서버 접속 번호). 매 프레임 읽는다 */
  peers = new Map<string, PresencePeer>()
  private room: Room | null = null
  private listeners = new Set<() => void>()
  private closed = false
  private tries = 0
  private retryTimer = 0
  private lastSent = 0
  private last = { x: NaN, z: NaN, yaw: NaN }

  constructor(
    private roomName: PresenceRoomName,
    /** 방 종류별 입장 옵션 (로비는 빌딩) */
    private options: Record<string, unknown>,
    private me: Me,
  ) {}

  /** 사람이 들어오거나 나갈 때 */
  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  private emit() {
    this.listeners.forEach((f) => f())
  }

  get connected() {
    return !!this.room
  }

  async join() {
    if (this.closed) return
    try {
      const token = api.mode === 'supabase' ? await api.accessToken() : null
      // 로컬 테스트(?local)는 토큰 대신 id·별명을 보낸다. 서버가 LOCAL_AUTH=1 일 때만 받아 준다
      const auth = token ? { token } : { local: { id: this.me.id, nickname: this.me.nickname } }
      const room = await new Client(REALTIME_URL).joinOrCreate(this.roomName, { ...this.options, ...auth, x: this.me.x, z: this.me.z, yaw: this.me.yaw })
      if (this.closed) {
        room.leave()
        return
      }
      this.room = room
      this.tries = 0
      const cb = Callbacks.get(room)
      cb.onAdd('players' as never, ((p: ServerPlayer, key: string) => {
        if (key === room.sessionId || p.id === this.me.id) return // 나 (다른 탭의 나도)
        this.peers.set(key, { id: p.id, nickname: p.nickname, x: p.x, z: p.z, yaw: p.yaw, tx: p.x, tz: p.z, tyaw: p.yaw })
        cb.onChange(p, () => {
          const peer = this.peers.get(key)
          if (!peer) return
          peer.tx = p.x
          peer.tz = p.z
          peer.tyaw = p.yaw
          if (peer.nickname !== p.nickname) {
            peer.nickname = p.nickname
            this.emit()
          }
        })
        this.emit()
      }) as never)
      cb.onRemove('players' as never, ((_p: ServerPlayer, key: string) => {
        if (this.peers.delete(key)) this.emit()
      }) as never)
      room.onLeave(() => {
        this.room = null
        this.peers.clear()
        this.emit()
        if (!this.closed) this.retry() // 서버가 재시작되는 등으로 끊기면 다시 들어간다
      })
      this.sendNow()
    } catch (e) {
      const msg = String((e as Error)?.message ?? '')
      // 로그인이 없거나 이용 제한, 잘못된 방: 다시 해도 안 된다
      if (/not_authenticated|restricted|bad_room/.test(msg)) return
      this.retry()
    }
  }

  private retry() {
    if (this.closed) return
    const ms = RETRY_MS[Math.min(this.tries, RETRY_MS.length - 1)]
    this.tries++
    window.clearTimeout(this.retryTimer)
    this.retryTimer = window.setTimeout(() => this.join(), ms)
  }

  private sendNow() {
    if (!this.room) return
    this.lastSent = performance.now()
    const { x, z, yaw } = this.me
    this.last = { x, z, yaw }
    this.room.send('move', { x, z, yaw })
  }

  /** 내 위치 (매 프레임 불러도 바뀌었을 때 초당 5번까지만 보낸다) */
  updateMe(x: number, z: number, yaw: number) {
    this.me.x = x
    this.me.z = z
    this.me.yaw = yaw
    const l = this.last
    if (Math.abs(l.x - x) < 0.02 && Math.abs(l.z - z) < 0.02 && Math.abs(l.yaw - yaw) < 0.05) return
    if (performance.now() - this.lastSent < SEND_MS) return
    this.sendNow()
  }

  leave() {
    this.closed = true
    window.clearTimeout(this.retryTimer)
    this.room?.leave()
    this.room = null
    this.peers.clear()
    this.listeners.clear()
  }
}
