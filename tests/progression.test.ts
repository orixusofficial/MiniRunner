import { expect, test } from 'bun:test'
import { coinTrail, crossedCoin } from '../src/coins'
import { crowdAfter, Run } from '../src/game'
import { levelConfig } from '../src/levels'
import { Progress, PROGRESS_KEY } from '../src/progression'
import { SKINS, SKIN_OPTIONS } from '../src/skins'
import { nextUpgradePrice } from '../src/starting-crowd'
import { CROWD_SAMPLE_LIMIT } from '../src/crowd-sampling'

const step = 1 / 120

function drive(run: Run, choose: (at: number) => number) {
  for (let i = 0; i < 7000 && ['running', 'battle'].includes(run.phase); i++) {
    run.steer(choose(run.at) - run.target)
    run.step(step)
  }
}

function decisions(level: number, startingCrowd: number) {
  const course = levelConfig(level)
  let crowd = startingCrowd
  const gates = course.gates.map(gate => {
    const left = crowdAfter(crowd, gate.choices[0])
    const right = crowdAfter(crowd, gate.choices[1])
    crowd = Math.max(left, right)
    return { at: gate.at, x: left >= right ? -4.5 : 4.5 }
  })
  const obstacles = course.obstacles.map(obstacle => ({ at: obstacle.at + (level <= 5 ? 5.4 : 8), x: obstacle.x > 0 ? -4.55 : 4.55 }))
  return [...gates, ...obstacles].sort((a, b) => a.at - b.at)
}

function win(run: Run) {
  if (run.level.number === 1) {
    drive(run, at => at < 36 ? -4 : at < 48 ? 4 : at < 81 ? -4 : 4)
    return
  }
  const moves = decisions(run.level.number, Number(run.count))
  drive(run, at => moves.find(move => at < move.at)?.x ?? moves.at(-1)!.x)
}

function memoryStorage(initial?: string) {
  let value = initial ?? null
  return {
    getItem: (key: string) => key === PROGRESS_KEY ? value : null,
    setItem: (_key: string, next: string) => { value = next },
  }
}

test('swept coins detect fast diagonal motion and respect the pickup radius', () => {
  expect(crossedCoin({ x: 0, at: 10 }, -2, 8, 2, 12)).toBe(true)
  expect(crossedCoin({ x: 0, at: 10 }, .91, 8, .91, 12)).toBe(false)
  expect(crossedCoin({ x: 0, at: 10 }, 0, 10, 0, 10)).toBe(true)
  expect(new Set(coinTrail('line', 16, -2).map(coin => coin.x)).size).toBe(1)
  expect(new Set(coinTrail('curve', 16, -2).map(coin => coin.x)).size).toBeGreaterThan(2)
  expect(new Set(coinTrail('cluster', 16, -2).map(coin => coin.x)).size).toBe(3)
})

test('balance survives refresh, retry never pays twice, and locked levels cannot start', () => {
  const storage = memoryStorage()
  const run = new Run(new Progress(storage))
  expect(run.snapshot()).toMatchObject({ level: 1, totalCoins: 0, highestUnlocked: 1 })
  run.nextLevel()
  expect(run.level.number).toBe(1)

  for (let attempt = 0; attempt < 2; attempt++) {
    run.start()
    run.steer(-2.8)
    while (run.at < 30) run.step(step)
    expect(run.snapshot()).toMatchObject({ totalCoins: 4, runCoins: attempt ? 0 : 4 })
  }
  const reloaded = new Run(new Progress(storage))
  expect(reloaded.snapshot()).toMatchObject({ level: 1, totalCoins: 4, runCoins: 0, phase: 'ready' })
  expect(reloaded.level.coins.slice(0, 4).every((_, index) => !reloaded.isCoinAvailable(index))).toBe(true)
  reloaded.start()
  drive(reloaded, () => 4)
  expect(reloaded.snapshot()).toMatchObject({ phase: 'defeat', level: 1, highestUnlocked: 1, totalCoins: 4 })
  reloaded.nextLevel()
  expect(reloaded.level.number).toBe(1)
  reloaded.start()
  expect(reloaded.snapshot()).toMatchObject({ phase: 'running', level: 1, runCoins: 0 })
})

