/**
 * 빌딩(종목) 설정. PRD 9장 buildings 테이블과 같은 모양.
 * - floorUnit: 1층 = 몇 원 (PRD 3장: 두 종목 모두 1만 원)
 * - mergedFloorMax: 통합 저층 상한 (이 층 이하는 모두 표시 층 1층)
 * - maxFloor: 빌딩 최고층. 넘으면 옥상(펜트하우스).
 *   PRD에 값이 없어 프로토타입용 임시값을 둔다 (오픈 이슈로 확정 필요).
 */
export type BuildingId =
  | 'samsung'
  | 'skhynix'
  | 'sksquare'
  | 'lges'
  | 'semco'
  | 'samsungbio'
  | 'hyundai'
  | 'samsunglife'
  | 'kbfinancial'
  | 'celltrion'

/** 사옥 모양 (design: 'corp', CorpBuilding.tsx) */
export type CorpShape = 'slab' | 'glass' | 'round' | 'curve' | 'terrace' | 'mid'

export interface BuildingConfig {
  id: BuildingId
  name: string
  /** 종목 코드 (KRX 6자리) */
  code: string
  /** 시세 조회용 Yahoo 심볼 (라운지 TV 주가 그래프) */
  ticker: string
  floorUnit: number
  mergedFloorMax: number
  maxFloor: number
  /** 마을 내 위치 (빌딩 중심 x, z) */
  position: [number, number]
  /** 회사 색: 간판 글씨·로비 간판 바탕 */
  brand: { color: string; /** 로비 간판 글씨 (기본 흰색) */ ink?: string }
  /** 외관 */
  style: {
    /**
     * 건물 모양 (층 수와 높이는 평단가 층과 무관)
     *  - office: Blender 로 만든 사옥 (삼성전자·SK하이닉스)
     *  - corp: 코드로 만든 사옥 (shape 로 모양을 고른다)
     *  - tower: 층 모듈을 층 수만큼 쌓은 타워 (예전 모양)
     */
    design?: 'tower' | 'office' | 'corp'
    shape?: CorpShape
    /** corp: 로비 위 층 수 */
    floors?: number
    /** 외벽 패턴 */
    wall: 'concrete' | 'brick'
    /** 층 사이 띠, 처마 */
    trim: string
    /** 창틀 */
    frame: string
    /** 로비 캐노피 모양 */
    canopy: 'dark' | 'stripe'
    roof: string
  }
}

