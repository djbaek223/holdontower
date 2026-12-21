import { useEffect } from 'react'
import { BUILDINGS, type BuildingId } from '../config/buildings'
import { api } from '../lib/api'
import { formatRoute, parseRoute, routeOf } from '../lib/route'
import { quickMove } from '../scene/quickMove'
import { useApp, type AppState } from '../store'

const known = (id: string) => BUILDINGS.some((b) => b.id === id)

const townBuilding = (s: AppState) => (s.selected?.kind === 'building' ? s.selected.id : s.nearBuilding)

function write(s: AppState) {
  const hash = formatRoute(routeOf({ insideBuilding: s.insideBuilding, atFloor: s.atFloor, townBuilding: townBuilding(s) }))
  if (hash === location.hash || (!hash && !location.hash)) return
  // 뒤로 가기 기록을 쌓지 않고 주소만 바꾼다
  history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`)
}

/**
 * 들어오자마자 주소의 위치로 돌려놓고(새로고침·공유 링크), 그 뒤로는 움직일 때마다 주소를 고친다.
 * 층은 본인 층일 때만 들어가고, 아니면 그 빌딩 로비로 간다.
 */
export function useRouteSync(ready: boolean) {
  useEffect(() => {
    if (!ready) return
    let alive = true
    let off = () => {}
    const start = () => {
      if (!alive) return
      write(useApp.getState())
      off = useApp.subscribe(write)
    }
    const r = parseRoute(location.hash, known)
    const st = useApp.getState()
    if (r.kind === 'town' || st.insideBuilding) start()
    else if (r.kind === 'near') {
      // 마을이 처음 그려진 다음에 옮겨야 카메라도 따라간다
      window.setTimeout(() => {
        quickMove(r.building as BuildingId)
        start()
      }, 0)
    } else {
      const id = r.building as BuildingId
      st.enter(id)
      if (r.kind === 'floor')
        api
          .getResidency(id)
          .then((res) => {
            if (alive && res && res.floor === r.floor && useApp.getState().insideBuilding === id)
              useApp.setState({ atFloor: r.floor, lobbyFrom: 'elevator' })
          })
          .catch(() => {})
          .finally(start)
      else start()
    }
    return () => {
      alive = false
      off()
    }
  }, [ready])
}
