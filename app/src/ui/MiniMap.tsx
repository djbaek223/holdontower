import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { BUILDINGS, type BuildingId } from '../config/buildings'
import { BUILDING_SIZE } from '../scene/layout'
import { quickMove } from '../scene/quickMove'
import { walkTo } from '../scene/townNav'
import { ISLAND, OBSTACLES, PATHS, isWalkable } from '../scene/townPlan'
import { cameraRig, player, useApp } from '../store'
import { ExpandIcon, CloseIcon } from './townUi'

/** 미니맵 한 변 (섬이 화면 방향으로 돌아가도 다 들어가는 크기, 월드 단위) */
const SPAN = Math.ceil(Math.hypot(ISLAND.halfX, ISLAND.halfZ) * 2) + 8
const R = ISLAND.corner
/** 건물이 아닌 시설 (빌딩 제외) */
const FACILITIES = OBSTACLES.slice(BUILDINGS.length).filter((o) => (o.x1 - o.x0) * (o.z1 - o.z0) > 30)

/**
 * 미니맵: 화면 방향(카메라가 바라보는 쪽이 위)에 맞춰 돌아간다.
 * 빌딩을 누르면 그 빌딩 입구로 빠른 이동, 땅을 누르면 그곳으로 걸어간다.
 * PC: 왼쪽 아래 늘 보임 (크게 보기 가능), 모바일: 지도 버튼으로 필요할 때만.
 */
export function MiniMap({ big, setBig, onClose }: { big: boolean; setBig: (v: boolean) => void; onClose?: () => void }) {
  const svg = useRef<SVGSVGElement>(null)
  const world = useRef<SVGGElement>(null)
  const me = useRef<SVGGElement>(null)
  const favorites = useApp((s) => s.favorites) ?? []
  const selected = useApp((s) => (s.selected?.kind === 'building' ? s.selected.id : null))

  // 매 프레임: 화면 방향으로 돌리고 내 위치 점을 옮긴다 (리렌더 없이)
  useEffect(() => {
    let raf = 0
    let lastAz = NaN
    const tick = () => {
      const az = cameraRig.azimuth
      if (az !== lastAz && world.current) {
        world.current.setAttribute('transform', `rotate(${(az * 180) / Math.PI})`)
        lastAz = az
      }
      me.current?.setAttribute('transform', `translate(${player.position.x.toFixed(2)} ${player.position.z.toFixed(2)})`)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const toWorld = (cx: number, cy: number) => {
    const m = world.current?.getScreenCTM()
    if (!svg.current || !m) return null
    const p = svg.current.createSVGPoint()
    p.x = cx
    p.y = cy
    const q = p.matrixTransform(m.inverse())
    return { x: q.x, z: q.y }
  }

  const onGround = (e: React.MouseEvent) => {
    const w = toWorld(e.clientX, e.clientY)
    if (!w || !isWalkable(w.x, w.z)) return
    useApp.getState().select(null)
    walkTo(new Vector3(w.x, 0, w.z))
    if (cameraRig.free) cameraRig.focusRequested = true
  }

  const goto = (id: BuildingId) => (e: React.MouseEvent) => {
    e.stopPropagation()
    quickMove(id)
  }

  const hw = BUILDING_SIZE.w / 2
  const hd = BUILDING_SIZE.d / 2
  return (
    <div className={`minimap ${big ? 'big' : ''}`} role="group" aria-label="미니맵">
      <svg ref={svg} viewBox={`${-SPAN / 2} ${-SPAN / 2} ${SPAN} ${SPAN}`} onClick={onGround}>
        <g ref={world}>
          <rect x={-ISLAND.halfX} y={-ISLAND.halfZ} width={ISLAND.halfX * 2} height={ISLAND.halfZ * 2} rx={R} className="mm-island" />
          {PATHS.map((r, i) => (
            <rect key={i} x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} className="mm-path" />
          ))}
          {FACILITIES.map((r, i) => (
            <rect key={i} x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} rx={1.5} className="mm-facility" />
          ))}
          <circle r={5} className="mm-fountain" />
          {BUILDINGS.map((b) => {
            const [x, z] = b.position
            const fav = favorites.includes(b.id)
            return (
              <g key={b.id} className={`mm-bldg ${selected === b.id ? 'sel' : ''}`} onClick={goto(b.id)}>
                <title>{`${b.name} 빌딩으로 이동`}</title>
                <rect x={x - hw} y={z - hd} width={hw * 2} height={hd * 2} rx={2.5} fill={b.brand.color} />
                {fav && (
                  // 별은 화면 방향과 상관없이 똑바로 보이게 빌딩 가운데에 원으로
                  <circle cx={x} cy={z} r={4.2} className="mm-fav" />
                )}
              </g>
            )
          })}
          <g ref={me} className="mm-me">
            <circle r={9} className="mm-me-halo" />
            <circle r={4.6} />
          </g>
        </g>
      </svg>
      <div className="minimap-tools">
        <button className="icon-btn" onClick={() => setBig(!big)} aria-label={big ? '미니맵 작게' : '미니맵 크게'} title={big ? '작게' : '크게'}>
          <ExpandIcon open={big} size={16} />
        </button>
        {onClose && (
          <button className="icon-btn" onClick={onClose} aria-label="미니맵 닫기">
            <CloseIcon size={16} />
          </button>
        )}
      </div>
    </div>
  )
}
