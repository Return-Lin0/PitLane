import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { trackLayout } from '../../lib/trackLayouts'

const CENTER = 500
const SCALE = 0.02

/** 从 SVG path 采样 300+ 个点（3D 世界坐标，平面铺在 XZ）。 */
function samplePath(d: string): THREE.Vector3[] {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', d)
  const total = path.getTotalLength()
  if (!total) return []
  const count = Math.max(300, Math.ceil(total / 3))
  const points: THREE.Vector3[] = []
  for (let i = 0; i < count; i++) {
    const p = path.getPointAtLength((i / count) * total)
    points.push(new THREE.Vector3((p.x - CENTER) * SCALE, 0, (p.y - CENTER) * SCALE))
  }
  return points
}

/** 沿闭合折线生成一条有宽度的带状几何体。 */
function buildRibbon(points: THREE.Vector3[], width: number): THREE.BufferGeometry {
  const n = points.length
  const positions: number[] = []
  const indices: number[] = []
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const before = new THREE.Vector3()
  const after = new THREE.Vector3()

  for (let i = 0; i < n; i++) {
    before.copy(points[(i - 1 + n) % n])
    after.copy(points[(i + 1) % n])
    tangent.copy(after).sub(before).normalize()
    normal.set(-tangent.z, 0, tangent.x)
    const left = points[i].clone().addScaledVector(normal, width / 2)
    const right = points[i].clone().addScaledVector(normal, -width / 2)
    positions.push(left.x, 0, left.z, right.x, 0, right.z)
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2
    const b = ((i + 1) % n) * 2
    indices.push(a, a + 1, b, a + 1, b + 1, b)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function checkerTexture(): THREE.CanvasTexture {
  const size = 16
  const canvas = document.createElement('canvas')
  canvas.width = size * 8
  canvas.height = size * 2
  const context = canvas.getContext('2d')
  if (context) {
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 2; j++) {
        context.fillStyle = (i + j) % 2 === 0 ? '#ffffff' : '#0a0a0d'
        context.fillRect(i * size, j * size, size, size)
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

interface TrackMapSceneProps {
  circuitId: string
  reducedMotion: boolean
  coarsePointer: boolean
}

export default function TrackMapScene({ circuitId, reducedMotion, coarsePointer }: TrackMapSceneProps) {
  const group = useRef<THREE.Group>(null)
  const resumeAt = useRef(0)

  const model = useMemo(() => {
    const layout = trackLayout(circuitId)
    const sampled = samplePath(layout.path)
    if (sampled.length < 8) return null
    const curve = new THREE.CatmullRomCurve3(sampled, true, 'centripetal', 0.5)
    const dense = curve.getPoints(320).slice(0, -1)
    return {
      road: buildRibbon(dense, 0.7),
      line: buildRibbon(dense, 0.12),
      start: dense[0].clone(),
      tangent: curve.getTangentAt(0),
      texture: checkerTexture(),
    }
  }, [circuitId])

  useEffect(() => {
    return () => {
      model?.road.dispose()
      model?.line.dispose()
      model?.texture.dispose()
    }
  }, [model])

  useFrame((_, delta) => {
    if (!group.current || reducedMotion) return
    if (performance.now() < resumeAt.current) return
    group.current.rotation.y += (coarsePointer ? 0.05 : 0.1) * Math.min(delta, 0.1)
  })

  if (!model) return null

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[8, 18, 10]} intensity={1.3} />
      <group ref={group}>
        <mesh geometry={model.road}>
          <meshStandardMaterial
            color="#202028"
            emissive="#0d0d12"
            emissiveIntensity={0.25}
            roughness={0.8}
            metalness={0.15}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={model.line} position={[0, 0.01, 0]}>
          <meshBasicMaterial color="#e10600" side={THREE.DoubleSide} />
        </mesh>
        <group
          position={[model.start.x, 0.03, model.start.z]}
          rotation={[0, Math.atan2(model.tangent.x, model.tangent.z), 0]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.6, 0.8]} />
            <meshBasicMaterial map={model.texture} side={THREE.DoubleSide} />
          </mesh>
        </group>
        <gridHelper args={[60, 60, '#1b1b22', '#101015']} position={[0, -0.05, 0]} />
      </group>
      <OrbitControls
        makeDefault
        enableDamping
        enablePan={false}
        enableRotate={!coarsePointer}
        minPolarAngle={0.25}
        maxPolarAngle={1.15}
        minDistance={8}
        maxDistance={32}
        onStart={() => {
          resumeAt.current = performance.now() + 4000
        }}
      />
    </>
  )
}
