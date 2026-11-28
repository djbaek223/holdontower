import { Room, ServerError, type Client } from 'colyseus'
import { TOWN_BOUNDS } from './rules.ts'
import { AuthError, verifyTown, type Who } from './auth.ts'
import { Player, TownState } from './state.ts'

/**
 * 마을 방: 처음 들어온 마을에서 다른 입주민이 걷는 모습만 함께 본다.
 *  - 위치(x, z, 방향)와 별명만 동기화한다. 채팅·이모트·층 정보는 없다 (대화는 층 라운지에서만)
 *  - 로그인했고 이용 제한 중이 아니면 들어올 수 있다 (아직 입주 전이어도 된다)
 *  - 한 방은 30명까지, 가득 차면 Colyseus 가 새 방을 만든다
 *  - 'move' 외의 메시지는 처리하지 않는다
 */

type Opts = { x?: number; z?: number; yaw?: number; token?: string; local?: { id?: string; nickname?: string } }

const clampX = (x: number) => Math.min(TOWN_BOUNDS.x1, Math.max(TOWN_BOUNDS.x0, x))
const clampZ = (z: number) => Math.min(TOWN_BOUNDS.z1, Math.max(TOWN_BOUNDS.z0, z))

export class TownRoom extends Room<{ state: TownState }> {
  maxClients = 30
  patchRate = 100
  maxMessagesPerSecond = 30
  state = new TownState()

  onCreate() {
    this.onMessage('move', (client, m: { x?: unknown; z?: unknown; yaw?: unknown }) => {
      const p = this.state.players.get(client.sessionId)
      const x = Number(m?.x)
      const z = Number(m?.z)
      const yaw = Number(m?.yaw)
      if (!p || ![x, z, yaw].every(Number.isFinite)) return
      p.x = clampX(x)
      p.z = clampZ(z)
      p.yaw = yaw
    })
  }

  async onAuth(_client: Client, options: Opts) {
    try {
      return await verifyTown(options)
    } catch (e) {
      if (e instanceof AuthError) throw new ServerError(e.code, e.message)
      throw new ServerError(500, 'auth_failed')
    }
  }

  onJoin(client: Client, options: Opts, auth: Who) {
    const who = (client.auth as Who | undefined) ?? auth
    const p = new Player()
    p.id = who.id
    p.nickname = who.nickname
    p.x = clampX(Number(options.x) || 0)
    p.z = clampZ(Number(options.z) || 16)
    p.yaw = Number(options.yaw) || 0
    this.state.players.set(client.sessionId, p)
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId)
  }
}
