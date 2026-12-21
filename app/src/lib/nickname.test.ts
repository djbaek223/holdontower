import { describe, expect, it } from 'vitest'
import { NICK_RE, PERSONAS, STOCK_WORDS, suggestNickname, suggestUniqueNickname } from './nickname'

describe('suggestNickname', () => {
  it('항상 별명 규칙을 지킨다', () => {
    for (let i = 0; i < 2000; i++) expect(suggestNickname()).toMatch(NICK_RE)
    for (const w of STOCK_WORDS) for (const p of PERSONAS) expect(`${w}${p}`, `${w}${p}`).toMatch(NICK_RE)
  })
  it('극단 난수에서도 규칙을 지킨다', () => {
    expect(suggestNickname(() => 0)).toMatch(NICK_RE)
    expect(suggestNickname(() => 0.999999)).toMatch(NICK_RE)
  })
  it('주식 용어 + 사람·동물 조합으로 만든다', () => {
    expect(suggestNickname(() => 0)).toBe('상한가요정')
    const n = suggestNickname()
    expect(STOCK_WORDS.some((w) => n.startsWith(w)) && PERSONAS.some((p) => n.includes(p))).toBe(true)
  })
  it('피해야 할 별명은 건너뛰고, 조합이 막히면 숫자를 붙인다', () => {
    expect(suggestNickname(() => 0, new Set(['상한가요정']))).toBe('상한가요정10')
  })
  it('여러 번 누르면 다른 별명이 나온다', () => {
    const names = new Set(Array.from({ length: 50 }, () => suggestNickname()))
    expect(names.size).toBeGreaterThan(40)
  })
})

describe('suggestUniqueNickname', () => {
  it('이미 쓰는 별명과 이미 보여 준 별명은 다시 주지 않는다', async () => {
    const used = new Set(['상한가요정', '상한가수집가'])
    const shown = new Set<string>()
    let k = 0
    const seq = [0, 0, 0, 0.034, 0, 0.034, 0, 0.07] // 상한가요정 → 상한가수집가 → 상한가장인 …
    const rand = () => seq[k++ % seq.length]
    const first = await suggestUniqueNickname(async (n) => !used.has(n), shown, rand)
    expect(used.has(first)).toBe(false)
    const second = await suggestUniqueNickname(async (n) => !used.has(n), shown, rand)
    expect(second).not.toBe(first)
    expect(used.has(second)).toBe(false)
  })
  it('서버에 물어볼 수 없어도 별명을 준다', async () => {
    const name = await suggestUniqueNickname(async () => Promise.reject(new Error('x')), new Set())
    expect(name).toMatch(NICK_RE)
  })
})
