/**
 * 접속 현황(GET /stats) 통합 테스트: 실제 Colyseus 서버를 띄우고 마을·로비·라운지에 들어가 인원수를 확인한다.
 *  방별 인원수만 나오고(별명·아이디 없음), 로그인 없이 어느 출처에서나 읽을 수 있고, 나가면 줄어든다
 */
import { spawn } from 'node:child_process'
import { Client } from '@colyseus/sdk'

const PORT = 2599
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

const join = (kind: string, id: string, extra: Record<string, unknown> = {}) =>
  new Client(URL).joinOrCreate(kind, { local: { id, nickname: `닉${id}` }, x: 0, z: 0, yaw: 0, ...extra })
const stats = async () => {
  const res = await fetch(`${URL}/stats`, { headers: { origin: 'https://holdontower.vercel.app' } })
  return { body: (await res.json()) as any, cors: res.headers.get('access-control-allow-origin'), text: '' }
}

try {
  const empty = await stats()
  ok(empty.body.online === 0 && empty.body.lounges.length === 0, '아무도 없으면 0명')
  ok(empty.cors === '*', `로그인 없이 다른 출처에서 읽을 수 있다 (CORS ${empty.cors})`)

  const rooms = [
    await join('town', 'T1'),
    await join('town', 'T2'),
    await join('lobby', 'B1', { building: 'samsung' }),
    await join('lounge', 'L1', { building: 'samsung', floor: 17 }),
    await join('lounge', 'L2', { building: 'samsung', floor: 17 }),
    await join('lounge', 'L3', { building: 'samsung', floor: 17 }),
    await join('lounge', 'H1', { building: 'skhynix', floor: 120 }),
  ]
  await sleep(300)
  const s = (await stats()).body
  ok(s.online === 7, `전체 접속 7명 (${s.online})`)
  ok(s.town === 2, `마을 2명 (${s.town})`)
  ok(JSON.stringify(s.lobbies) === JSON.stringify([{ building: 'samsung', count: 1 }]), `삼성전자 로비 1명 (${JSON.stringify(s.lobbies)})`)
  ok(s.lounges[0]?.building === 'samsung' && s.lounges[0]?.floor === 17 && s.lounges[0]?.count === 3, `가장 붐비는 라운지: 삼성전자 17층 3명 (${JSON.stringify(s.lounges)})`)
  ok(s.lounges[1]?.building === 'skhynix' && s.lounges[1]?.count === 1, 'SK하이닉스 120층 1명')
  ok(!/닉|T1|L1|nickname|"id"/.test(JSON.stringify({ ...s, at: undefined })), '별명·아이디는 나가지 않는다') // at(시각)의 "T13:" 같은 글자는 빼고 본다

  await rooms[3].leave()
  await rooms[0].leave()
  await sleep(300)
  const after = (await stats()).body
  ok(after.online === 5 && after.lounges[0].count === 2 && after.town === 1, `나가면 줄어든다 (${after.online}명, 17층 ${after.lounges[0].count}명)`)
  for (const r of rooms.slice(1)) if (r !== rooms[3]) await r.leave()
} catch (e) {
  console.error(e)
  failed++
} finally {
  process.kill(-srv.pid!)
}
console.log(failed ? `\n${failed}개 실패` : '\n모두 통과')
process.exit(failed ? 1 : 0)
