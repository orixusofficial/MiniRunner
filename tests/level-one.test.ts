import { expect, test } from 'bun:test'
import { crowdAfter, ENEMY_COUNT, FINISH, obstacleX, PLAYER_LIMIT, Run } from '../src/game'

const tick = 1 / 120

function drive(run: Run, target: (distance: number) => number) {
  const gateCounts: number[] = []
  let battleStart = 0
  for (let i = 0; i < 2600 && (run.phase === 'running' || run.phase === 'battle'); i++) {
    run.steer(target(run.at) - run.target)
    const previousGate = run.gate
    run.step(tick)
    if (run.gate !== previousGate) gateCounts.push(Number(run.count))
    if (run.phase === 'battle' && battleStart === 0) {
      expect(run.enemy).toBe(ENEMY_COUNT)
      battleStart = Number(run.count)
    }
  }
  return { gateCounts, battleStart }
}

test('all gate operations use whole crowds and stop at zero', () => {
  expect(crowdAfter(5, ['+', 6])).toBe(11)
  expect(crowdAfter(5, ['×', 2])).toBe(10)
  expect(crowdAfter(11, ['×', 3])).toBe(33)
  expect(crowdAfter(11, ['+', 8])).toBe(19)
  expect(crowdAfter(19, ['÷', 2])).toBe(9)
  expect(crowdAfter(19, ['−', 10])).toBe(9)
  expect(crowdAfter(9, ['−', 10])).toBe(0)
  expect(crowdAfter(1, ['÷', 2])).toBe(0)
  expect(crowdAfter(99, ['×', 2])).toBe(198)
  expect(crowdAfter(198, ['×', 3])).toBe(594)
  expect(crowdAfter(594, ['+', 20])).toBe(614)
  expect(crowdAfter(9007199254740993n, ['×', 3])).toBe(27021597764222979n)
})

test('forward movement, bounded steering, and delayed followers', () => {
  const run = new Run()
  run.step(tick)
  expect(run.at).toBe(0)
  run.start()
  run.steer(-999)
  run.step(tick)
  expect(run.target).toBe(-PLAYER_LIMIT)
  expect(run.x).toBeGreaterThan(-PLAYER_LIMIT)
  expect(run.at).toBeGreaterThan(0)
  for (let i = 0; i < 120; i++) run.step(tick)
  expect(run.runners[0].x).toBeCloseTo(-PLAYER_LIMIT, 2)
  while (run.gate === 0) run.step(tick)
  expect(run.runners[4].at).toBeLessThan(run.runners[0].at)
  expect(run.runners.every(runner => Math.abs(runner.x) <= 5.12)).toBe(true)
})

test('static and moving obstacles reduce the crowd and can cause defeat', () => {
  const staticHit = new Run()
  staticHit.start()
  const fixed = drive(staticHit, () => 4)
  expect(fixed.gateCounts).toEqual([2])
  expect(staticHit.at).toBeGreaterThan(31)
  expect(staticHit.at).toBeLessThan(34)
  expect(staticHit.snapshot()).toMatchObject({ count: 0n, phase: 'defeat' })

  const movingHit = new Run()
  movingHit.start()
  expect(obstacleX(1, 0)).not.toBe(obstacleX(1, 1))
  const moving = drive(movingHit, at => at < 48 ? -4 : 4)
  expect(moving.gateCounts).toEqual([7, 15])
  expect(movingHit.at).toBeGreaterThan(58)
  expect(movingHit.at).toBeLessThan(62)
  expect(movingHit.snapshot()).toMatchObject({ count: 0n, phase: 'defeat' })
})

test('crowd growth, obstacle damage, victory, Next Level and restart', () => {
  const run = new Run()
  run.start()
  const result = drive(run, at => at < 36 ? -4 : at < 48 ? 4 : at < 81 ? -4 : 4)
  expect(result.gateCounts).toEqual([7, 21, 42, 49])
  expect(result.battleStart).toBeLessThan(49)
  expect(result.battleStart).toBeGreaterThan(ENEMY_COUNT)
  expect(run.snapshot()).toMatchObject({ phase: 'victory', count: BigInt(result.battleStart - ENEMY_COUNT), progress: 100, enemy: 0 })
  expect(run.snapshot().highestUnlocked).toBe(2)
  run.nextLevel()
  expect(run.level.number).toBe(2)
  run.start()
  expect(run.snapshot()).toMatchObject({ phase: 'running', progress: 0, count: 1n, enemy: 0 })
})

test('division can lead to a battle loss and subtraction can end the run', () => {
  const battle = new Run()
  battle.start()
  const outcome = drive(battle, at => at < 66 ? -4 : 4)
  expect(outcome.gateCounts).toEqual([7, 15, 7, 14])
  expect(outcome.battleStart).toBeGreaterThan(0)
  expect(battle.at).toBeGreaterThanOrEqual(FINISH)
  expect(battle.snapshot()).toMatchObject({ phase: 'defeat', count: 0n, enemy: ENEMY_COUNT - outcome.battleStart })

  const subtraction = new Run()
  subtraction.start()
  const result = drive(subtraction, at => at < 66 ? -4 : at < 98 ? 4 : -4)
  expect(result.gateCounts).toEqual([7, 15, 7, 0])
  expect(subtraction.snapshot()).toMatchObject({ phase: 'defeat', count: 0n, enemy: 0 })
})


