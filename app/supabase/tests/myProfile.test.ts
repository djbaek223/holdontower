/**
 * 15단계 마이그레이션(프로필 대시보드)을 PGlite 에 적용해 검증한다.
 * 본인 것만, 남은 변경 횟수, 활동 숫자(내가 단 반응은 빼고), 내가 쓴 소식(숨겨진 글 포함).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const id = (c: string) => `00000000-0000-0000-0000-00000000000${c}`
const A = id('a')
const B = id('b')
const E = id('e')

let db: PGlite
async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  const res = await db.query<{ r: T }>(sql, params)
  return res.rows[0]?.r as T
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${B}'), ('${E}');
  `)
  const files = ['0001_stage2_entry', '0002_stage3_lounge', '0003_stage4_safety', '0004_lobby_board', '0005_more_buildings', '0006_building_news', '0007_floor_table', '0008_floor_round', '0009_my_prices', '0010_leave_building', '0014_my_posts', '0015_my_profile']
  for (const f of files) await db.exec(read(`${f}.sql`))
  await db.exec(read('0015_my_profile.sql')) // 다시 실행해도 안전해야 한다
  for (const [uid, nick, b, price] of [[A, '개미A', 'samsung', 175900], [A, '개미A', 'skhynix', 1165000], [B, '개미B', 'samsung', 300000]] as const) {
    await as(uid, 'select public.claim_nickname($1) as r', [nick]).catch(() => {})
    await as(uid, 'select public.enter_with_price($1, $2) as r', [b, price])
  }
})

describe('프로필 대시보드 (0015)', () => {
  it('내 평단가에 오늘 남은 변경 횟수가 함께 나온다', async () => {
    const rows = await as<any[]>(A, 'select public.my_residencies() as r')
    expect(rows).toHaveLength(2)
    expect(rows.every((r) => r.movesLeft === 1)).toBe(true)
    await as(A, 'select public.enter_with_price($1, $2) as r', ['samsung', 250000]) // 층이 바뀌는 변경
    const after = await as<any[]>(A, 'select public.my_residencies() as r')
    expect(after.find((r) => r.buildingId === 'samsung').movesLeft).toBe(0)
    expect(after.find((r) => r.buildingId === 'skhynix').movesLeft).toBe(1)
  })
  it('활동 숫자: 받은 반응·댓글은 남이 단 것만 센다', async () => {
    await as(A, 'select public.post_news($1, $2, $3) as r', ['samsung', '첫 소식', null])
    const [p] = await as<any[]>(A, 'select public.list_floor_news($1) as r', ['samsung'])
    await as(A, 'select public.toggle_reaction($1, $2) as r', [p.id, '👍'])
    await as(B, 'select public.toggle_reaction($1, $2) as r', [p.id, '🔥'])
    await as(B, 'select public.add_comment($1, $2) as r', [p.id, '반가워요'])
    expect(await as(A, 'select public.my_activity() as r')).toEqual({ buildings: 2, posts: 1, reactions: 1, comments: 1 })
    expect(await as(B, 'select public.my_activity() as r')).toEqual({ buildings: 1, posts: 0, reactions: 0, comments: 0 })
  })
  it('내가 쓴 소식: 본인 글만, 숨겨진 글도 상태와 함께', async () => {
    const [p] = await as<any[]>(A, 'select public.list_my_posts() as r')
    expect(p).toMatchObject({ buildingId: 'samsung', body: '첫 소식', status: 'visible', reactions: 2, comments: 1 })
    await db.query(`update news_posts set status = 'hidden' where id = $1`, [p.id])
    expect((await as<any[]>(A, 'select public.list_my_posts() as r'))[0].status).toBe('hidden')
    expect(await as(B, 'select public.list_my_posts() as r')).toEqual([])
  })
  it('로그인하지 않으면 거절한다', async () => {
    await expect(as('', 'select public.my_activity() as r')).rejects.toThrow('not_authenticated')
    await expect(as('', 'select public.list_my_posts() as r')).rejects.toThrow('not_authenticated')
  })
})
