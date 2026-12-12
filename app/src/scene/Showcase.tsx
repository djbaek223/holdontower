import { useEffect, useMemo } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { MeshLambertMaterial, type OrthographicCamera } from 'three'
import { BUILDINGS } from '../config/buildings'
import { OfficeBuilding, bush } from './OfficeBuilding'
import { Prop, type Part } from './lowpoly'
import { BENCH, FLOWER_BED, LAMP, LAMP_GLOW, treeParts } from './props'
import { repeated, skyTexture, voxelTileTexture } from './patterns'

/**
 * 빌딩 쇼케이스 (?showcase): 삼성전자(왼쪽)·SK하이닉스(오른쪽) 사옥을 한 장면에 담은 렌더.
 * 게임과 같은 모델·조명·아이소메트릭 시점을 쓰고, 주변은 광장·잔디·나무 몇 그루·생울타리·화단·가로등·벤치만 둔다.
 * 빌딩 자산·참고 이미지를 만들 때 이 화면을 캡처한다.
 */

/** 게임 마을과 같은 시점 방향 (오른쪽 앞 위, 약 32도) */
const VIEW: [number, number, number] = [1, 0.95, 1.15]
const TARGET: [number, number, number] = [0, 2.5, 2]
/** 화면에서 같은 높이에 나란히 보이도록, 시점과 직각인 방향으로 벌려 놓는다 */
const SAMSUNG_AT: [number, number] = [-12, 10]
const SK_AT: [number, number] = [12, -10]

/** 받침 크기와 중심 */
const BASE = { x: 0, z: 2, w: 58, d: 50 }

type Rect = [number, number, number, number] // x0, x1, z0, z1
/** 베이지 광장: 두 빌딩 앞마당 + 둘을 잇는 길 + 앞으로 나가는 길 */
const PLAZA: Rect[] = [
  [SAMSUNG_AT[0] - 8, SAMSUNG_AT[0] + 8, SAMSUNG_AT[1] - 7, SAMSUNG_AT[1] + 14],
  [SK_AT[0] - 8, SK_AT[0] + 8, SK_AT[1] - 7, SK_AT[1] + 14],
  [-4.5, 4.5, 2, 7],
  [-2.2, 2.2, 7, BASE.z + BASE.d / 2],
  [SK_AT[0] - 1.8, SK_AT[0] + 1.8, SK_AT[1] + 14, BASE.z + BASE.d / 2], // SK하이닉스 정문 앞 보행로
]

const TREES: [number, number, 'round' | 'tall' | 'pine'][] = [
  [-24, 18, 'round'],
  [-6, -4, 'pine'],
  [1, -9, 'tall'],
  [25, -4, 'round'],
  [19, 15, 'pine'],
  [-9, 24, 'round'],
]
const HEDGES: [number, number, number, number][] = [
  // x, z, 폭(x), 깊이(z)
  [-6, 21.5, 4.5, 0.6],
  [6, 9.5, 4, 0.6],
  [-20.8, 15, 0.6, 6],
  [20.8, -2, 0.6, 6],
]
const PLANTERS: [number, number][] = [
  [-3.6, 12],
  [3.6, 24],
]
const LAMPS: [number, number][] = [
  [-3, 16],
  [3, 16],
  [-3, 24],
  [3, 24],
]
const BENCHES: [number, number, number][] = [
  [-3.4, 21, Math.PI / 2],
  [3.4, 21, -Math.PI / 2],
]

function FitCamera() {
  const camera = useThree((s) => s.camera) as OrthographicCamera
  const size = useThree((s) => s.size)
  useEffect(() => {
    const [vx, vy, vz] = VIEW
    camera.position.set(TARGET[0] + vx * 120, TARGET[1] + vy * 120, TARGET[2] + vz * 120)
    camera.lookAt(...TARGET)
    // 두 빌딩과 위쪽 하늘이 여유 있게 들어오도록
    camera.zoom = Math.min(size.width / 84, size.height / 54)
    camera.updateProjectionMatrix()
  }, [camera, size])
  return null
}

