export type WorldPosition = readonly [x: number, y: number, z: number]
export type GateOperator = '+' | '−' | '×' | '÷'

export type RunEvent =
  | { type: 'ready' }
  | { type: 'start'; position: WorldPosition }
  | { type: 'gate'; position: WorldPosition; operator: GateOperator; side: 0 | 1; before: bigint; after: bigint }
  | { type: 'obstacle'; position: WorldPosition; lost: bigint }
  | { type: 'coin'; position: WorldPosition; index: number }
  | { type: 'battleStart'; position: WorldPosition; allies: bigint; rivals: number }
  | { type: 'battleHit'; position: WorldPosition; pairs: number; allies: bigint; rivals: number }
  | { type: 'victory' | 'defeat'; position: WorldPosition; allies: bigint; rivals: number }


