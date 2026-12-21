import { describe, expect, it } from 'vitest'
import { moveFavorite, parseFavorites, toggleFavorite } from './favorites'

describe('내 빌딩 바로가기', () => {
  it('저장 값 읽기: 없으면 null, 모르는 빌딩·중복·깨진 값은 걸러낸다', () => {
    expect(parseFavorites(null)).toBeNull()
    expect(parseFavorites('["samsung","nope","samsung","skhynix"]')).toEqual(['samsung', 'skhynix'])
    expect(parseFavorites('{')).toEqual([])
    expect(parseFavorites('"samsung"')).toEqual([])
  })
  it('추가·빼기', () => {
    expect(toggleFavorite(['samsung'], 'skhynix')).toEqual(['samsung', 'skhynix'])
    expect(toggleFavorite(['samsung', 'skhynix'], 'samsung')).toEqual(['skhynix'])
  })
  it('순서 바꾸기', () => {
    const l = ['samsung', 'skhynix', 'hyundai'] as const
    expect(moveFavorite([...l], 'hyundai', -1)).toEqual(['samsung', 'hyundai', 'skhynix'])
    expect(moveFavorite([...l], 'samsung', 1)).toEqual(['skhynix', 'samsung', 'hyundai'])
    expect(moveFavorite([...l], 'samsung', -1)).toEqual([...l])
    expect(moveFavorite([...l], 'hyundai', 1)).toEqual([...l])
  })
})
