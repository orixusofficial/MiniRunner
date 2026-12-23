import { memo, useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { MathUtils, Vector3 } from 'three'
import type { Group } from 'three'
import { Crowd } from './Crowd'
import { obstaclePosition } from './levels'
import type { Gate as GateConfig, Level, Obstacle as ObstacleConfig } from './levels'
import { CoinField, CoinFlights } from './CoinVisuals'
import type { Run } from './game'
import { Block, Course, SceneryBatch } from './Course'
import { platformPaused } from './playgama'
import { RunnerEffectPass } from './effects/RunnerEffectPass'

const ENEMY = '#f22643'
const SKY = '#108cf6'
const positiveColors = ['#12c15c', '#7835f5']
const negativeColors = ['#f43a49', '#f87a12']
type Position = [number, number, number]
type Label = { position: Position; className: string; text: string; gate?: number }
function courseLabels(level: Level): Label[] {
  return [
    ...level.gates.flatMap((gate, index) => gate.choices.map(([op, value], side) => ({
      position: [side ? 2.75 : -2.75, 2.75, -gate.at + .31] as Position,
      className: 'gate-number',
      text: `${op}${value}`,
      gate: index,
    }))),
    { position: [0, 3.25, -level.finish - .54], className: 'finish-sign', text: 'FINISH' },
    { position: [0, 2.25, 0], className: 'enemy-label', text: 'RIVALS' },
  ]
}

const Gate = memo(function Gate({ gate, run }: { gate: GateConfig; run: Run }) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const visible = run.at < gate.at + .12 && run.at > gate.at - 37
    if (ref.current && ref.current.visible !== visible) ref.current.visible = visible
  })
  return (
    <group ref={ref} position={[0, 0, -gate.at]} visible={false}>
      {gate.choices.map(([operation], side) => {
        const x = side ? 2.75 : -2.75
        const color = operation === '÷' || operation === '−' ? negativeColors[side] : positiveColors[side]
        return (
          <group key={side} position={[x, 0, 0]}>
            <SceneryBatch pieces={[
              { position: [.12, .021, -.38], size: [5.38, .026, .68], color: '#df7f16' },
              { position: [0, .042, .73], size: [5.27, .056, 1.55], color },
              { position: [0, .065, 1.43], size: [5.17, .023, .075], color: '#fff177' },
              { position: [0, 3.4, .015], size: [4.85, .075, .49], color: '#fff463' },
              { position: [-2.58, 1.44, 0], size: [.22, 2.88, .34], color },
              { position: [2.58, 1.44, 0], size: [.22, 2.88, .34], color },
              { position: [-2.58, .16, 0], size: [.4, .31, .53], color },
              { position: [2.58, .16, 0], size: [.4, .31, .53], color },
            ]} />
            <mesh position={[0, 1.11, 0]}>
              <planeGeometry args={[5.11, 2.12]} />
              <meshBasicMaterial color={color} transparent opacity={.28} depthWrite={false} />
            </mesh>
            <RoundedBox args={[5.32, 1.33, .57]} radius={.18} smoothness={2} position={[0, 2.75, 0]}>
              <meshLambertMaterial color={color} />
            </RoundedBox>
          </group>
        )
      })}
    </group>
  )
})

function Obstacle({ obstacle, index, run }: { obstacle: ObstacleConfig; index: number; run: Run }) {
  const area = useRef<Group>(null)
  const body = useRef<Group>(null)
  const rail = obstacle.travel * 2 + obstacle.width + .22
  const posts = obstacle.style === 'posts'
  const piston = obstacle.style === 'piston'
  const color = posts ? '#f4511e' : piston ? '#9b28ff' : '#f62a35'
  useFrame(() => {
    const visible = obstacle.at > run.at - 14 && obstacle.at < run.at + 65
    if (area.current) area.current.visible = visible
    if (body.current && visible) body.current.position.x = obstaclePosition(obstacle, index, run.time)
  })
  return (
    <group ref={area} position={[0, 0, -obstacle.at]}>
      {obstacle.travel > 0 && (
        <SceneryBatch pieces={[
          { position: [obstacle.x, .021, 0], size: [rail, .04, 1.13], color: '#e37c17' },
          { position: [obstacle.x, .045, .48], size: [rail, .025, .055], color: '#ffe16a' },
          { position: [obstacle.x, .045, -.48], size: [rail, .025, .055], color: '#ffe16a' },
        ]} />
      )}
      <group ref={body} position={[obstaclePosition(obstacle, index, 0), 0, 0]}>
        <Block position={[0, .025, .16]} size={[obstacle.width + .28, .038, 1.39]} color="#cc6a18" />
        <RoundedBox args={[obstacle.width, posts ? .53 : .79, .91]} position={[0, posts ? .3 : .42, 0]} radius={.12} smoothness={2}>
          <meshLambertMaterial color={color} />
        </RoundedBox>
        <SceneryBatch pieces={Array.from({ length: Math.floor(obstacle.width / .46) }, (_, i) => ({
          position: [(i - (Math.floor(obstacle.width / .46) - 1) / 2) * .46, posts ? .3 : .43, .46],
          size: [.195, posts ? .35 : .62, .012], rotation: [0, 0, -.35], color: '#ffe041',
        }))} />
        {(posts || piston) && <SceneryBatch pieces={[-1, 1].map(side => ({
          position: [side * (obstacle.width / 2 - .21), posts ? .56 : .76, 0],
          size: [.38, posts ? .77 : .3, .65], color: posts ? '#ffd913' : '#f1a3ff',
        }))} />}
      </group>
    </group>
  )
}