test('Levels 1–5 are winnable consecutively and resume at the unlocked level', () => {
  const storage = memoryStorage()
  const run = new Run(new Progress(storage))
  run.start()
  for (let number = 1; number <= 5; number++) {
    expect(run.level.number).toBe(number)
    win(run)
    expect(run.snapshot()).toMatchObject({ level: number, phase: 'victory', progress: 100, highestUnlocked: number + 1 })
    run.nextLevel()
    expect(run.snapshot()).toMatchObject({ level: number + 1, phase: 'ready', runCoins: 0, count: 1n })
    run.start()
  }
  const reload = new Run(new Progress(storage))
  expect(reload.snapshot()).toMatchObject({ level: 6, highestUnlocked: 6, phase: 'ready', totalCoins: run.snapshot().totalCoins })
})

test('generated levels scale across speed, track length, hazards and rivals and remain solvable', () => {
  for (const number of [...Array.from({ length: 75 }, (_, index) => index + 6), 101, 999, 1000, 10000]) {
    const level = levelConfig(number)
    expect(level).toEqual(levelConfig(number))
    expect(level.gates.length).toBeGreaterThanOrEqual(8)
    expect(level.rivals).toBeGreaterThan(levelConfig(5).rivals)
    expect(level.obstacles.length).toBeGreaterThan(0)
    expect(level.speed).toBeGreaterThan(levelConfig(5).speed)
    expect(level.coins.length).toBeLessThanOrEqual(30)
    const progress = new Progress(memoryStorage(JSON.stringify({ highestUnlocked: number, claims: {} })))
    const run = new Run(progress)
    run.start()
    win(run)
    expect(run.snapshot()).toMatchObject({ level: number, phase: 'victory', highestUnlocked: number + 1 })
  }
})

test('invalid saves and storage failures still allow a new game', () => {
  expect(new Progress(memoryStorage('invalid json')).highestUnlocked).toBe(1)
  const broken = new Progress({ getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } })
  expect(broken.claimCoin(2, 0)).toBe(false)
  expect(broken.claimCoin(1, 0)).toBe(true)
  expect(broken.claimCoin(1, 0)).toBe(false)
  broken.finishLevel(1)
  expect(broken.highestUnlocked).toBe(2)
  expect(broken.totalCoins).toBe(13)
})


test('course layouts, gate order and motion patterns vary across difficulty bands', () => {
  const levels = Array.from({ length: 65 }, (_, index) => levelConfig(index + 1))
  const layout = (level: ReturnType<typeof levelConfig>) => JSON.stringify([
    level.finish,
    level.gates.map(gate => [gate.at, gate.choices]),
    level.obstacles.map(obstacle => [obstacle.at, obstacle.x, obstacle.style, obstacle.motion]),
  ])
  expect(new Set(levels.map(layout)).size).toBe(levels.length)
  expect(new Set(levels.slice(10).flatMap(level => level.obstacles.map(obstacle => obstacle.motion)))).toEqual(
    new Set(['sine', 'triangle', 'pulse']),
  )
  expect(new Set(levels.slice(20).map(level => level.enemyFormation)).size).toBe(3)
  expect(levels[49].speed).toBeGreaterThan(levels[9].speed)
  expect(levels[64].rivals).toBeGreaterThan(levels[5].rivals)
})

