import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Run } from '../game'
import type { RunEvent } from '../run-events'
import { markGameReady, platformPaused } from '../playgama'
import { EffekseerManager } from './EffekseerManager'

const GATE_COLORS = [[110, 255, 142, 255], [205, 123, 255, 255]] as const
const PENALTY_COLORS = [[255, 84, 108, 255], [255, 152, 56, 255]] as const

function playEvent(manager: EffekseerManager, event: RunEvent, run: Run, stamps: { hit: number; obstacle: number; foot: number; flank: number }) {
  switch (event.type) {
    case 'ready':
      manager.stop()
      break
    case 'start':
      manager.stop()
      stamps.hit = stamps.obstacle = -1
      stamps.foot = .15
      stamps.flank = 0
      manager.play('launch', event.position, { scale: .74 })
      break
    case 'gate': {
      const negative = event.operator === '÷' || event.operator === '−'
      const name = negative ? 'drain' : event.operator === '×' ? 'multiply' : 'growth'
      const color = (negative ? PENALTY_COLORS : GATE_COLORS)[event.side]
      manager.play(name, event.position, { color, scale: event.operator === '×' ? 1.16 : 1 })
      break
    }
    case 'obstacle':
      if (run.time - stamps.obstacle >= .11) {
        stamps.obstacle = run.time
        manager.play('impact', event.position, { scale: .85 + Number(event.lost > 5n ? 5n : event.lost) * .085 })
      }
      break
    case 'coin':
      manager.play('coin', event.position)
      break
    case 'battleStart':
      manager.play('launch', event.position, { scale: 1.15, color: [164, 207, 255, 255] })
      break
    case 'battleHit':
      if (run.time - stamps.hit >= .19) {
        stamps.hit = run.time
        const x = Math.sin(run.battlePairs * 2.1) * 1.1
        manager.play('clash', [x, event.position[1], event.position[2]], { rotation: [0, 0, x * .33] })
      }
      break
    case 'victory': {
      const [, y, z] = event.position
      manager.play('firework', [0, y + 1.24, z], { scale: 1.3 })
      manager.play('confetti', [0, y + 2.4, z], { delay: .14 })
      manager.play('firework', [-2.7, y + 2, z - 1.5], { scale: .82, color: [117, 215, 255, 255], delay: .2 })
      manager.play('firework', [2.6, y + 2.6, z - 1.2], { scale: .9, color: [255, 132, 225, 255], delay: .39 })
      break
    }
    case 'defeat':
      manager.play('defeat', event.position, { scale: event.rivals ? 1.35 : 1 })
      break
  }
}

export function RunnerEffectPass({ run }: { run: Run }) {
  const firstFrame = useRef(true)
  const renderer = useThree(state => state.gl)
  const setFrameloop = useThree(state => state.setFrameloop)
  const invalidate = useThree(state => state.invalidate)
  const managerRef = useRef<EffekseerManager | null>(null)
  const stamps = useRef({ hit: -1, obstacle: -1, foot: .15, flank: 0 })

  useEffect(() => {
    const canvas = renderer.domElement
    const attach = () => {
      const manager = new EffekseerManager(renderer, matchMedia('(pointer: coarse)').matches || innerWidth < 700)
      managerRef.current = manager
      canvas.setAttribute('data-effekseer', 'loading')
      void manager.prepare().then(() => {
        if (managerRef.current === manager) canvas.setAttribute('data-effekseer', 'ready')
      }, (error: unknown) => {
        if (managerRef.current !== manager) return
        canvas.setAttribute('data-effekseer', 'error')
        console.warn('Effekseer effects could not finish loading.', error)
      })
    }
    const detach = () => {
      managerRef.current?.dispose()
      managerRef.current = null
    }
    let idleTimer: number | undefined
    const showPreview = () => {
      setFrameloop('demand')
      // Keep the title-screen motion without drawing a full-speed menu.
      idleTimer = window.setInterval(() => {
        if (run.phase === 'ready' && !document.hidden) invalidate()
      }, 67)
    }
    if (run.phase === 'ready') showPreview()
    const unsubscribe = run.subscribeEvents(event => {
      if (event.type === 'start') {
        window.clearInterval(idleTimer)
        setFrameloop('always')
        invalidate()
      }
      if (event.type === 'ready') {
        showPreview()
        invalidate()
      }
      if (managerRef.current) playEvent(managerRef.current, event, run, stamps.current)
    })
    attach()
    canvas.addEventListener('webglcontextlost', detach)
    canvas.addEventListener('webglcontextrestored', attach)
    return () => {
      window.clearInterval(idleTimer)
      unsubscribe()
      canvas.removeEventListener('webglcontextlost', detach)
      canvas.removeEventListener('webglcontextrestored', attach)
      detach()
    }
  }, [invalidate, renderer, run, setFrameloop])

  useFrame(({ gl, scene, camera, size, frameloop }, delta) => {
    if (platformPaused() && !firstFrame.current) return
    const manager = managerRef.current
    const timing = stamps.current
    if (manager && run.phase === 'running' && run.time > timing.foot) {
      const index = timing.flank++ % Math.min(run.runners.length, 5)
      const foot = run.runners[index]
      if (foot) manager.play('dust', [foot.x, .09, -foot.at + .18], { decorative: true, scale: .8 + index * .075 })
      timing.foot = run.time + (size.width < 700 ? .42 : .36)
    }
    gl.render(scene, camera)
    if (firstFrame.current) {
      firstFrame.current = false
      requestAnimationFrame(markGameReady)
    }
    manager?.render(camera, delta)
    if ((run.phase === 'victory' || run.phase === 'defeat') && !manager?.needsFrame && frameloop === 'always') {
      setFrameloop('demand')
    }
  }, 1)

  return null
}



