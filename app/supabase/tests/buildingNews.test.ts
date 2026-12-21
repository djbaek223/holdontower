/**
 * 6단계 마이그레이션(빌딩 전체 소식)을 PGlite 에 적용해 검증한다.
 * 다른 층 입주민끼리도 소식을 읽고·반응·댓글을 달 수 있고, 목록에 쓴 층(floor)이 들어 있다.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (f: string) => readFileSync(join(__dirname, '../migrations', f), 'utf8')
const id = (c: string) => `00000000-0000-0000-0000-00000000000${c}`
const A = id('a') // 삼성전자 17층
const C = id('c') // 삼성전자 30층
const H = id('d') // SK하이닉스만 입주
const E = id('e') // 입주 안 함

let db: PGlite
async function as<T = any>(uid: string, sql: string, params: unknown[] = []): Promise<T> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid])
  const res = await db.query<{ r: T }>(sql, params)
  return res.rows[0]?.r as T
}
const fails = (uid: string, sql: string, params: unknown[], message: string) => expect(as(uid, sql, params)).rejects.toThrow(message)
const list = (uid: string, b = 'samsung') => as<any[]>(uid, 'select public.list_floor_news($1) as r', [b])

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    insert into auth.users values ('${A}'), ('${C}'), ('${H}'), ('${E}');
  `)
  for (const f of ['0001_stage2_entry.sql', '0002_stage3_lounge.sql', '0003_stage4_safety.sql', '0004_lobby_board.sql', '0005_more_buildings.sql', '0006_building_news.sql'])
    await db.exec(read(f))
  await db.exec(read('0006_building_news.sql')) // 다시 실행해도 안전해야 한다
  // 0007 ~ 0013 은 층 규칙·통계라 소식과 무관. 내 글 수정·삭제(0014)는 두 번 실행해도 안전해야 한다
  await db.exec(read('0014_my_posts.sql'))
  await db.exec(read('0014_my_posts.sql'))
  for (const [uid, nick, b, price] of [[A, '개미A', 'samsung', 170000], [C, '고래C', 'samsung', 300000], [H, '하닉H', 'skhynix', 200000]] as const) {
    await as(uid, 'select public.claim_nickname($1) as r', [nick])
    await as(uid, 'select public.enter_with_price($1, $2) as r', [b, price])
  }
  await as(E, 'select public.claim_nickname($1) as r', ['손님E'])
})

describe('빌딩 전체 소식', () => {
  it('다른 층 입주민도 같은 빌딩 소식을 읽고, 쓴 층이 함께 나온다', async () => {
    await as(A, 'select public.post_news($1, $2, $3) as r', ['samsung', '17층에서 인사드려요', null])
    const forC = await list(C)
    expect(forC).toHaveLength(1)
    expect(forC[0]).toMatchObject({ author: '개미A', floor: 17, mine: false })
    expect((await list(A))[0]).toMatchObject({ floor: 17, mine: true })
  })
  it('다른 빌딩·입주 안 한 사람은 볼 수 없다', async () => {
    expect(await list(H, 'skhynix')).toEqual([])
    await fails(H, 'select public.list_floor_news($1) as r', ['samsung'], 'not_resident')
    await fails(E, 'select public.list_floor_news($1) as r', ['samsung'], 'not_resident')
  })
  it('다른 층에서도 반응·댓글을 달 수 있고, 다른 빌딩은 안 된다', async () => {
    const [p] = await list(C)
    expect(await as(C, 'select public.toggle_reaction($1, $2) as r', [p.id, '🔥'])).toEqual({ on: true })
    await as(C, 'select public.add_comment($1, $2) as r', [p.id, '30층에서도 반가워요'])
    const cs = await as<any[]>(A, 'select public.list_comments($1) as r', [p.id])
    expect(cs[0]).toMatchObject({ author: '고래C', body: '30층에서도 반가워요' })
    expect((await list(A))[0]).toMatchObject({ reactions: { '🔥': 1 }, comments: 1 })
    await fails(H, 'select public.toggle_reaction($1, $2) as r', [p.id, '👍'], 'not_resident')
    await fails(H, 'select public.add_comment($1, $2) as r', [p.id, '안녕'], 'not_resident')
  })
})

describe('내 소식 수정·삭제 (0014)', () => {
  it('쓴 사람만 고칠 수 있고, 고친 글은 edited_at 이 남는다', async () => {
    await as(C, 'select public.post_news($1, $2, $3) as r', ['samsung', '고칠 글', null])
    const p = (await list(C)).find((x) => x.body === '고칠 글')
    expect(p.edited_at).toBeNull()
    await fails(A, 'select public.edit_my_post($1, $2, $3) as r', [p.id, '남의 글', null], 'not_author')
    await as(C, 'select public.edit_my_post($1, $2, $3) as r', [p.id, '고친 글', 'https://example.com/a'])
    const q = (await list(A)).find((x) => x.id === p.id)
    expect(q).toMatchObject({ body: '고친 글', source_url: 'https://example.com/a' })
    expect(q.edited_at).not.toBeNull()
    await fails(C, 'select public.edit_my_post($1, $2, $3) as r', [p.id, '  ', null], 'empty_text')
    await fails(C, 'select public.edit_my_post($1, $2, $3) as r', [p.id, '링크', 'ftp://x'], 'invalid_url')
  })
  it('쓴 사람만 지울 수 있고, 반응·댓글도 함께 지워진다', async () => {
    const p = (await list(C)).find((x) => x.body === '고친 글')
    await as(A, 'select public.toggle_reaction($1, $2) as r', [p.id, '👍'])
    await as(A, 'select public.add_comment($1, $2) as r', [p.id, '좋아요'])
    await fails(A, 'select public.delete_my_post($1) as r', [p.id], 'not_author')
    await as(C, 'select public.delete_my_post($1) as r', [p.id])
    expect((await list(A)).some((x) => x.id === p.id)).toBe(false)
    const left = await db.query<{ n: number }>('select (select count(*) from reactions where post_id = $1) + (select count(*) from comments where post_id = $1) as n', [p.id])
    expect(Number(left.rows[0].n)).toBe(0)
    await fails(C, 'select public.delete_my_post($1) as r', [p.id], 'post_not_found')
  })
})
