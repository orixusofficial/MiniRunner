export const AD_COINS = 50
export const AD_COOLDOWN_MS = 30_000

export type RewardResult = 'earned' | 'closed' | 'unavailable'

export interface RewardedAds {
  watch(signal: AbortSignal, onPresent: () => void): Promise<RewardResult>
}
