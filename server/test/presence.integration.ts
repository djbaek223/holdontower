/**
 * 마을(town)·빌딩 로비(lobby) 방 통합 테스트: 실제 Colyseus 서버를 띄우고 클라이언트 여러 개로 확인한다.
 *  마을: 위치 동기화, 섬 밖 좌표 제한, 채팅·이모트는 전달하지 않음, 인증 없는 입장 거부, 30명 넘으면 방 나누기, 나가면 사라짐
 *  로비: 같은 빌딩끼리만 같은 방(마을과도 분리), 로비 바닥 범위 제한, 없는 빌딩 거부, 채팅 미전달
 */
import { spawn } from 'node:child_process'
import { Callbacks, Client } from '@colyseus/sdk'

const PORT = 2598
const URL = `http://localhost:${PORT}`
let failed = 0
const ok = (cond: unknown, label: string) => {
  console.log(`${cond ? '✓' : '✗'} ${label}`)
  if (!cond) failed++
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const srv = spawn('npx', ['tsx', 'src/index.ts'], { env: { ...process.env, PORT: String(PORT), LOCAL_AUTH: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
await new Promise<void>((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server did not start')), 20000)
  srv.stdout.on('data', (d) => String(d).includes('라운지 서버') && (clearTimeout(t), resolve()))
  srv.stderr.on('data', (d) => process.stderr.write(d))
})

type Seen = { players: Map<string, { id: string; nickname: string; x: number; z: number }>; msgs: string[] }
async function join(id: string, extra: Record<string, unknown> = {}, kind: 'town' | 'lobby' = 'town') {
  const client = new Client(URL)
  const room = await client.joinOrCreate(kind, { local: { id, nickname: `닉${id}` }, x: 0, z: 16, yaw: 0, ...extra })
  const seen: Seen = { players: new Map(), msgs: [] }
  const cb = Callbacks.get(room)
  cb.onAdd('players', (p: any, key: any) => {
    seen.players.set(key, p)
  })
  cb.onRemove('players', (_p: any, key: any) => {
    seen.players.delete(key)
  })
  room.onMessage('*', (type) => seen.msgs.push(String(type)))
  return { room, seen }
}
const find = (s: Seen, id: string) => [...s.players.values()].find((p) => p.id === id)

try {
  const a = await join('A')
  const b = await join('B')
  await sleep(400)
  ok(a.room.roomId === b.room.roomId, '두 사람이 같은 마을 방')
  ok(find(b.seen, 'A')?.nickname === '닉A', 'B 화면에 A 가 별명과 함께 보인다')
  ok(find(a.seen, 'B'), 'A 화면에 B 가 보인다')
  const keys = Object.keys(find(b.seen, 'A') ?? {}).filter((k) => !k.startsWith('$') && !k.startsWith('_'))
  ok(!keys.some((k) => /floor|building|price/i.test(k)), `상태에 층·빌딩·평단가가 없다 (${keys.join(',')})`)

  for (let i = 1; i <= 10; i++) {
    a.room.send('move', { x: i * 2, z: 10 - i, yaw: 0.5 })
    await sleep(200)
  }
  await sleep(300)
  const aOnB = find(b.seen, 'A')!
  ok(Math.abs(aOnB.x - 20) < 1e-6 && Math.abs(aOnB.z) < 1e-6, `A 가 움직인 위치가 B 에게 보인다 (${aOnB.x}, ${aOnB.z})`)

  a.room.send('move', { x: 999, z: -999, yaw: 0 })
  a.room.send('move', { x: 'abc', z: null, yaw: 0 })
  await sleep(300)
  ok(find(b.seen, 'A')!.x === 128 && find(b.seen, 'A')!.z === -101, '섬 밖 좌표는 서버가 섬 범위로 맞추고, 숫자가 아닌 값은 무시한다')

  // 채팅·이모트: 다른 사람에게 가지 않고, 보낸 클라이언트는 서버가 끊는다 (앱은 마을에서 보내지 않는다)
  const x = await join('X')
  let xLeft = false
  x.room.onLeave(() => (xLeft = true))
  await sleep(300)
  b.seen.msgs.length = 0
  x.room.send('chat', { text: '안녕하세요' })
  x.room.send('emote', { e: '👋' })
  await sleep(500)
  ok(b.seen.msgs.length === 0, `마을에서는 채팅·이모트를 다른 사람에게 전달하지 않는다 (받은 메시지 ${b.seen.msgs.length}개)`)
  ok(xLeft && !find(b.seen, 'X'), '채팅을 보낸 클라이언트는 서버가 내보낸다')

  let rejected = ''
  try {
    await new Client(URL).joinOrCreate('town', { x: 0, z: 0 })
  } catch (e) {
    rejected = String((e as Error).message)
  }
  ok(rejected.includes('not_authenticated'), `로그인 없이는 들어올 수 없다 (${rejected})`)

  // 30명 넘으면 방 나누기 (A, B 포함 31명)
  const more = []
  for (let i = 0; i < 29; i++) more.push(await join(`P${i}`))
  await sleep(300)
  const rooms = new Set([a, b, ...more].map((c) => c.room.roomId))
  const firstRoom = [a, b, ...more].filter((c) => c.room.roomId === a.room.roomId).length
  ok(rooms.size === 2 && firstRoom === 30, `31명 → 방 2개 (첫 방 ${firstRoom}명)`)

  await a.room.leave()
  await sleep(400)
  ok(!find(b.seen, 'A'), 'A 가 나가면 B 화면에서 사라진다')
  for (const c of [b, ...more]) await c.room.leave()

  // ---------- 로비
  const l1 = await join('L1', { building: 'samsung', x: 0, z: 0 }, 'lobby')
  const l2 = await join('L2', { building: 'samsung', x: 1, z: 1 }, 'lobby')
  const h1 = await join('H1', { building: 'skhynix', x: 0, z: 0 }, 'lobby')
  const t1 = await join('T1')
  await sleep(400)
  ok(l1.room.roomId === l2.room.roomId, '같은 빌딩 로비 두 사람이 같은 방')
  ok(find(l2.seen, 'L1')?.nickname === '닉L1', '로비에서 서로 별명과 함께 보인다')
  ok(h1.room.roomId !== l1.room.roomId && !find(h1.seen, 'L1'), '다른 빌딩 로비는 다른 방, 서로 안 보인다')
  ok(t1.room.roomId !== l1.room.roomId && !find(t1.seen, 'L1') && !find(l1.seen, 'T1'), '마을과 로비는 서로 안 보인다')
  l1.room.send('move', { x: 50, z: -50, yaw: 0 })
  await sleep(300)
  ok(find(l2.seen, 'L1')!.x === 13 && find(l2.seen, 'L1')!.z === -10, '로비 밖 좌표는 로비 바닥 범위로 맞춘다')
  l1.room.send('move', { x: -4, z: 3, yaw: 1 })
  await sleep(300)
  ok(find(l2.seen, 'L1')!.x === -4 && find(l2.seen, 'L1')!.z === 3, '로비에서 움직인 위치가 보인다')
  let badRoom = ''
  try {
    await new Client(URL).joinOrCreate('lobby', { building: 'nowhere', local: { id: 'Z', nickname: 'z' } })
  } catch (e) {
    badRoom = String((e as Error).message)
  }
  ok(badRoom.includes('bad_room'), `없는 빌딩 로비는 거부 (${badRoom})`)
  l2.seen.msgs.length = 0
  l1.room.send('chat', { text: '로비 채팅' })
  await sleep(500)
  ok(l2.seen.msgs.length === 0 && !find(l2.seen, 'L1'), '로비에서도 채팅은 전달하지 않고, 보낸 클라이언트는 내보낸다')
  for (const c of [l2, h1, t1]) await c.room.leave()
} catch (e) {
  console.error(e)
  failed++
} finally {
  process.kill(-srv.pid!) // npx 아래 서버(tsx)까지 함께 끈다
}
console.log(failed ? `\n${failed}개 실패` : '\n모두 통과')
process.exit(failed ? 1 : 0)
