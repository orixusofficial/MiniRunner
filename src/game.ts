import { crossedCoin } from './coins'
import { levelConfig, obstaclePosition, PLAYER_LIMIT } from './levels'
import type { Level } from './levels'
import { crowdAfter } from './arithmetic'
import type { Skin } from './skins'
import { CROWD_SAMPLE_LIMIT, sampleCount } from './crowd-sampling'
import { Progress } from './progression'
import type { RunEvent } from './run-events'

export { crowdAfter } from './arithmetic'
export { PLAYER_LIMIT, TRACK_WIDTH } from './levels'
export type Phase = 'ready' | 'running' | 'battle' | 'victory' | 'defeat'

const firstLevel = levelConfig(1)
export const { finish: FINISH, coins: COINS } = firstLevel
export const ENEMY_COUNT = balancedRivals(firstLevel, 1)

function balancedRivals(level: Level, startingCrowd: number) {
  const target = level.rivals + Math.round(6 * Math.log2(startingCrowd))
  const bestFinish = level.gates.reduce((count, gate) => {
    const left = crowdAfter(count, gate.choices[0])
    const right = crowdAfter(count, gate.choices[1])
    return left > right ? left : right
  }, BigInt(startingCrowd))
  // An upgraded squad raises the stakes while the best route retains an obstacle-loss margin.
  return bestFinish > BigInt(target + 8) ? target : Math.max(1, Number(bestFinish) - 8)
}
export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function obstacleX(index: number, time: number) {
  return obstaclePosition(firstLevel.obstacles[index], index, time)
}

export function formation(index: number) {
  if (index === 0) return { x: 0, back: 0 }
  if (index < 3) return { x: (index === 1 ? -1 : 1) * .61, back: .63 }
  if (index < 6) return { x: (index - 4) * .68, back: 1.26 }
  const row = Math.floor((index - 6) / 7)
  const col = (index - 6) % 7
  const lateral = col === 0 ? 0 : Math.ceil(col / 2) * (col % 2 ? -1 : 1)
  return { x: lateral * .58, back: 1.9 + row * .49 + Math.abs(lateral) * .12 }
}

type Runner = { id: number; x: number; at: number }
type Notice = { id: number; text: string; kind: 'gain' | 'loss' | 'battle'; until: number }
type Hud = {
  phase: Phase
  count: bigint
  enemy: number
  progress: number
  notice: Notice | null
  level: number
  highestUnlocked: number
  runCoins: number
  totalCoins: number
  skin: Skin
}

const slots = Array.from({ length: CROWD_SAMPLE_LIMIT }, (_, index) => formation(index))

export class Run {
  phase: Phase = 'ready'
  time = 0
  at = 0
  x = 0
  target = 0
  runners: Runner[] = []
  count = 0n
  private clearBonus = 0
  enemy = 0
  rivalCount: number
  enemyAt = 0
  battleTime = 0
  battlePairs = 0
  gate = 0
  notice: Notice | null = null
  collectedCoins = new Set<number>()
  defeatsAtFinish = false
  private serial = 0
  private nearbyObstacles: { at: number; x: number; radius: number }[] = []
  private listeners = new Set<() => void>()
  private eventListeners = new Set<(event: RunEvent) => void>()
  private hud: Hud
  private course: Level
  private readonly progress: Progress

  constructor(progress = new Progress()) {
    this.progress = progress
    this.course = levelConfig(progress.highestUnlocked)
    this.enemyAt = this.course.finish + 13
    this.rivalCount = balancedRivals(this.course, this.progress.startingCrowd)
    this.resizeCrowd(BigInt(this.progress.startingCrowd))
    this.hud = {
      phase: 'ready', count: this.count, enemy: 0, progress: 0, notice: null,
      level: this.course.number, highestUnlocked: progress.highestUnlocked,
      runCoins: 0, totalCoins: progress.totalCoins, skin: progress.selectedSkin,
    }
  }

  get level() { return this.course }
  levelSnapshot = () => this.course
  skinSnapshot = () => this.progress.selectedSkin

  ownsSkin(skin: Skin) { return this.progress.ownsSkin(skin) }

  adRewardReadyAt() { return this.progress.adRewardReadyAt() }

  grantAdReward() {
    if (this.phase !== 'ready') return false
    const granted = this.progress.grantAdReward()
    this.publish()
    return granted
  }

  equipSkin(skin: Skin) {
    if (this.phase !== 'ready') return false
    const success = this.progress.equipSkin(skin)
    this.publish()
    return success
  }

