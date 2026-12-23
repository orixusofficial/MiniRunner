export function nextUpgradePrice(extraPlayers: number) {
  return 20 + extraPlayers * 10
}

export function totalUpgradeCost(extraPlayers: number) {
  return extraPlayers * (15 + 5 * extraPlayers)
}
