import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CapsuleGeometry, CircleGeometry, DynamicDrawUsage, Object3D, SphereGeometry } from 'three'
import type { InstancedMesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { formation } from './game'
import type { Run } from './game'
import { CROWD_SAMPLE_LIMIT } from './crowd-sampling'
import type { Level } from './levels'

const enemySlots = Array.from({ length: CROWD_SAMPLE_LIMIT }, (_, index) => formation(index))
const shadowShape = new CircleGeometry(1, 10).rotateX(-Math.PI / 2)
const headShape = new SphereGeometry(.169, 9, 7).scale(.93, 1.08, .95)
const limbShape = new CapsuleGeometry(.5, .42, 2, 7).scale(1, 1 / 1.42, 1)

function torsoGeometry() {
  const body = new CapsuleGeometry(.19, .21, 3, 9).scale(1, .78, .72)
  const position = body.attributes.position
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    position.setX(i, position.getX(i) * (1 + y * .83))
  }
  body.computeVertexNormals()
  const neck = new CapsuleGeometry(.086, .075, 2, 7).translate(0, .223, 0)
  const merged = mergeGeometries([body, neck])
  body.dispose()
  neck.dispose()
  return merged
}

const torsoShape = torsoGeometry()

function buildEnemySlots(formationStyle: Level['enemyFormation']) {
  if (!formationStyle) return enemySlots
  const columns = formationStyle === 'columns' ? 7 : 9
  return Array.from({ length: CROWD_SAMPLE_LIMIT }, (_, index) => {
    const col = index % columns - Math.floor(columns / 2)
    const row = Math.floor(index / columns)
    const x = col * (formationStyle === 'spread' ? .7 : .56)
    const back = row * .57 + (formationStyle === 'wedge' ? Math.abs(col) * .38 : row % 2 * .15)
    return { x, back }
  })
}

export function Crowd({ run, color, hostile = false, enemyFormation }: {
  run: Run; color: string; hostile?: boolean; enemyFormation?: Level['enemyFormation']
}) {
  const body = useRef<InstancedMesh>(null)
  const heads = useRef<InstancedMesh>(null)
  const limbs = useRef<InstancedMesh>(null)
  const shadows = useRef<InstancedMesh>(null)
  const pose = useRef(new Object3D())
  const motion = useRef({ stride: 0, cheer: 0, slump: 0, turn: 1 })
  const rivalSlots = useMemo(() => buildEnemySlots(enemyFormation), [enemyFormation])

  useFrame(({ clock }, delta) => {
    const torso = body.current
    const head = heads.current
    const parts = limbs.current
    const shadow = shadows.current
    if (!torso || !head || !parts || !shadow) return
    const transform = pose.current
    const enemiesVisible = run.at > run.level.finish - 21
    const opponents = run.battleTime > 0 || run.phase === 'battle' ? run.enemy : run.rivalCount
    const count = hostile ? (enemiesVisible ? Math.min(opponents, CROWD_SAMPLE_LIMIT) : 0) : run.runners.length
    torso.count = head.count = shadow.count = count
    parts.count = count * 4
    if (!count) return

    const weight = 1 - Math.exp(-delta * 10)
    const animation = motion.current
    const moving = run.phase === 'battle' || (!hostile && run.phase === 'running')
    const cheering = hostile ? run.phase === 'defeat' : run.phase === 'victory'
    const ready = run.phase === 'ready'
    animation.stride += (Number(moving) - animation.stride) * weight
    animation.cheer += (Number(cheering) - animation.cheer) * weight
    animation.slump += (Number(!hostile && run.phase === 'defeat') - animation.slump) * weight
    animation.turn += (Number(ready) - animation.turn) * weight

    const yaw = hostile ? Math.PI : animation.turn * 2.68
    const facingX = Math.sin(yaw)
    const facingZ = Math.cos(yaw)
    const t = clock.elapsedTime

    for (let i = 0; i < count; i++) {
      const runner = run.runners[i]
      const slot = rivalSlots[i]
      const x = hostile ? slot.x : runner.x
      const z = hostile ? -run.enemyAt - slot.back : -runner.at
      const seed = hostile ? i : runner.id
      const breath = Math.sin(t * 3.4 - i * .55)
      const step = Math.sin(t * 14.5 + seed * 2.39)
      const stride = step * animation.stride
      const jump = Math.max(0, Math.sin(t * 8.3 + i * .57)) * animation.cheer
      const lift = (Math.abs(step) * .053) * animation.stride + breath * .013 * (1 - animation.stride) +
        jump * .12 - animation.slump * .08
      const lean = -animation.stride * (.105 + .043 * step) + animation.slump * .29

      transform.rotation.set(0, 0, 0)
      transform.position.set(x + .035, .039, z + .06)
      transform.scale.set(.29, 1, .24)
      transform.updateMatrix()
      shadow.setMatrixAt(i, transform.matrix)

      transform.position.set(x - facingX * animation.stride * .034, .704 + lift, z - facingZ * animation.stride * .034)
      transform.rotation.set(lean, yaw, stride * .064, 'YXZ')
      transform.scale.set(1, 1, 1)
      transform.updateMatrix()
      torso.setMatrixAt(i, transform.matrix)

      transform.position.set(x - facingX * animation.stride * .077, 1.12 + lift, z - facingZ * animation.stride * .077)
      transform.rotation.set(lean * .45, yaw, stride * .035, 'YXZ')
      transform.updateMatrix()
      head.setMatrixAt(i, transform.matrix)

      for (let part = 0; part < 4; part++) {
        const arm = part < 2
        const side = part % 2 === 0 ? -1 : 1
        const swing = side * stride * (arm ? -.79 : .88) + (arm ? -animation.cheer * (2.27 + .28 * breath) : 0)
        const length = arm ? .416 : .52
        const distance = arm ? .169 : .223
        const spread = side * (arm ? .226 : .102)
        const front = -Math.sin(swing) * distance
        transform.position.set(x + facingZ * spread + facingX * front,
          (arm ? .843 : .52) + lift - Math.cos(swing) * distance,
          z - facingX * spread + facingZ * front)
        transform.rotation.set(swing, yaw, arm ? side * (.17 + animation.cheer * .18) : side * .05, 'YXZ')
        transform.scale.set(arm ? .109 : .148, length, arm ? .108 : .15)
        transform.updateMatrix()
        parts.setMatrixAt(i * 4 + part, transform.matrix)
      }
    }
    torso.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate =
      parts.instanceMatrix.needsUpdate = shadow.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={shadows} args={[shadowShape, undefined, CROWD_SAMPLE_LIMIT]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <meshBasicMaterial color="#862333" transparent opacity={.34} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </instancedMesh>
      <instancedMesh ref={body} name={hostile ? 'rival-crowd' : 'player-crowd'} args={[torsoShape, undefined, CROWD_SAMPLE_LIMIT]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <meshLambertMaterial color={color} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[headShape, undefined, CROWD_SAMPLE_LIMIT]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <meshLambertMaterial color={color} />
      </instancedMesh>
      <instancedMesh ref={limbs} args={[limbShape, undefined, CROWD_SAMPLE_LIMIT * 4]} count={0} frustumCulled={false} instanceMatrix-usage={DynamicDrawUsage}>
        <meshLambertMaterial color={color} />
      </instancedMesh>
    </>
  )
}