export const BUILDINGS: BuildingConfig[] = [
  {
    id: 'samsung',
    name: '삼성전자',
    code: '005930',
    ticker: '005930.KS',
    floorUnit: 10_000,
    mergedFloorMax: 5,
    maxFloor: 30, // 평단 31만 원 이상은 옥상 (2단계 확정)
    position: [-34, -44.5],
    brand: { color: '#1e4fd6' },
    // 낮은 사무동: 흰 타일 + 파란 유리 커튼월 + 파란 간판 (OfficeBuilding)
    style: { design: 'office', wall: 'concrete', trim: '#a9adb3', frame: '#22252a', canopy: 'dark', roof: '#6b7078' },
  },
  {
    id: 'skhynix',
    name: 'SK하이닉스',
    code: '000660',
    ticker: '000660.KS',
    floorUnit: 10_000,
    mergedFloorMax: 100,
    maxFloor: 150, // 평단 151만 원 이상은 옥상 (2단계 확정)
    position: [40, -44.5],
    brand: { color: '#e8253d' },
    // 낮은 사무동: 회색 석재 1층 + 띠 유리 + 흰 간판대(SK 빨강·hynix 주황) (OfficeBuilding)
    style: { design: 'office', wall: 'brick', trim: '#e2d6cb', frame: '#22252a', canopy: 'stripe', roof: '#5a5f66' },
  },
  {
    id: 'sksquare',
    name: 'SK스퀘어',
    code: '402340',
    ticker: '402340.KS',
    floorUnit: 10_000,
    mergedFloorMax: 10,
    maxFloor: 60, // 프로토타입 임시값 (확정 필요)
    position: [-86, 29.5],
    brand: { color: '#e8253d' },
    // 회색 석재 틀 + 유리 7층 + 지붕 기계실
    style: { design: 'corp', shape: 'slab', floors: 6, wall: 'concrete', trim: '#c9c4bb', frame: '#3a3d42', canopy: 'dark', roof: '#7a7f86' },
  },
  {
    id: 'lges',
    name: 'LG에너지솔루션',
    code: '373220',
    ticker: '373220.KS',
    floorUnit: 10_000,
    mergedFloorMax: 20,
    maxFloor: 80,
    position: [-86, -44.5],
    brand: { color: '#a50034' },
    // 통유리 타워, 둥근 옥상 정원
    style: { design: 'corp', shape: 'glass', floors: 8, wall: 'concrete', trim: '#e8ecf1', frame: '#2b2f36', canopy: 'dark', roof: '#9aa3ad' },
  },
  {
    id: 'semco',
    name: '삼성전기',
    code: '009150',
    ticker: '009150.KS',
    floorUnit: 10_000,
    mergedFloorMax: 10,
    maxFloor: 60,
    position: [-86, 66.5],
    brand: { color: '#1e4fd6' },
    // 푸른 유리 타워 (모서리 흰 기둥)
    style: { design: 'corp', shape: 'glass', floors: 7, wall: 'concrete', trim: '#f4f6f9', frame: '#2b2f36', canopy: 'dark', roof: '#8d96a1' },
  },
  {
    id: 'samsungbio',
    name: '삼성바이오로직스',
    code: '207940',
    ticker: '207940.KS',
    floorUnit: 50_000,
    mergedFloorMax: 10,
    maxFloor: 50,
    position: [-34, 66.5],
    brand: { color: '#1e4fd6' },
    // 둥근 모서리 낮은 사옥, 가로 띠 유리, 옥상 정원
    style: { design: 'corp', shape: 'curve', floors: 4, wall: 'concrete', trim: '#f4f6f9', frame: '#2b2f36', canopy: 'dark', roof: '#a8b0ba' },
  },
  {
    id: 'hyundai',
    name: '현대자동차',
    code: '005380',
    ticker: '005380.KS',
    floorUnit: 10_000,
    mergedFloorMax: 15,
    maxFloor: 60,
    position: [34, -14.5],
    brand: { color: '#002c5f' },
    // 원통형 유리 타워
    style: { design: 'corp', shape: 'round', floors: 6, wall: 'concrete', trim: '#eef1f5', frame: '#2b2f36', canopy: 'dark', roof: '#9aa3ad' },
  },
  {
    id: 'samsunglife',
    name: '삼성생명',
    code: '032830',
    ticker: '032830.KS',
    floorUnit: 10_000,
    mergedFloorMax: 5,
    maxFloor: 40,
    position: [100, -44.5],
    brand: { color: '#1e4fd6' },
    // 층층이 물러나는 계단식 사옥
    style: { design: 'corp', shape: 'terrace', floors: 6, wall: 'concrete', trim: '#f4f6f9', frame: '#2b2f36', canopy: 'dark', roof: '#9aa3ad' },
  },
  {
    id: 'kbfinancial',
    name: 'KB금융',
    code: '105560',
    ticker: '105560.KS',
    floorUnit: 10_000,
    mergedFloorMax: 5,
    maxFloor: 40,
    position: [34, 66.5],
    brand: { color: '#ffbc00', ink: '#4a4237' },
    // 석재 + 유리 중층 사옥, 나무 루버
    style: { design: 'corp', shape: 'mid', floors: 4, wall: 'concrete', trim: '#d9d2c5', frame: '#3a3d42', canopy: 'dark', roof: '#8a8f96' },
  },
  {
    id: 'celltrion',
    name: '셀트리온',
    code: '068270',
    ticker: '068270.KS',
    floorUnit: 10_000,
    mergedFloorMax: 10,
    maxFloor: 50,
    position: [104, 29.5],
    brand: { color: '#0058a8' },
    // 흰 틀 + 푸른 유리 중층 사옥, 옥상 정원
    style: { design: 'corp', shape: 'mid', floors: 4, wall: 'concrete', trim: '#f4f6f9', frame: '#2b2f36', canopy: 'dark', roof: '#a8b0ba' },
  },
]

export function getBuilding(id: BuildingConfig['id']): BuildingConfig {
  const b = BUILDINGS.find((x) => x.id === id)
  if (!b) throw new Error(`unknown building: ${id}`)
  return b
}