function Ground() {
  const plazaMat = useMemo(
    () => new MeshLambertMaterial({ map: repeated(voxelTileTexture('#efe3c8', '#d6c6a3'), 1, 1) }),
    [],
  )
  return (
    <>
      {/* 미니어처 받침: 잔디 윗면 + 흙 옆면 (게임 마을 섬과 같은 느낌) */}
      <mesh position={[BASE.x, -0.5, BASE.z]} receiveShadow>
        <boxGeometry args={[BASE.w, 1, BASE.d]} />
        <meshLambertMaterial color="#8fd16a" />
      </mesh>
      <mesh position={[BASE.x, -3.2, BASE.z]}>
        <boxGeometry args={[BASE.w - 0.6, 4.4, BASE.d - 0.6]} />
        <meshLambertMaterial color="#a8774c" />
      </mesh>
      <mesh position={[BASE.x, -5.6, BASE.z]}>
        <boxGeometry args={[BASE.w - 1.6, 0.6, BASE.d - 1.6]} />
        <meshLambertMaterial color="#8a5f3a" />
      </mesh>
      {/* 광장 (타일 크기가 일정하게 칸마다 반복 수를 맞춘다) */}
      {PLAZA.map(([x0, x1, z0, z1], i) => {
        const mat = plazaMat.clone()
        mat.map = repeated(voxelTileTexture('#efe3c8', '#d6c6a3'), (x1 - x0) / 4, (z1 - z0) / 4)
        return (
          <mesh key={i} position={[(x0 + x1) / 2, 0.02 + i * 0.002, (z0 + z1) / 2]} rotation={[-Math.PI / 2, 0, 0]} material={mat} receiveShadow>
            <planeGeometry args={[x1 - x0, z1 - z0]} />
          </mesh>
        )
      })}
      {/* 광장 테두리 연석 */}
      {PLAZA.slice(0, 2).map(([x0, x1, z0, z1], i) => (
        <Prop
          key={`curb${i}`}
          id={`sc-curb-${i}`}
          parts={[
            { k: 'box', p: [(x0 + x1) / 2, 0.08, z0], s: [x1 - x0, 0.16, 0.25], c: '#cbbd9c' },
            { k: 'box', p: [x0, 0.08, (z0 + z1) / 2], s: [0.25, 0.16, z1 - z0], c: '#cbbd9c' },
          ]}
          shadow={false}
        />
      ))}
    </>
  )
}

function Props() {
  const hedgeParts = useMemo<Part[]>(() => HEDGES.flatMap(([x, z, wx, wz], i) => bush(x, z, wx, wz, 0, i)), [])
  return (
    <>
      {TREES.map(([x, z, kind]) => (
        <Prop key={`t${x},${z}`} id={`tree-${kind}`} parts={treeParts(kind)} position={[x, 0, z]} />
      ))}
      <Prop id="sc-hedges" parts={hedgeParts} />
      {PLANTERS.map(([x, z]) => (
        <Prop key={`p${x},${z}`} id="flower-bed" parts={FLOWER_BED} position={[x, 0, z]} />
      ))}
      {LAMPS.map(([x, z]) => (
        <Prop key={`l${x},${z}`} id="lamp" parts={LAMP} glow={LAMP_GLOW} position={[x, 0, z]} />
      ))}
      {BENCHES.map(([x, z, r]) => (
        <Prop key={`b${x},${z}`} id="bench" parts={BENCH} position={[x, 0, z]} rotation={[0, r, 0]} />
      ))}
    </>
  )
}

export function Showcase() {
  const [samsung, sk] = [BUILDINGS.find((b) => b.id === 'samsung')!, BUILDINGS.find((b) => b.id === 'skhynix')!]
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <Canvas shadows orthographic dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ near: 1, far: 600, zoom: 10 }}>
        <primitive attach="background" object={skyTexture()} />
        {/* 게임 마을과 같은 따뜻한 오후 햇빛 + 하늘빛 환경광 */}
        <hemisphereLight args={['#e6f2ff', '#a8906a', 1.45]} />
        <directionalLight
          position={[-45, 95, 55]}
          intensity={2.1}
          color="#fff1d8"
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.06}
          shadow-radius={4}
          shadow-camera-left={-70}
          shadow-camera-right={70}
          shadow-camera-top={70}
          shadow-camera-bottom={-70}
          shadow-camera-near={1}
          shadow-camera-far={300}
        />
        <Ground />
        <Props />
        <group position={[SAMSUNG_AT[0], 0, SAMSUNG_AT[1]]}>
          <OfficeBuilding b={samsung} />
        </group>
        <group position={[SK_AT[0], 0, SK_AT[1]]}>
          <OfficeBuilding b={sk} />
        </group>
        <FitCamera />
      </Canvas>
    </div>
  )
}