test('generated retry keeps the course and waits for explicit start with a persisted skin', () => {
  const storage = memoryStorage(JSON.stringify({ highestUnlocked: 17, claims: { 1: 1073741823, 2: 1073741823 }, skinReceipts: { white: 55 } }))
  const run = new Run(new Progress(storage))
  const course = run.level
  expect(run.snapshot()).toMatchObject({ skin: 'blue', totalCoins: 5 })
  run.equipSkin('white')
  expect(new Run(new Progress(storage)).skinSnapshot()).toBe('white')
  const events: string[] = []
  run.subscribeEvents(event => events.push(event.type))
  run.start()
  run.equipSkin('blue')
  expect(run.skinSnapshot()).toBe('white')
  drive(run, at => {
    const obstacle = course.obstacles.find(entry => at < entry.at + 1)
    return obstacle ? Math.sign(obstacle.x) * 2.65 : 0
  })
  expect(run.phase).toBe('defeat')
  run.tryAgain()
  expect(run.level).toBe(course)
  expect(run.snapshot()).toMatchObject({ level: 17, phase: 'ready', highestUnlocked: 17, skin: 'white' })
  run.step(1)
  expect(run.at).toBe(0)
  expect(events.at(-1)).toBe('ready')
  run.equipSkin('blue')
  run.start()
  expect(run.snapshot()).toMatchObject({ level: 17, phase: 'running', skin: 'blue' })
  expect(run.level).toBe(course)
  expect(new Run(new Progress(storage)).level).toEqual(course)
})

test('skin tiles charge the new price once and equip immediately; legacy colors stay owned', () => {
  const poor = new Progress()
  expect(poor.selectedSkin).toBe('blue')
  expect(poor.ownsSkin('blue')).toBe(true)
  expect(poor.equipSkin('red')).toBe(false)
  expect(poor.upgradeCrowd(1)).toBe(false)
  expect(poor.startingCrowd).toBe(1)

  const claims = { 1: 2 ** 30 - 1, 2: 2 ** 30 - 1, 3: 2 ** 30 - 1, 4: 2 ** 30 - 1 }
  const storage = memoryStorage(JSON.stringify({ highestUnlocked: 4, claims, skin: 'pink' }))
  const progress = new Progress(storage)
  const stale = new Progress(storage)
  expect(progress.ownsSkin('pink')).toBe(true)
  expect(progress.equipSkin('red')).toBe(true)
  expect(progress.selectedSkin).toBe('red')
  expect(progress.totalCoins).toBe(20)
  expect(stale.equipSkin('red')).toBe(true)
  expect(stale.totalCoins).toBe(20)
  expect(progress.equipSkin('yellow')).toBe(false)
  expect(progress.equipSkin('pink')).toBe(true)
  expect(new Progress(storage).selectedSkin).toBe('pink')
  expect(new Progress(storage).totalCoins).toBe(20)
})

test('every skin uses the specified price and remains owned after refresh', () => {
  const prices = [0, 100, 200, 300, 400, 500, 600, 700, 800, 800]
  const claims = Object.fromEntries(Array.from({ length: 150 }, (_, index) => [index + 1, 2 ** 30 - 1]))
  const storage = memoryStorage(JSON.stringify({ highestUnlocked: 150, claims }))
  for (const [index, skin] of SKIN_OPTIONS.entries()) {
    const progress = new Progress(storage)
    const before = progress.totalCoins
    expect(SKINS[skin].price).toBe(prices[index])
    expect(progress.equipSkin(skin)).toBe(true)
    expect(progress.totalCoins).toBe(before - prices[index])
    const reload = new Progress(storage)
    expect(reload.selectedSkin).toBe(skin)
    expect(reload.ownsSkin(skin)).toBe(true)
  }
})

