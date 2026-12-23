import { crowdAfter } from './arithmetic'
import type { Operation } from './arithmetic'
import { COIN_LIMIT, coinTrail } from './coins'
import type { Coin } from './coins'
import type { Gate, Level, Obstacle } from './levels'

type Lane = -1 | 1
const formations = ['wedge', 'columns', 'spread'] as const
const palettes = [
  ['#ffc026', '#ff9f1a'], ['#28dabc', '#009d9f'], ['#ff8e23', '#ffb323'],
  ['#ce80fa', '#a962ee'], ['#74e934', '#33bc64'], ['#ff81ac', '#ef4a92'],
] as const

function seededRandom(level: number) {
  let seed = (level ^ Math.imul(Math.floor(level / 0x100000000), 0x9e3779b1)) >>> 0
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let bits = Math.imul(seed ^ (seed >>> 15), seed | 1)
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61)
    return ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000
  }
}

export function generateLevel(number: number): Level {
  const random = seededRandom(number)
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const pick = <T>(choices: readonly T[]) => choices[int(0, choices.length - 1)]
  const lane = (): Lane => random() < .5 ? -1 : 1
  const band = number <= 10 ? 0 : number <= 20 ? 1 : number <= 50 ? 2 : 3
  const pressure = 1 - Math.exp(-(number - 5) / 51)
  const gates: Gate[] = []
  const obstacles: Obstacle[] = []
  const coins: Coin[] = []
  const gateCount = 8 + int(0, 1) + Number(band >= 2) + Number(band === 3 && random() < pressure)
  const rivals = 54 + Math.floor(pressure * 66) + band * 5 + int(0, 2)
  const recoveryTarget = rivals + Math.ceil(rivals * .36)
  const [surface, arena] = pick(palettes)
  let at = int(15, 20)
  let bestCrowd = 1
  let setbacks = 0

  const addObstacle = (distance: number, open: Lane, moving: boolean) => {
    const motion = band === 0 ? pick(['sine', 'triangle'] as const)
      : pick(['sine', 'triangle', 'pulse'] as const)
    obstacles.push({
      at: distance, x: -open * (moving ? 2.65 : 2.85),
      width: moving ? int(19, 26) / 10 : int(32, 42) / 10,
      travel: moving ? int(11, 17) / 10 : 0,
      rate: 1.7 + pressure + random() * .65,
      phase: random() * Math.PI * 2,
      motion,
      style: moving ? pick(['piston', 'barrier'] as const) : pick(['posts', 'barrier'] as const),
    })
  }

  for (let index = 0; index < gateCount; index++) {
    const bonus: Operation = ['+', int(7, 19)]
    const penalty: Operation = random() < .55 ? ['−', int(5, 16)] : ['÷', int(2, 3)]
    let choices: [Operation, Operation]
    if (index === 0) {
      choices = [['+', int(7, 12)], pick([['×', 2], ['+', int(3, 5)]] as const)]
    } else if (index === gateCount - 1) {
      choices = [bestCrowd < recoveryTarget / 2 ? ['+', recoveryTarget - bestCrowd] : bestCrowd < recoveryTarget ? ['×', 2] : bonus, penalty]
    } else if (index === gateCount - 2) {
      choices = [bestCrowd < recoveryTarget / 2 ? ['×', 3] : bonus, penalty]
    } else if (index >= 3 && bestCrowd >= 32 && setbacks < 1 + Number(band >= 2) && random() < .18 + pressure * .12) {
      setbacks++
      choices = [['−', int(5, Math.min(17, bestCrowd - 23))], ['÷', int(2, 4)]]
    } else {
      choices = random() < (bestCrowd < recoveryTarget ? .58 : .29)
        ? [bonus, ['×', int(2, band ? 3 : 2)]]
        : [bonus, index < 3 ? ['+', int(4, 7)] : penalty]
    }
    bestCrowd = Math.max(...choices.map(choice => crowdAfter(bestCrowd, choice)))
    gates.push({ at, choices: lane() === 1 ? choices : [choices[1], choices[0]] })

    const open = lane()
    const first = at + int(10, 13)
    const motif = index === gateCount - 1 ? int(1, 4 + band) : int(0, 4 + band)
    let last = first
    if (motif > 0) addObstacle(first, open, motif !== 1)
    if (motif >= 3) {
      const slalom = motif >= 5
      last += slalom ? int(14, 16) : int(4, 7)
      addObstacle(last, slalom ? (open === 1 ? -1 : 1) : open, motif % 2 === 0)
    }

    if (coins.length < COIN_LIMIT && (index === 0 || random() < .8)) {
      const pattern = pick(['line', 'curve', 'cluster'] as const)
      const trail = coinTrail(pattern, at + int(2, 4), open * int(22, 34) / 10, open === 1 ? -1 : 1)
      coins.push(...trail.filter(coin => coin.at < first - 1.5))
    }

    // Leave room for the back of the crowd to clear the previous hazard before changing lanes.
    at = motif === 0 ? at + int(17, 23) : last + int(13, 17 - Number(band >= 2))
  }

  return {
    number, finish: at + int(3, 7), speed: 10.55 + pressure * 1.2, rivals,
    gates, obstacles, coins: coins.slice(0, COIN_LIMIT), surface, arena,
    enemyFormation: pick(formations),
  }
}

