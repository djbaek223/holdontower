import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { OrthographicCamera } from 'three'
import { Town } from './Town'
import { Clouds } from './Clouds'
import { skyTexture } from './patterns'

/**
 * 첫 화면(별명 넣기) 배경: 마을 전체를 광장 위에서 천천히 한 바퀴 돌며 보여 준다.
 * 주민들이 길을 걸어 다니고, 위에 올린 카드가 잘 읽히도록 CSS 로 살짝 흐리게 한다 (.intro-backdrop).
 * 조작은 받지 않는다. 마을에 들어가면 이 캔버스는 사라지고 World 가 새로 그린다.
 */

/** 마을 화면과 같은 높이·기울기 (World 의 VIEW_DIR) */
const VIEW = { up: 0.95, out: Math.hypot(1, 1.15), yaw0: Math.atan2(1, 1.15) }
const ISLAND_SPAN = 320
/** 한 바퀴에 걸리는 시간 (초) */
const TURN_SECONDS = 150
/** 처음 화면이 열릴 때 약간 가까이에서 시작해 마을 전체로 물러난다 */
const INTRO_SECONDS = 3

/** 움직임 줄이기 설정이면 돌지 않고 멈춘 화면만 */
const REDUCED_MOTION = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const LOW_POWER = typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768)

function OrbitCamera() {
  const camera = useThree((s) => s.camera) as OrthographicCamera
  const size = useThree((s) => s.size)
  useFrame(({ clock }) => {
    // 세로 화면은 섬 좌우를 조금 잘라 크게 (마을 화면과 같은 규칙)
    const span = size.width < size.height ? ISLAND_SPAN * 0.62 : ISLAND_SPAN
    const fit = Math.min(size.width / span, size.height / (ISLAND_SPAN * 0.62))
    const t = clock.getElapsedTime()
    const ease = Math.min(1, t / INTRO_SECONDS)
    const settle = 1 - (1 - ease) ** 3
    // 세로 화면은 하늘만 넓게 남지 않도록 광장 쪽으로 더 다가간다
    const near = size.width < size.height ? 1.7 : 1.1
    const zoom = fit * (near + 0.6 * (1 - settle))
    if (Math.abs(camera.zoom - zoom) > 1e-4) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    const yaw = VIEW.yaw0 + (REDUCED_MOTION ? 0 : (t / TURN_SECONDS) * Math.PI * 2)
    const r = 100
    camera.position.set(Math.sin(yaw) * VIEW.out * r, VIEW.up * r, Math.cos(yaw) * VIEW.out * r)
    camera.lookAt(0, 0, 0)
  })
  return null
}

export function IntroBackdrop() {
  return (
    <div className="intro-backdrop" aria-hidden="true">
      <Canvas
        shadows
        // 흐리게 보이는 배경이라 해상도를 낮춰도 티가 나지 않는다 (배터리 절약)
        dpr={LOW_POWER ? 0.75 : 1}
        gl={{ antialias: false, powerPreference: 'low-power' }}
        orthographic
        camera={{ position: [100, 95, 115], zoom: 10, near: 1, far: 1200 }}
        style={{ pointerEvents: 'none' }}
      >
        <primitive attach="background" object={skyTexture()} />
        <hemisphereLight args={['#e6f2ff', '#a8906a', 1.35]} />
        <directionalLight
          position={[-100, 200, 120]}
          intensity={2.1}
          color="#fff1d8"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.06}
          shadow-camera-left={-175}
          shadow-camera-right={175}
          shadow-camera-top={175}
          shadow-camera-bottom={-175}
          shadow-camera-near={1}
          shadow-camera-far={520}
        />
        <Clouds />
        <Town npcs={LOW_POWER ? 28 : 40} />
        <OrbitCamera />
      </Canvas>
    </div>
  )
}
