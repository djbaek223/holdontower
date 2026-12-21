/** 층별 최근 대화 보관 규칙: 20개, 30분, 층 분리 */
import { RecentChat } from '../src/recent.ts'

let failed = 0
const ok = (cond: unknown, label: string) => {
  console.log(`${cond ? '✓' : '✗'} ${label}`)
  if (!cond) failed++
}
const r = new RecentChat(3, 1000)
const line = (text: string, at: number) => ({ id: 'a', nickname: 'A', text, at })
r.add('s:17', line('1', 0))
r.add('s:17', line('2', 100))
r.add('s:17', line('3', 200))
r.add('s:17', line('4', 300))
ok(r.get('s:17', 300).map((l) => l.text).join() === '2,3,4', '최대 개수를 넘으면 오래된 것부터 버린다')
ok(r.get('s:30', 300).length === 0, '다른 층과 섞이지 않는다')
ok(r.get('s:17', 1150).map((l) => l.text).join() === '3,4', '시간이 지난 말은 사라진다')
ok(r.get('s:17', 5000).length === 0, '모두 지나면 비어 있다')
if (failed) process.exit(1)
