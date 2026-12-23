export type Coin = { readonly x: number; readonly at: number }
type Pattern = 'line' | 'curve' | 'cluster'

export const COIN_LIMIT = 30

export function coinTrail(pattern: Pattern, at: number, x: number, direction: -1 | 1 = 1): Coin[] {
  switch (pattern) {
    case 'line':
      return Array.from({ length: 4 }, (_, index) => ({ x, at: at + index * 1.45 }))
    case 'curve':
      return Array.from({ length: 5 }, (_, index) => ({
        x: x + direction * Math.sin(Math.PI * index / 4) * 1.3,
        at: at + index * 1.5,
      }))
    case 'cluster':
      return [
        { x, at }, { x: x - .57, at: at + .75 }, { x: x + .57, at: at + .75 }, { x, at: at + 1.7 },
      ]
  }
}

/** Treat a runner's movement during a tick as a segment, including diagonal drags. */
export function crossedCoin(coin: Coin, fromX: number, fromAt: number, toX: number, toAt: number) {
  const radius = .84
  if (coin.at < Math.min(fromAt, toAt) - radius || coin.at > Math.max(fromAt, toAt) + radius) return false
  const dx = toX - fromX
  const dz = toAt - fromAt
  const length = dx * dx + dz * dz
  const projection = length > 0 ? ((coin.x - fromX) * dx + (coin.at - fromAt) * dz) / length : 0
  const t = Math.max(0, Math.min(1, projection))
  return (coin.x - fromX - dx * t) ** 2 + (coin.at - fromAt - dz * t) ** 2 <= radius * radius
}
