import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Object3D, SphereGeometry } from 'three'
import type { Group } from 'three'
import { RoundedBox } from '@react-three/drei'
import { TRACK_WIDTH } from './levels'
import type { Level } from './levels'
import type { Run } from './game'

type Triple = [number, number, number]
type Piece = { position: Triple; size: Triple; color: string; rotation?: Triple }
type Shape = 'box' | 'orb' | 'crystal' | 'cone'

const blockGeometry = new BoxGeometry()
const orbGeometry = new SphereGeometry(1, 12, 6)

export function Block({ position, size, color, rotation }: Piece) {
  return (
    <mesh position={position} scale={size} rotation={rotation} geometry={blockGeometry}>
      <meshLambertMaterial color={color} />
    </mesh>
  )
}

export function SceneryBatch({ pieces, shape = 'box', geometry }: { pieces: Piece[]; shape?: Shape; geometry?: BufferGeometry }) {
  return (
    <instancedMesh args={[undefined, undefined, pieces.length]} geometry={geometry ?? (shape === 'box' ? blockGeometry : shape === 'orb' ? orbGeometry : undefined)} ref={mesh => {
      if (!mesh) return
      const pose = new Object3D()
      const color = new Color()
      pieces.forEach((piece, index) => {
        pose.position.set(...piece.position)
        pose.scale.set(...piece.size)
        pose.rotation.set(...(piece.rotation ?? [0, 0, 0]))
        pose.updateMatrix()
        mesh.setMatrixAt(index, pose.matrix)
        mesh.setColorAt(index, color.set(piece.color))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }}>
      {shape === 'crystal' && <octahedronGeometry args={[1, 0]} />}
      {shape === 'cone' && <coneGeometry args={[.5, 1, 7]} />}
      <meshLambertMaterial vertexColors={Boolean(geometry)} />
    </instancedMesh>
  )
}

function terrainGeometry(variant: number) {
  const segments = 18
  const profile = [
    [0, .17, '#9be855'], [.55, .13, '#79d741'], [.91, .048, '#5ab337'],
    [1, -.08, '#438a47'], [.97, -.19, '#977457'], [.85, -.40, '#82618f'],
    [.66, -.64, '#625082'], [.38, -.94, '#41396a'], [0, -1.10, '#352e58'],
  ] as const
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  for (const [row, [radius, height, tone]] of profile.entries()) {
    for (let segment = 0; segment < segments; segment++) {
      const angle = segment / segments * Math.PI * 2
      const wobble = 1 + .13 * Math.sin(3 * angle + variant) + .09 * Math.cos(5 * angle + variant * 2 + row * .39)
      positions.push(
        Math.cos(angle) * radius * wobble,
        height + radius * .06 * Math.sin(angle * 2 + row * .6 + variant),
        Math.sin(angle) * radius * wobble,
      )
      const color = new Color(tone).multiplyScalar(.92 + .08 * Math.cos(angle * 4 + variant + row))
      colors.push(color.r, color.g, color.b)
      if (row + 1 < profile.length) {
        const current = row * segments + segment
        const next = row * segments + (segment + 1) % segments
        indices.push(current, next, current + segments, next, next + segments, current + segments)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

const terrainShapes = [0, 1, 2].map(terrainGeometry)

function buildScenery(level: Level) {
  const { finish } = level
  const road: Piece[] = []
  const architecture: Piece[] = []
  const islands: Piece[][] = [[], [], []]
  const canopies: Piece[] = []
  const falls: Piece[] = []
  const foliage: Piece[] = []
  const clouds: Piece[][] = [[], []]
  const trees: Piece[] = []
  const waves: Piece[] = []
  for (const side of [-1, 1]) {
    for (let n = 0; n <= (finish + 8) / 3.15 + 2; n++) {
      const z = 8 - n * 3.15
      road.push({ position: [side * 5.36, .131, z], size: [.4, .2, 3.05], color: n % 2 ? '#6934f5' : '#fff06b' })
      road.push({ position: [side * 4.95, .018, z], size: [.08, .025, 2.93], color: '#fff094' })
      if (n % 3 === 0) {
        architecture.push({ position: [side * 5.25, -.55, z], size: [.92, .78, .48], color: '#5425c5' })
      }
    }
    for (let n = 0; n < Math.ceil((finish + 34) / 13.5); n++) {
      const variant = (n + (side > 0 ? 1 : 0)) % terrainShapes.length
      const z = 8 - n * 13.5 + side * 3.4 + Math.sin(n * 2.4) * 2.8
      const radius = 2.25 + (n * 7 % 11) * .15
      const x = side * (10 + n % 4 * 1.55 + radius * .28)
      const top = -.55 + n % 5 * .32
      islands[variant].push({
        position: [x, top, z], size: [radius, 2.65 + n % 4 * .47, radius * (variant === 1 ? .85 : 1.16)],
        color: ['#fff4e0', '#e0f8ff', '#fff2ff'][variant], rotation: [0, n * 1.17 + side, 0],
      })
      if (variant !== 1) {
        const treeX = x + side * .4
        const treeHeight = 1.2 + n % 3 * .35
        trees.push({ position: [treeX, top + .26 + treeHeight * .35, z], size: [.35, treeHeight, .35],
          color: '#a66e4a', rotation: [0, 0, side * .13] })
        const treeColor = variant === 2 ? ['#ff9661', '#ff598c', '#ffb367'] : ['#84dc38', '#49b96b', '#a7eb58']
        for (let crown = 0; crown < 3; crown++) {
          canopies.push({ position: [treeX + (crown - 1) * .52, top + treeHeight + (crown === 1 ? .4 : .14), z + (crown - 1) * .2],
            size: [1.22, 1.07 + crown % 2 * .23, 1.33], color: treeColor[crown] })
        }
      }
      for (let stone = 0; stone < (variant === 1 ? 4 : 2); stone++) {
        foliage.push({
          position: [x - side * (.5 + stone * .22), top + .50 + stone % 2 * .12, z + (stone - .5) * .42],
          size: [.31, .7 + (stone % 3) * .28, .34],
          color: ['#61edff', '#ab91ff', '#ffe870', '#fb79cb'][stone], rotation: [.18, stone, (stone - 1) * .22],
        })
      }
      if (n % 4 === (side > 0 ? 1 : 0)) {
        const ledgeZ = z + radius * (variant === 1 ? .7 : 1)
        falls.push(
          { position: [x, top - .89, ledgeZ], size: [.51, 2.68, .32], color: '#41cfff', rotation: [-.15, 0, .05] },
          { position: [x - .11, top - 1.16, ledgeZ + .13], size: [.17, 2.12, .13], color: '#c9f9ff', rotation: [-.15, 0, .05] },
        )
      }
      const layer = n % 2
      const cloudX = side * (15.8 + n % 5 * 3.1)
      const cloudY = layer ? 5.25 + n % 4 * .9 : 1 + n % 3 * .58
      const cloudZ = z - (layer ? 15 : 9)
      const spread = 1 + n % 4 * .23
      for (let puff = 0; puff < 4; puff++) {
        const offset = puff - 1.5
        const height = (1 - Math.abs(offset) * .25) * (1.7 + n % 3 * .25)
        clouds[layer].push({
          position: [cloudX + offset * spread * 1.04, cloudY + height * .22 + Math.sin(puff * 1.8 + n) * .3, cloudZ + Math.cos(puff * 1.7 + n) * .46],
          size: [2.25 * spread, height * spread, (1.7 + puff % 2 * .4) * spread],
          color: layer ? '#fff9f4' : '#d6efff',
        })
      }
    }
    for (let n = 0; n < Math.max(50, Math.ceil((finish + 16) / 3.4)); n++) {
      waves.push({
        position: [side * (6.9 + (n * 9 % 19)), -7.931, 11 - n * 3.4],
        size: [1.1 + n % 5 * .55, .012, .13 + n % 3 * .09],
        color: n % 3 ? '#05b1fa' : '#59dcff',
        rotation: [0, .08 * (n % 3), 0],
      })
    }
  }
  for (let at = 8; at < finish - 4; at += 2.7) {
    road.push({ position: [0, .012, -at], size: [.10, .019, .9], color: '#ffe986' })
  }
  for (let at = 3; at < finish - 6; at += 11) {
    for (const side of [-1, 1]) {
      road.push({ position: [side * 4.68, .011, -at], size: [.38, .019, .25], color: '#fa9217', rotation: [0, side * .55, 0] })
    }
  }
  if (level.enemyFormation) {
    for (const obstacle of level.obstacles) {
      const side = Math.sign(obstacle.x)
      // Color the deck around the staggered blocks without adding a draw call.
      const color = obstacle.travel ? '#7d39d8' : '#ea6328'
      road.push({ position: [side * 2.62, .015, -obstacle.at], size: [4.62, .022, 3.35], color })
      for (const offset of [-1.7, 1.7]) {
        road.push({ position: [side * 2.62, .033, -obstacle.at + offset], size: [4.62, .022, .12], color: '#fff177' })
      }
    }
  }
  for (let c = 0; c < 14; c++) {
    for (let r = 0; r < 2; r++) {
      const color = (c + r) % 2 ? '#30207f' : '#fff3a1'
      road.push({ position: [-5.107 + c * .786, .035, -finish + .37 - r * .74], size: [.786, .031, .74], color })
    }
  }
  return { road, architecture, islands, foliage, clouds, trees, waves, canopies, falls }
}

export function Course({ run, level }: { run: Run; level: Level }) {
  const { finish, surface, arena } = level
  const { road, architecture, islands, foliage, clouds, trees, waves, canopies, falls } = useMemo(() => buildScenery(level), [level])
  const finishArch = useRef<Group>(null)
  const lowClouds = useRef<Group>(null)
  const highClouds = useRef<Group>(null)
  const length = finish + 8
  const center = -length / 2 + 7
  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    if (lowClouds.current) lowClouds.current.position.x = Math.sin(time * .19) * .72
    if (highClouds.current) highClouds.current.position.x = Math.sin(time * .12 + 1.4) * 1.2
    if (finishArch.current) finishArch.current.visible = run.at < finish
  })
  return (
    <>
      <mesh position={[0, -7.99, -finish / 2]} scale={[340, .1, finish + 290]}>
        <boxGeometry />
        <meshBasicMaterial color="#078ce7" />
      </mesh>
      <mesh position={[.93, -7.925, center + .7]} scale={[13.1, .012, length + 2]}>
        <boxGeometry />
        <meshBasicMaterial color="#035bbd" transparent opacity={.52} depthWrite={false} />
      </mesh>
      <SceneryBatch pieces={waves} />
      {islands.map((pieces, index) => <SceneryBatch key={index} pieces={pieces} geometry={terrainShapes[index]} />)}
      <SceneryBatch pieces={trees} shape="cone" />
      <SceneryBatch pieces={foliage} shape="crystal" />
      <SceneryBatch pieces={canopies} shape="orb" />
      <SceneryBatch pieces={falls} shape="orb" />
      <group ref={lowClouds}><SceneryBatch pieces={clouds[0]} shape="orb" /></group>
      <group ref={highClouds}><SceneryBatch pieces={clouds[1]} shape="orb" /></group>

      <Block position={[0, -.8, center]} size={[11.52, 1.35, length]} color="#4c1cb5" />
      <Block position={[0, -.20, center]} size={[TRACK_WIDTH, .4, length]} color={surface} />
      <Block position={[0, -.88, 3.18]} size={[12.18, 1.47, 10.8]} color="#6623dd" />
      <Block position={[0, -.19, 3.18]} size={[12.15, .40, 10.8]} color={surface} />
      {[-1, 1].map(side => (
        <group key={side}>
          <Block position={[side * 5.39, -.17, center]} size={[.54, .47, length]} color="#9d45ff" />
          <Block position={[side * 5.75, -.14, 3.3]} size={[.42, .4, 10.32]} color="#fff163" />
          <Block position={[side * 5.76, -.34, center]} size={[.12, .08, length]} color="#bd66ff" />
        </group>
      ))}
      <SceneryBatch pieces={road} />
      <SceneryBatch pieces={architecture} />

      {[-2.7, 0, 2.7].map(x => (
        <group key={x} position={[x, .04, 1.7]}>
          {[-1, 1].map(side => (
            <Block key={side} position={[side * .27, 0, 0]} size={[.72, .022, .22]} rotation={[0, side * .69, 0]} color="#fff39a" />
          ))}
        </group>
      ))}

      <Block position={[0, -.71, -finish - 9]} size={[14.5, 1.28, 20.4]} color="#631ede" />
      <Block position={[0, -.14, -finish - 9]} size={[14.45, .28, 20.3]} color={arena} />
      <mesh position={[0, .026, -finish - 8]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.06, 4.32, 36]} />
        <meshBasicMaterial color="#ffe278" />
      </mesh>
      <group ref={finishArch} position={[0, 0, -finish - .8]}>
        {[-5.57, 5.57].map(x => (
          <group key={x} position={[x, 0, 0]}>
            <Block position={[0, 1.68, 0]} size={[.57, 3.36, .58]} color="#6926ed" />
            <Block position={[0, .32, 0]} size={[.85, .64, .84]} color="#ffce39" />
            <Block position={[0, 1.55, .3]} size={[.13, 2.01, .06]} color="#c785ff" />
          </group>
        ))}
        <RoundedBox args={[11.54, 1.02, .54]} radius={.17} smoothness={2} position={[0, 3.25, 0]}>
          <meshLambertMaterial color="#5e1cda" />
        </RoundedBox>
        <Block position={[0, 3.75, 0]} size={[10.82, .13, .52]} color="#ffe448" />
      </group>
    </>
  )
}


