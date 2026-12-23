import { COIN_LIMIT, coinTrail } from './coins'
import type { Coin } from './coins'
import { generateLevel } from './procedural-levels'
import type { Operation } from './arithmetic'

export type { Operation } from './arithmetic'
export type Gate = { at: number; choices: readonly [Operation, Operation] }
export type Obstacle = {
  at: number; x: number; width: number; travel: number; rate?: number; phase?: number
  motion?: 'sine' | 'triangle' | 'pulse'
  style?: 'barrier' | 'posts' | 'piston'
}
export type Level = {
  number: number
  finish: number
  speed: number
  rivals: number
  gates: readonly Gate[]
  obstacles: readonly Obstacle[]
  coins: readonly Coin[]
  surface: string
  arena: string
  enemyFormation?: 'wedge' | 'columns' | 'spread'
}

export const TRACK_WIDTH = 11
export const PLAYER_LIMIT = 4.7
const surfaces = ['#ffc026', '#ffaf1f', '#48dca9', '#ff923e', '#ffd553']
const arenas = ['#ff9f1a', '#ff8c21', '#33cbb4', '#ffba27', '#ff8d2b']

const gate = (at: number, left: Operation, right: Operation): Gate => ({ at, choices: [left, right] })

/** Side is the open lane. Even a slider at maximum extension leaves that lane clear. */
function hazard(at: number, open: -1 | 1, width: number, travel = 0, rate = 1.85): Obstacle {
  return { at, x: -open * (travel ? 2.25 : 2.75), width, travel, rate }
}

const tutorial: Level = {
  number: 1, finish: 131, speed: 8.7, rivals: 14, surface: surfaces[0], arena: arenas[0],
  gates: [
    gate(18, ['+', 6], ['×', 2]), gate(43, ['+', 8], ['×', 3]),
    gate(72, ['×', 2], ['÷', 2]), gate(108, ['−', 10], ['+', 7]),
  ],
  obstacles: [
    { at: 32, x: 2.75, width: 3.7, travel: 0 },
    { at: 59, x: 0, width: 2.05, travel: 3.55 },
    { at: 89, x: -2.75, width: 3.9, travel: 0 },
    { at: 121, x: 0, width: 1.8, travel: 3.6 },
  ],
  coins: [
    ...coinTrail('line', 25, -2.8),
    ...coinTrail('cluster', 50, 2.8),
    ...coinTrail('curve', 79, -2.8, 1),
    ...coinTrail('line', 113, 2.8),
  ],
}

function patternedCoins(gates: readonly Gate[], obstacles: readonly Obstacle[], number: number) {
  const coins: Coin[] = []
  const patterns = ['line', 'curve', 'cluster'] as const
  gates.forEach(({ at }, index) => {
    if (coins.length >= 25) return
    const next = obstacles.find(obstacle => obstacle.at > at && obstacle.at < at + 18)
    const side = next ? (next.x > 0 ? -1 : 1) : ((number + index) % 2 ? -1 : 1)
    const pattern = patterns[(number + index) % patterns.length]
    const start = at + (next && next.at < at + 11 ? 2.2 : 4.3)
    const trail = coinTrail(pattern, start, side * 2.85, side === 1 ? -1 : 1)
    coins.push(...trail.filter(coin => !next || coin.at < next.at - 1.75))
  })
  return coins.slice(0, COIN_LIMIT)
}

function makeLevel(number: number, finish: number, speed: number, rivals: number, gates: Gate[], obstacles: Obstacle[]): Level {
  const palette = (number - 1) % surfaces.length
  return { number, finish, speed, rivals, gates, obstacles, coins: patternedCoins(gates, obstacles, number), surface: surfaces[palette], arena: arenas[palette] }
}

const built = [
  tutorial,
  makeLevel(2, 149, 9.1, 23, [
    gate(17, ['+', 7], ['+', 4]), gate(41, ['×', 2], ['+', 6]), gate(67, ['÷', 2], ['+', 11]),
    gate(94, ['−', 8], ['×', 2]), gate(121, ['+', 7], ['÷', 3]),
  ], [
    hazard(29, 1, 3.6), hazard(53, -1, 2.4, 1.4), hazard(81, 1, 3.8),
    hazard(106, -1, 2.2, 1.5), hazard(136, 1, 3.4),
  ]),
  makeLevel(3, 165, 9.5, 32, [
    gate(17, ['+', 9], ['×', 2]), gate(40, ['+', 6], ['×', 2]), gate(63, ['+', 4], ['÷', 2]),
    gate(87, ['−', 4], ['+', 13]), gate(111, ['×', 3], ['+', 9]), gate(136, ['÷', 2], ['+', 11]),
  ], [
    hazard(29, -1, 2.4, 1.45), hazard(52, 1, 3.7), hazard(75, 1, 2.34, 1.55, 2.1),
    hazard(99, -1, 2.3, 1.55), hazard(123, -1, 3.9), hazard(148, 1, 2.5, 1.4), hazard(156, 1, 3.3),
  ]),
  makeLevel(4, 181, 10, 42, [
    gate(16, ['×', 2], ['+', 10]), gate(38, ['×', 2], ['+', 9]), gate(61, ['÷', 2], ['+', 5]),
    gate(84, ['+', 14], ['÷', 3]), gate(107, ['−', 12], ['×', 2]), gate(130, ['−', 9], ['÷', 2]),
    gate(153, ['+', 12], ['×', 2]),
  ], [
    hazard(27, 1, 3.9), hazard(49, -1, 2.5, 1.55), hazard(72, -1, 3.9), hazard(94, 1, 2.5, 1.55, 2.15),
    hazard(118, 1, 2.4, 1.65), hazard(140, -1, 3.95), hazard(165, 1, 2.5, 1.6), hazard(173, 1, 4.1),
  ]),
  makeLevel(5, 199, 10.5, 53, [
    gate(16, ['+', 10], ['×', 2]), gate(37, ['+', 12], ['×', 2]), gate(58, ['+', 5], ['÷', 2]),
    gate(79, ['÷', 2], ['+', 15]), gate(100, ['×', 2], ['+', 12]), gate(121, ['÷', 3], ['−', 8]),
    gate(142, ['+', 13], ['−', 4]), gate(165, ['+', 8], ['×', 2]),
  ], [
    hazard(26, -1, 2.4, 1.65, 2.15), hazard(47, -1, 4.1), hazard(68, 1, 2.6, 1.65, 2.2),
    hazard(89, -1, 4.1), hazard(110, 1, 2.5, 1.7, 2.2), hazard(131, 1, 4.2),
    hazard(152, -1, 2.55, 1.7, 2.25), hazard(176, 1, 4.2), hazard(184, 1, 2.5, 1.65),
  ]),
]

export function levelConfig(number: number): Level {
  if (!Number.isSafeInteger(number) || number < 1) throw new RangeError('Invalid level number')
  if (number <= built.length) return built[number - 1]

  return generateLevel(number)
}

export function obstaclePosition(obstacle: Obstacle, index: number, time: number) {
  if (!obstacle.travel) return obstacle.x
  const angle = time * (obstacle.rate ?? 1.85) + (obstacle.phase ?? index * 1.7)
  const sine = Math.sin(angle)
  const wave = obstacle.motion === 'triangle' ? Math.asin(sine) * 2 / Math.PI :
    obstacle.motion === 'pulse' ? Math.max(-1, Math.min(1, sine * 1.8)) : sine
  return obstacle.x + obstacle.travel * wave
}