test('crowd upgrades add one at 20, 30, 40, 50 and 60 coins, then persist into the next level', () => {
  const claims = Object.fromEntries(Array.from({ length: 10 }, (_, index) => [index + 1, 2 ** 30 - 1]))
  const storage = memoryStorage(JSON.stringify({ highestUnlocked: 12, claims }))
  const run = new Run(new Progress(storage))
  const originalRivals = run.rivalCount
  const prices = [20, 30, 40, 50, 60]
  let balance = 300
  for (const [extra, price] of prices.entries()) {
    expect(nextUpgradePrice(extra)).toBe(price)
    expect(run.upgradeCrowd(extra + 1)).toBe(true)
    balance -= price
    expect(run.snapshot()).toMatchObject({ totalCoins: balance, count: BigInt(extra + 2) })
    expect(run.upgradeCrowd(extra + 1)).toBe(false)
  }
  const reload = new Run(new Progress(storage))
  expect(reload.snapshot()).toMatchObject({ totalCoins: 100, count: 6n, phase: 'ready' })
  expect(reload.rivalCount).toBeGreaterThan(originalRivals)
  reload.start()
  win(reload)
  expect(reload.phase).toBe('victory')
  reload.nextLevel()
  expect(reload.snapshot()).toMatchObject({ count: 6n, level: 13, phase: 'ready' })
})

test('old crowd receipts migrate to permanent extras without changing the wallet', () => {
  const storage = memoryStorage(JSON.stringify({
    highestUnlocked: 5, claims: { 1: 2 ** 30 - 1, 2: 2 ** 30 - 1, 3: 2 ** 30 - 1, 4: 2 ** 30 - 1, 5: 2 ** 30 - 1 },
    startingCrowd: 4, crowdReceipts: { 4: 18, 10: 46 }, skin: 'red', skinReceipts: { red: 12 },
  }))
  const progress = new Progress(storage)
  expect(progress.startingCrowd).toBe(10)
  expect(progress.totalCoins).toBe(74)
  expect(progress.equipSkin('red')).toBe(true)
  expect(progress.totalCoins).toBe(74)
  expect(progress.upgradeCrowd(10)).toBe(false)
  expect(new Progress(storage).startingCrowd).toBe(10)
})

test('first-clear coin bonuses increase and cannot be paid twice', () => {
  const storage = memoryStorage()
  const progress = new Progress(storage)
  expect(progress.finishLevel(1)).toBe(12)
  expect(progress.finishLevel(1)).toBe(0)
  expect(progress.finishLevel(2)).toBe(12)
  expect(progress.finishLevel(3)).toBe(14)
  expect(new Progress(storage).totalCoins).toBe(38)
})

test('large crowds retain exact totals through gates, sampled collisions and the final battle', () => {
  const run = new Run(new Progress(memoryStorage(JSON.stringify({ highestUnlocked: 5 }))))
  let peak = 0n
  let battleAllies = 0n
  run.subscribeEvents(event => {
    if (event.type === 'gate') {
      expect(event.after).toBe(crowdAfter(event.before, run.level.gates[run.gate].choices[event.side]))
      if (event.after > peak) peak = event.after
      expect(run.runners.length).toBeLessThanOrEqual(CROWD_SAMPLE_LIMIT)
    }
    if (event.type === 'battleStart') battleAllies = event.allies
  })
  run.start()
  win(run)
  expect(peak).toBeGreaterThan(99n)
  expect(run.phase).toBe('victory')
  expect(run.snapshot().count).toBe(battleAllies - BigInt(run.rivalCount))
})

test('a barrier can remove a logically large crowd without spawning one proxy per runner', () => {
  const run = new Run(new Progress(memoryStorage(JSON.stringify({ highestUnlocked: 5 }))))
  const moves = decisions(5, 1)
  let beforeBarrier = 0n
  let losses = 0n
  run.subscribeEvents(event => {
    if (event.type === 'gate' && run.gate === run.level.gates.length - 1) beforeBarrier = event.after
    if (event.type === 'obstacle' && beforeBarrier) losses += event.lost
  })
  run.start()
  drive(run, at => at > 166 ? -2.8 : moves.find(move => at < move.at)?.x ?? 4.55)
  expect(beforeBarrier).toBeGreaterThan(99n)
  expect(losses).toBe(beforeBarrier)
  expect(run.snapshot()).toMatchObject({ phase: 'defeat', count: 0n })
})