  upgradeCrowd(expectedSize: number) {
    if (this.phase !== 'ready') return false
    const success = this.progress.upgradeCrowd(expectedSize)
    this.rivalCount = balancedRivals(this.course, this.progress.startingCrowd)
    this.resizeCrowd(BigInt(this.progress.startingCrowd))
    this.publish()
    return success
  }
  isCoinAvailable(index: number) {
    return !this.progress.hasCoin(this.course.number, index)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  subscribeEvents = (listener: (event: RunEvent) => void) => {
    this.eventListeners.add(listener)
    return () => { this.eventListeners.delete(listener) }
  }

  private emit(event: RunEvent) {
    this.eventListeners.forEach(listener => listener(event))
  }

  snapshot = () => this.hud

  private publish() {
    const progress = Math.min(100, Math.floor(this.at / this.course.finish * 100))
    const notice = this.notice && this.notice.until > this.time ? this.notice : null
    const level = this.course.number
    const highestUnlocked = this.progress.highestUnlocked
    const runCoins = this.collectedCoins.size + this.clearBonus
    const totalCoins = this.progress.totalCoins
    const skin = this.progress.selectedSkin
    if (this.hud.phase === this.phase && this.hud.count === this.count &&
        this.hud.enemy === this.enemy && this.hud.progress === progress && this.hud.notice === notice &&
        this.hud.level === level && this.hud.highestUnlocked === highestUnlocked &&
        this.hud.runCoins === runCoins && this.hud.totalCoins === totalCoins && this.hud.skin === skin) return
    this.hud = { phase: this.phase, count: this.count, enemy: this.enemy, progress, notice, level, highestUnlocked, runCoins, totalCoins, skin }
    this.listeners.forEach(listener => listener())
  }

  private reset(phase: 'ready' | 'running') {
    this.phase = phase
    this.time = this.at = this.x = this.target = this.gate = this.enemy = this.battleTime = this.battlePairs = 0
    this.enemyAt = this.course.finish + 13
    this.rivalCount = balancedRivals(this.course, this.progress.startingCrowd)
    this.notice = null
    this.defeatsAtFinish = false
    this.runners = []
    this.collectedCoins.clear()
    this.clearBonus = 0
    this.resizeCrowd(BigInt(this.progress.startingCrowd))
    this.emit(phase === 'ready' ? { type: 'ready' } : { type: 'start', position: [0, .1, 0] })
    this.publish()
  }

  start = () => this.reset('running')

  tryAgain = () => {
    if (this.phase === 'defeat') this.reset('ready')
  }

  nextLevel = () => {
    const next = this.course.number + 1
    if (this.phase !== 'victory' || !this.progress.isUnlocked(next)) return
    this.course = levelConfig(next)
    this.reset('ready')
  }

  steer(delta: number) {
    if (this.phase === 'running') this.target = clamp(this.target + delta, -PLAYER_LIMIT, PLAYER_LIMIT)
  }

  private resizeCrowd(count: bigint) {
    this.count = count
    const samples = sampleCount(count)
    if (samples < this.runners.length) this.runners.length = samples
    while (this.runners.length < samples) {
      const slot = slots[this.runners.length]
      this.runners.push({
        id: this.serial++,
        x: clamp(this.x + slot.x, -5.12, 5.12),
        at: this.at - slot.back,
      })
    }
  }

  private show(text: string, kind: Notice['kind']) {
    this.notice = { id: this.serial++, text, kind, until: this.time + 1.15 }
  }

  private follow(dt: number) {
    const leadBlend = 1 - Math.exp(-dt * 13)
    const crowdBlend = 1 - Math.exp(-dt * 8)
    const forwardBlend = 1 - Math.exp(-dt * 17)
    let rear = this.at
    this.runners.forEach((runner, index) => {
      const slot = slots[index]
      runner.x += (clamp(this.x + slot.x, -5.12, 5.12) - runner.x) * (index ? crowdBlend : leadBlend)
      runner.at += (this.at - slot.back - runner.at) * forwardBlend
      rear = Math.min(rear, runner.at)
    })
    return rear
  }

  step(dt: number, keyboard = 0) {
    if (this.phase !== 'running' && this.phase !== 'battle') return
    const { finish, speed, gates, coins, obstacles, number } = this.course
    this.time += dt
    if (this.phase === 'running') {
      this.steer(keyboard * dt * 12)
      this.x += (this.target - this.x) * (1 - Math.exp(-dt * 12))
      const previous = this.at
      const leadBefore = this.runners[0]
      const fromX = leadBefore?.x ?? this.x
      const fromAt = leadBefore?.at ?? previous
      this.at = Math.min(finish, this.at + dt * speed)
      let rear = this.follow(dt)
      const gate = gates[this.gate]
      if (gate && previous < gate.at && this.at >= gate.at) {
        const before = this.count
        const side = this.x >= 0 ? 1 : 0
        const choice = gate.choices[side]
        const count = crowdAfter(before, choice)
        this.resizeCrowd(count)
        if (count > before) rear = Math.min(rear, this.at - slots[this.runners.length - 1].back)
        this.emit({ type: 'gate', position: [this.x, .12, -gate.at], operator: choice[0], side, before, after: count })
        const difference = count - before
        if (difference) this.show(difference > 0n ? `+${difference}` : `−${-difference}`, difference > 0n ? 'gain' : 'loss')
        this.gate++
      }
      const leader = this.runners[0]
      if (leader) {
        coins.forEach((coin, index) => {
          if (!crossedCoin(coin, fromX, fromAt, leader.x, leader.at) || !this.isCoinAvailable(index)) return
          if (!this.progress.claimCoin(number, index)) return
          this.collectedCoins.add(index)
          this.emit({ type: 'coin', position: [coin.x, .74, -coin.at], index })
        })
      }

      const samplesBefore = this.runners.length
      let extraHits = 0
      let hitX = 0
      let hitDistance = 0
      let nearby = 0
      for (let j = 0; j < obstacles.length; j++) {
        const obstacle = obstacles[j]
        if (obstacle.at > this.at + .64) break
        if (obstacle.at < rear - .64) continue
        const hit = this.nearbyObstacles[nearby] ??= { at: 0, x: 0, radius: 0 }
        hit.at = obstacle.at
        hit.x = obstaclePosition(obstacle, j, this.time)
        hit.radius = obstacle.width / 2 + .17
        nearby++
      }
      // Each sample stands for an integer share of the crowd. Remainders go to the first samples.
      const sampleTotal = BigInt(samplesBefore)
      const remainder = nearby && samplesBefore ? Number(this.count % sampleTotal) : 0
      for (let i = nearby ? samplesBefore - 1 : -1; i >= 0; i--) {
        const runner = this.runners[i]
        for (let j = 0; j < nearby; j++) {
          const hit = this.nearbyObstacles[j]
          if (Math.abs(runner.at - hit.at) > .64 || Math.abs(runner.x - hit.x) > hit.radius) continue
          if (i < remainder) extraHits++
          hitX += runner.x
          hitDistance += runner.at
          this.runners.splice(i, 1)
          break
        }
      }
      const hits = samplesBefore - this.runners.length
      if (hits) {
        const lost = this.count / sampleTotal * BigInt(hits) + BigInt(extraHits)
        this.count -= lost
        const existing = this.notice?.kind === 'loss' && this.notice.until > this.time
          ? BigInt(this.notice.text.slice(1)) : 0n
        this.show(`−${lost + existing}`, 'loss')
        this.emit({ type: 'obstacle', position: [hitX / hits, .42, -hitDistance / hits], lost })
      }
      if (!this.count) {
        this.phase = 'defeat'
        this.emit({ type: 'defeat', position: [this.x, .65, -this.at], allies: 0n, rivals: 0 })
      } else if (this.at >= finish) {
        this.phase = 'battle'
        this.enemy = this.rivalCount
        this.resizeCrowd(this.count)
        this.show('Battle!', 'battle')
        this.emit({ type: 'battleStart', position: [0, .12, -finish - 6.65], allies: this.count, rivals: this.enemy })
      }
    } else {
      this.battleTime += dt
      this.x *= Math.exp(-dt * 5)
      this.at = Math.min(finish + 6.6, this.at + dt * 7.2)
      this.enemyAt = Math.max(finish + 6.65, this.enemyAt - dt * 7.2)
      this.follow(dt)
      const pairs = Math.floor(Math.max(0, this.battleTime - .9) * Math.max(23, this.rivalCount / 4.5))
      const remainingPairs = Math.min(pairs - this.battlePairs, this.enemy)
      const losses = this.count >= BigInt(remainingPairs) ? remainingPairs : Number(this.count)
      if (losses > 0) {
        const survivors = this.count - BigInt(losses)
        const fading = Math.max(0, this.runners.length - sampleCount(survivors))
        if (fading) this.runners.splice(0, fading)
        this.count = survivors
        this.enemy -= losses
        this.battlePairs += losses
        this.emit({ type: 'battleHit', position: [0, .67, -finish - 6.65], pairs: losses, allies: this.count, rivals: this.enemy })
      }
      if (!this.count || !this.enemy) {
        this.defeatsAtFinish = !this.count
        this.phase = this.count ? 'victory' : 'defeat'
        if (this.phase === 'victory') this.clearBonus = this.progress.finishLevel(number)
        this.emit({ type: this.phase, position: [0, .65, -finish - 6.65], allies: this.count, rivals: this.enemy })
      }
    }
    this.publish()
  }
}



