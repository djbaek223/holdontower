import { Room, ServerError, type Client } from 'colyseus'
import { BUILDING_IDS, LOBBY_BOUNDS, TOWN_BOUNDS } from './rules.ts'
import { AuthError, verifyTown, type Who } from './auth.ts'
import { Player, TownState } from './state.ts'

/**
 * 함께 걷는 모습만 보는 방: 마을(town)과 빌딩 1층 로비(lobby).
 *  - 위치(x, z, 방향)와 별명만 동기화한다. 채팅·이모트·층 정보는 없다 (대화는 층 라운지에서만)
 *  - 로그인했고 이용 제한 중이 아니면 들어올 수 있다 (아직 입주 전이어도 된다)
 *  - 한 방은 30명까지, 가득 차면 Colyseus 가 새 방을 만든다
 *  - 'move' 외의 메시지를 보내면 그 클라이언트를 내보낸다 (처리기가 없으면 Colyseus 가 끊는다)
 */

type Bounds = { x0: number; x1: number; z0: number; z1: number }
type Opts = { x?: number; z?: number; yaw?: number; building?: string; token?: string; local?: { id?: string; nickname?: string } }

abstract class PresenceRoom extends Room<{ state: TownState }> {
  maxClients = 30
  patchRate = 100
  maxMessagesPerSecond = 30
  state = new TownState()
  protected abstract bounds: Bounds
  /** 위치를 안 보냈을 때 처음 서 있을 곳 */
  protected abstract spawn: { x: number; z: number }

  private clampX = (x: number) => Math.min(this.bounds.x1, Math.max(this.bounds.x0, x))
  private clampZ = (z: number) => Math.min(this.bounds.z1, Math.max(this.bounds.z0, z))

  onCreate() {
    this.onMessage('move', (client, m: { x?: unknown; z?: unknown; yaw?: unknown }) => {
      const p = this.state.players.get(client.sessionId)
      const x = Number(m?.x)
      const z = Number(m?.z)
      const yaw = Number(m?.yaw)
      if (!p || ![x, z, yaw].every(Number.isFinite)) return
      p.x = this.clampX(x)
      p.z = this.clampZ(z)
      p.yaw = yaw
    })
  }

  async onAuth(_client: Client, options: Opts) {
    try {
      this.checkOptions(options)
      return await verifyTown(options)
    } catch (e) {
      if (e instanceof AuthError) throw new ServerError(e.code, e.message)
      throw new ServerError(500, 'auth_failed')
    }
  }

  /** 방 종류별 입장 옵션 확인 */
  protected checkOptions(_options: Opts) {}

  onJoin(client: Client, options: Opts, auth: Who) {
    const who = (client.auth as Who | undefined) ?? auth
    const p = new Player()
    p.id = who.id
    p.nickname = who.nickname
    const x = Number(options.x)
    const z = Number(options.z)
    p.x = this.clampX(Number.isFinite(x) ? x : this.spawn.x)
    p.z = this.clampZ(Number.isFinite(z) ? z : this.spawn.z)
    p.yaw = Number(options.yaw) || 0
    this.state.players.set(client.sessionId, p)
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId)
  }
}

/** 마을: 하나의 섬 */
export class TownRoom extends PresenceRoom {
  protected bounds = TOWN_BOUNDS
  protected spawn = { x: 0, z: 16 }
}

/** 빌딩 1층 로비: 빌딩마다 따로 (filterBy building) */
export class LobbyRoom extends PresenceRoom {
  protected bounds = LOBBY_BOUNDS
  protected spawn = { x: -4.9, z: 6.6 }
  protected checkOptions(options: Opts) {
    if (!BUILDING_IDS.includes(String(options.building ?? ''))) throw new AuthError(400, 'bad_room')
  }
  onCreate(options?: Opts) {
    super.onCreate()
    // 접속 현황(/stats)이 빌딩별 로비 인원을 셀 수 있게
    this.setMetadata({ building: String(options?.building ?? '') })
  }
}
