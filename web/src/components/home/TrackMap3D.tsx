import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { trackLayout } from '../../lib/trackLayouts'
import TrackMapFallback from './TrackMapFallback'

const TrackMapScene = lazy(() => import('./TrackMapScene'))

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** 首页 3D 赛道地图：懒加载场景、WebGL 检测、视口外停渲染。 */
export default function TrackMap3D({ circuitId }: { circuitId: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [coarse] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [webgl] = useState(supportsWebGL)
  const layout = trackLayout(circuitId)

  useEffect(() => {
    const node = host.current
    if (!node) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.05,
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={host} className="h-full w-full">
      {!webgl ? (
        <TrackMapFallback path={layout.path} />
      ) : (
        <Suspense fallback={<TrackMapFallback path={layout.path} />}>
          <Canvas
            dpr={[1, 1.5]}
            camera={{ position: [0, 14, 16], fov: 40 }}
            gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
            frameloop={visible ? 'always' : 'never'}
          >
            <TrackMapScene circuitId={circuitId} reducedMotion={reduced} coarsePointer={coarse} />
          </Canvas>
        </Suspense>
      )}
    </div>
  )
}
