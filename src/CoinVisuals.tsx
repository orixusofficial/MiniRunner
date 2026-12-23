import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { DynamicDrawUsage, Object3D, Vector3 } from 'three'
import type { InstancedMesh } from 'three'
import type { Run } from './game'
import type { Level } from './levels'

export function CoinField({ run, level }: { run: Run; level: Level }) {
  const edge = useRef<InstancedMesh>(null)
  const face = useRef<InstancedMesh>(null)
  const stamp = useRef<InstancedMesh>(null)
  const pose = useRef(new Object3D())

  useFrame(({ clock }) => {
    const rim = edge.current
    const inset = face.current
    const mark = stamp.current
    if (!rim || !inset || !mark) return

    const t = clock.elapsedTime
    const transform = pose.current
    let count = 0
    level.coins.forEach((coin, index) => {
      if (coin.at < run.at - 3 || coin.at > run.at + 38 || !run.isCoinAvailable(index)) return
      transform.position.set(coin.x, .74 + Math.sin(t * 4 + coin.at * .48) * .095, -coin.at)
      transform.rotation.set(.06, t * 3 + coin.at * .11, -.13, 'YXZ')
      transform.rotateX(Math.PI / 2)
      transform.updateMatrix()
      rim.setMatrixAt(count, transform.matrix)
      inset.setMatrixAt(count, transform.matrix)
      transform.rotateY(Math.PI / 4)
      transform.updateMatrix()
      mark.setMatrixAt(count, transform.matrix)
      count++
    })
    rim.count = inset.count = mark.count = count
    if (count) {
      rim.instanceMatrix.needsUpdate = true
      inset.instanceMatrix.needsUpdate = true
      mark.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      <instancedMesh ref={edge} args={[undefined, undefined, level.coins.length]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <cylinderGeometry args={[.365, .365, .14, 18]} />
        <meshPhongMaterial color="#f49609" shininess={48} specular="#ffeda3" />
      </instancedMesh>
      <instancedMesh ref={face} args={[undefined, undefined, level.coins.length]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <cylinderGeometry args={[.271, .271, .154, 18]} />
        <meshPhongMaterial color="#ffdc43" shininess={64} specular="#fff7cc" />
      </instancedMesh>
      <instancedMesh ref={stamp} args={[undefined, undefined, level.coins.length]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <boxGeometry args={[.17, .17, .17]} />
        <meshLambertMaterial color="#fff39b" />
      </instancedMesh>
    </>
  )
}

export function CoinFlights({ run, overlay, icon }: {
  run: Run
  overlay: RefObject<HTMLDivElement | null>
  icon: RefObject<HTMLSpanElement | null>
}) {
  const camera = useThree(state => state.camera)

  useEffect(() => {
    const point = new Vector3()
    const active = new Map<Animation, HTMLElement>()
    let flash: Animation | undefined

    function clear() {
      for (const [animation, particle] of active) {
        animation.cancel()
        particle.remove()
      }
      active.clear()
      flash?.cancel()
    }

    function pulse(counter: HTMLElement) {
      flash?.cancel()
      flash = counter.animate([
        { transform: 'scale(1)', filter: 'brightness(1)' },
        { transform: 'scale(1.32)', filter: 'brightness(1.75)', offset: .28 },
        { transform: 'scale(1)', filter: 'brightness(1)' },
      ], { duration: 235, easing: 'ease-out' })
    }

    const unsubscribe = run.subscribeEvents(event => {
      if (event.type === 'start' || event.type === 'ready') clear()
      if (event.type !== 'coin') return
      const layer = overlay.current
      const counter = icon.current
      if (!layer || !counter) return
      if (active.size >= 8 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        pulse(counter)
        return
      }

      const frame = layer.getBoundingClientRect()
      const destination = counter.getBoundingClientRect()
      point.set(...event.position).project(camera)
      const fromX = Math.max(0, Math.min(frame.width, (point.x + 1) * frame.width / 2))
      const fromY = Math.max(0, Math.min(frame.height, (1 - point.y) * frame.height / 2))
      const toX = destination.x + destination.width / 2 - frame.x
      const toY = destination.y + destination.height / 2 - frame.y
      const particle = document.createElement('i')
      particle.className = 'coin-flight'
      layer.append(particle)
      const move = (x: number, y: number, angle: number, scale: number) =>
        `translate3d(${x}px,${y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
      const animation = particle.animate([
        { transform: move(fromX, fromY, -18, 1.25), opacity: 1, filter: 'brightness(1.55)' },
        { transform: move(fromX + (toX - fromX) * .27, fromY + (toY - fromY) * .27 - 38, 85, 1.05), opacity: 1, offset: .36 },
        { transform: move(toX, toY, 210, .48), opacity: 1, offset: .86 },
        { transform: move(toX, toY, 230, .7), opacity: 0, filter: 'brightness(2)' },
      ], { duration: 530, easing: 'cubic-bezier(.35,.07,.43,1)', fill: 'both' })
      active.set(animation, particle)
      animation.onfinish = () => {
        particle.remove()
        active.delete(animation)
        pulse(counter)
      }
    })

    return () => {
      unsubscribe()
      clear()
    }
  }, [camera, icon, overlay, run])

  return null
}

