import { expect, test } from 'bun:test'
import { COINS, ENEMY_COUNT, FINISH, Run } from '../src/game'
import type { RunEvent } from '../src/run-events'

const dt = 1 / 120

function replay(target: (at: number) => number) {
  const run = new Run()
  const events: RunEvent[] = []
  run.subscribeEvents(event => events.push(event))
  run.start()
  for (let i = 0; i < 3200 && (run.phase === 'running' || run.phase === 'battle'); i++) {
    run.steer(target(run.at) - run.target)
    run.step(dt)
  }
  return { run, events }
}

test('gate and impact cues report the actual outcome and world position', () => {
  const { run, events } = replay(() => 4)
  expect(events[0]).toMatchObject({ type: 'start', position: [0, .1, 0] })
  expect(events.find(event => event.type === 'gate')).toMatchObject({ operator: '×', side: 1, before: 1n, after: 2n })
  const hits = events.filter(event => event.type === 'obstacle')
  expect(hits.reduce((sum, event) => sum + event.lost, 0n)).toBe(2n)
  expect(hits.every(event => Math.abs(event.position[2] + 32) < .65)).toBe(true)
  expect(run.phase).toBe('defeat')
  expect(events.at(-1)).toMatchObject({ type: 'defeat', allies: 0n, rivals: 0 })
})

test('claimed coin emits once and never pays again after restart', () => {
  const run = new Run()
  const events: RunEvent[] = []
  const unsubscribe = run.subscribeEvents(event => events.push(event))
  for (let attempt = 0; attempt < 2; attempt++) {
    run.start()
    expect(run.collectedCoins.size).toBe(0)
    run.steer(COINS[0].x)
    while (run.at < 25.7) run.step(dt)
    expect(run.collectedCoins.has(0)).toBe(attempt === 0)
    expect(run.runners.length).toBe(7)
  }
  expect(events.filter(event => event.type === 'coin')).toEqual([
    { type: 'coin', position: [COINS[0].x, .74, -COINS[0].at], index: 0 },
  ])
  expect(run.snapshot()).toMatchObject({ totalCoins: 1, runCoins: 0 })
  unsubscribe()
  run.start()
  expect(events.filter(event => event.type === 'start')).toHaveLength(2)
})

test('battle reports both teams and emits one terminal cue', () => {
  const winner = replay(at => at < 36 ? -4 : at < 48 ? 4 : at < 81 ? -4 : 4)
  expect(winner.events.find(event => event.type === 'battleStart')).toMatchObject({ rivals: ENEMY_COUNT })
  expect(winner.events.filter(event => event.type === 'battleHit').reduce((sum, event) => sum + event.pairs, 0)).toBe(ENEMY_COUNT)
  expect(winner.events.filter(event => event.type === 'victory')).toHaveLength(1)
  expect(winner.events.at(-1)).toMatchObject({ type: 'victory', rivals: 0 })

  const loser = replay(at => at < 66 ? -4 : 4)
  expect(loser.events.find(event => event.type === 'gate' && event.operator === '÷')).toMatchObject({ before: 15n, after: 7n })
  expect(loser.events.at(-1)).toMatchObject({ type: 'defeat', allies: 0n, position: [0, .65, -FINISH - 6.65] })
})


