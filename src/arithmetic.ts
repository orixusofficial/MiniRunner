import type { GateOperator } from './run-events'

export type Operation = readonly [GateOperator, number]

export function crowdAfter(count: number, operation: Operation): number
export function crowdAfter(count: bigint, operation: Operation): bigint
export function crowdAfter(count: number | bigint, [operator, value]: Operation) {
  if (typeof count === 'number' && !Number.isSafeInteger(count)) throw new RangeError('Crowd count must be a safe integer or bigint')
  const initial = BigInt(count)
  const operand = BigInt(value)
  let result: bigint
  switch (operator) {
    case '+': result = initial + operand; break
    case '−': result = initial - operand; break
    case '×': result = initial * operand; break
    case '÷': result = initial / operand; break
  }
  if (result < 0n) result = 0n
  if (typeof count === 'bigint') return result
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Use bigint for large crowds')
  return Number(result)
}
