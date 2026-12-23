import { expect, test } from 'bun:test'
import { runEffects } from '../src/audio/cues'
import type { RunEvent, WorldPosition } from '../src/run-events'

const position: WorldPosition = [0, 0, 0]

test('gate audio follows the operation and the actual crowd delta', () => {
  const gate: Extract<RunEvent, { type: 'gate' }> = { type: 'gate', operator: '+', position, side: 0, before: 2n, after: 3n }
  expect(runEffects(gate)).toEqual(['add', 'grow'])
  expect(runEffects({ ...gate, operator: '×', after: 4n })).toEqual(['multiply', 'grow'])
  expect(runEffects({ ...gate, operator: '−', after: 1n })).toEqual(['subtract', 'shrink'])
  expect(runEffects({ ...gate, operator: '÷', after: 2n })).toEqual(['divide'])
})

test('collision audio distinguishes obstacle impacts from battle hits', () => {
  expect(runEffects({ type: 'obstacle', position, lost: 2n })).toEqual(['impact', 'shrink'])
  expect(runEffects({ type: 'battleHit', position, pairs: 1, allies: 3n, rivals: 2 })).toEqual(['hit'])
})