function ProjectLabels({ run, level, labels, elements }: { run: Run; level: Level; labels: Label[]; elements: RefObject<(HTMLSpanElement | null)[]> }) {
  const point = useRef(new Vector3())
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld()
    labels.forEach((label, index) => {
      const el = elements.current[index]
      if (!el) return
      const enemy = label.className === 'enemy-label'
      const gate = label.gate === undefined ? null : level.gates[label.gate]
      const visible = gate ? run.at < gate.at + .12 && run.at > gate.at - 37
        : enemy ? run.at > level.finish - 21 && run.phase === 'running'
          : run.at > level.finish - 37 && run.at < level.finish
      if (el.hidden === visible) el.hidden = !visible
      if (!visible) return
      const p = point.current.set(...label.position)
      if (enemy) {
        p.z = -run.enemyAt
        const text = `${run.rivalCount} RIVALS`
        if (el.textContent !== text) el.textContent = text
      }
      const distance = p.distanceTo(camera.position)
      p.project(camera)
      const x = (p.x + 1) * size.width / 2
      const y = (1 - p.y) * size.height / 2
      const scale = size.height * (enemy ? 1.55 : 1.17) / (2 * Math.tan(MathUtils.degToRad(24.5)) * distance * 48)
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`
    })
  })
  return null
}

function Director({ run, keys }: { run: Run; keys: Set<string> }) {
  const focus = useRef({ x: 0, at: 0, distance: 12.6, height: 8.2, lookAhead: 9.6 })
  useFrame(({ camera, size }, delta) => {
    if (platformPaused()) return
    let budget = Math.min(delta, .18)
    const horizontal = Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a'))
    while (budget > 0) {
      const step = Math.min(budget, 1 / 60)
      run.step(step, horizontal)
      budget -= step
    }
    const f = focus.current
    const portrait = MathUtils.clamp((1.12 - size.width / size.height) / .65, 0, 1)
    const blend = 1 - Math.exp(-delta * 5.5)
    if (run.at < f.at - 4) {
      f.at = run.at
      f.x = 0
    }
    f.x += (run.x * .24 - f.x) * blend
    f.at += (run.at - f.at) * blend
    f.distance += (12.6 + portrait * 5.6 - f.distance) * blend
    f.height += (8.2 + portrait * 2.5 - f.height) * blend
    camera.position.set(f.x, f.height, -f.at + f.distance)
    const lookAhead = run.phase === 'ready' ? 2.8 - portrait * 1.2 : 5.8
    f.lookAhead += (lookAhead - f.lookAhead) * blend
    camera.lookAt(f.x * .57, .5, -f.at - f.lookAhead)
  }, -1)
  return null
}

function PixelBudget() {
  const size = useThree(state => state.size)
  const setDpr = useThree(state => state.setDpr)
  useEffect(() => {
    if (size.width && size.height) {
      setDpr(MathUtils.clamp(Math.sqrt(1_000_000 / (size.width * size.height)), .65, 1))
    }
  }, [setDpr, size.width, size.height])
  return null
}

const LevelCourse = memo(function LevelCourse({ run, level }: { run: Run; level: Level }) {
  return (
    <group>
      <Course run={run} level={level} />
      <CoinField run={run} level={level} />
      {level.gates.map(gate => <Gate key={gate.at} gate={gate} run={run} />)}
      {level.obstacles.map((obstacle, index) => <Obstacle key={obstacle.at} obstacle={obstacle} index={index} run={run} />)}
    </group>
  )
})

export const GameScene = memo(function GameScene({ run, keys, level, playerColor, coinOverlay, walletIcon }: {
  run: Run
  keys: Set<string>
  level: Level
  playerColor: string
  coinOverlay: RefObject<HTMLDivElement | null>
  walletIcon: RefObject<HTMLSpanElement | null>
}) {
  const labels = useMemo(() => courseLabels(level), [level])
  const elements = useRef<(HTMLSpanElement | null)[]>([])
  return (
    <>
      <Canvas
        aria-hidden="true"
        camera={{ fov: 49, near: .2, far: 115, position: [0, 8.2, 12.6] }}
        dpr={1}
        resize={{ scroll: false, debounce: 0 }}
        flat
        gl={{ antialias: false, powerPreference: 'high-performance', alpha: false }}
        fallback={<p className="graphics-error">Enable WebGL in your browser to play.</p>}
      >
        <color attach="background" args={[SKY]} />
        <fog attach="fog" args={[SKY, 49, 108]} />
        <hemisphereLight args={['#dcefff', '#514587', 1.6]} />
        <directionalLight color="#fff0cf" intensity={1.8} position={[-7, 12, 8]} />
        <PixelBudget />
        <Director run={run} keys={keys} />
        <ProjectLabels run={run} level={level} labels={labels} elements={elements} />
        <LevelCourse key={level.number} run={run} level={level} />
        <CoinFlights run={run} overlay={coinOverlay} icon={walletIcon} />
        <Crowd run={run} color={playerColor} />
        <Crowd run={run} color={ENEMY} hostile enemyFormation={level.enemyFormation} />
        <RunnerEffectPass run={run} />
      </Canvas>
      <div key={level.number} className="world-labels" aria-hidden="true">
        {labels.map((label, index) => (
          <span key={index} ref={el => { elements.current[index] = el }} hidden className={label.className}>{label.text}</span>
        ))}
      </div>
    </>
  )
})




