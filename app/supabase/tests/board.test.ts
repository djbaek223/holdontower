/**
 * 로비 현황판(0004) — 층별 입주민 수와 최근 소식 수. 개인 정보 없이 숫자만.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const sql = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const id = (c: string) => `00000000-0000-0000-0000-00000000000${c}`
const A = id('a') // 17층
const B = id('b') // 17층
const C = id('c') // 30층
const E = id('e') // 입주 안 함

let db: PGlite

async function as<T = any>(uid: string | null, q: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid ?? ''])
  const res = await db.query<{ r: T }>(q, params)
  return res.rows[0]?.r as T
}
const board = (uid: string | null) => as<any>(uid, 'select public.lobby_board($1) as r', ['samsung'])

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${E}');
  `)
  for (const f of ['0001_stage2_entry.sql', '0002_stage3_lounge.sql', '0003_stage4_safety.sql', '0004_lobby_board.sql', '0004_lobby_board.sql']) await db.exec(sql(f))
  for (const [uid, nick, price] of [[A, '개미A', 170000], [B, '개미B', 175000], [C, '고래C', 300000]] as const) {
    await as(uid, 'select public.claim_nickname($1) as r', [nick])
    await as(uid, 'select public.enter_with_price($1, $2) as r', ['samsung', price])
  }
  await as(E, 'select public.claim_nickname($1) as r', ['손님E'])
  await as(C, 'select public.post_news($1, $2, $3) as r', ['samsung', '30층 소식', null])
})

describe('로비 현황판', () => {
  it('층별 입주민 수와 최근 소식 수를 많은 순으로', async () => {
    const r = await board(E) // 입주 전이어도 볼 수 있다
    expect(r.total).toBe(3)
    expect(r.floors).toEqual([
      { floor: 17, residents: 2, news: 0 },
      { floor: 30, residents: 1, news: 1 },
    ])
  })
  it('24시간이 지난 소식과 숨긴 소식은 세지 않는다', async () => {
    await db.exec(`update public.news_posts set created_at = now() - interval '2 days'`)
    expect((await board(A)).floors[1]).toEqual({ floor: 30, residents: 1, news: 0 })
  })
  it('로그인해야 읽는다', async () => {
    await expect(board(null)).rejects.toThrow('not_authenticated')
  })
  it('다른 빌딩은 비어 있다', async () => {
    expect(await as(A, 'select public.lobby_board($1) as r', ['skhynix'])).toEqual({ total: 0, floors: [] })
  })
})
