import { describe, expect, it } from 'vitest'
import { choseong, matchAt, searchBuildings } from './buildingSearch'

const ids = (q: string) => searchBuildings(q).map((h) => h.building.id)

describe('빌딩 검색', () => {
  it('초성 추출', () => {
    expect([...'삼성전자'].map(choseong).join('')).toBe('ㅅㅅㅈㅈ')
    expect(choseong('A')).toBe('A')
  })
  it('종목명 앞부분이 먼저', () => {
    expect(ids('삼성')[0]).toBe('samsung')
    expect(ids('삼성')).toEqual(expect.arrayContaining(['samsung', 'semco', 'samsungbio', 'samsungcnt']))
    expect(ids('전기')).toEqual(['semco'])
  })
  it('초성으로', () => {
    expect(ids('ㅅㅅㅈㅈ')).toEqual(['samsung'])
    expect(ids('ㅅㅌㄹ')).toEqual(['celltrion'])
    expect(ids('ㅎㄷ')).toContain('hyundai')
  })
  it('초성과 글자를 섞어서, 치는 중인 음절도', () => {
    expect(ids('삼ㅅㅈㄱ')).toEqual(['semco'])
    expect(ids('셀트리')).toEqual(['celltrion'])
    expect(ids('현대자도')).toEqual(['hyundai'])
    expect(matchAt('삼성전자', '삼서')).toBe(0)
  })
  it('종목 코드와 티커', () => {
    expect(ids('005930')).toEqual(['samsung'])
    expect(ids('000660')).toEqual(['skhynix'])
    expect(ids('9150')).toEqual(['semco']) // 코드 중간도
  })
  it('줄임말·영문, 대소문자·공백 무시', () => {
    expect(ids('삼전')[0]).toBe('samsung')
    expect(ids('하닉')).toEqual(['skhynix'])
    expect(ids('SK 하이닉스')[0]).toBe('skhynix')
    expect(ids('Hynix')).toEqual(['skhynix'])
    expect(ids('kb')).toEqual(['kbfinancial'])
  })
  it('빈 검색어·없는 빌딩', () => {
    expect(ids('  ')).toEqual([])
    expect(ids('애플')).toEqual([])
  })
})
