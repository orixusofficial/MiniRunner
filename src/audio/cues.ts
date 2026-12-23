import type { RunEvent } from '../run-events'

export const effects = {
  start: ['start.wav'],
  coin: ['coin-1.wav', 'coin-2.wav', 'coin-3.wav'],
  add: ['gate-add.wav'],
  multiply: ['gate-multiply.wav'],
  subtract: ['gate-subtract.wav'],
  divide: ['gate-divide.wav'],
  grow: ['crowd-grow.wav'],
  shrink: ['crowd-shrink.wav'],
  impact: ['impact-1.wav', 'impact-2.wav', 'impact-3.wav'],
  battle: ['battle-start.wav'],
  hit: ['battle-hit-1.wav', 'battle-hit-2.wav', 'battle-hit-3.wav'],
  victory: ['victory.wav'],
  defeat: ['defeat.wav'],
  transition: ['level-transition.wav'],
  click: ['ui-click.wav'],
  shop: ['shop-open.wav'],
  skin: ['skin-select.wav'],
  purchase: ['skin-purchase.wav'],
  upgrade: ['crowd-upgrade.wav'],
  denied: ['ui-denied.wav'],
  adOpen: ['reward-open.wav'],
  adRequest: ['reward-request.wav'],
  adEarned: ['reward-earned.wav'],
  adClosed: ['reward-closed.wav'],
} as const

export type Effect = keyof typeof effects

export function runEffects(event: RunEvent): Effect[] {
  switch (event.type) {
    case 'ready': return ['transition']
    case 'start': return ['start']
    case 'coin': return ['coin']
    case 'obstacle': return ['impact', 'shrink']
    case 'battleStart': return ['battle']
    case 'battleHit': return ['hit']
    case 'victory': return ['victory']
    case 'defeat': return ['defeat']
    case 'gate': {
      const gate = { '+': 'add', '−': 'subtract', '×': 'multiply', '÷': 'divide' } as const
      const cues: Effect[] = [gate[event.operator]]
      if (event.after > event.before) cues.push('grow')
      if (event.after < event.before) cues.push('shrink')
      return cues
    }
  }
}
