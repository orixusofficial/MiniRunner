import { COIN_LIMIT } from './coins'
import { DEFAULT_SKIN, isSkin, SKINS } from './skins'
import type { Skin } from './skins'
import { nextUpgradePrice, totalUpgradeCost } from './starting-crowd'
import { AD_COINS, AD_COOLDOWN_MS } from './rewarded-ads'

export const PROGRESS_KEY = 'mini-runner.progress.v1'

type Save = {
  highestUnlocked: number
  claims: Record<string, number>
  skin: Skin
  skinReceipts: Partial<Record<Skin, number>>
  crowdReceipts: Record<string, number>
  extraPlayers: number
  clearCoins: number
  adCoins: number
  lastAdReward: number
}
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>
const maskLimit = (1 << COIN_LIMIT) - 1
const legacyCrowds: Record<string, number> = { 4: 18, 10: 46, 20: 90, 30: 145 }
const legacySkins = { blue: 0, red: 12, green: 16, pink: 20, purple: 24, orange: 28, yellow: 32, cyan: 38, black: 48, white: 55 }

function empty(): Save {
  return { highestUnlocked: 1, claims: {}, skin: DEFAULT_SKIN, skinReceipts: {}, crowdReceipts: {}, extraPlayers: 0, clearCoins: 0, adCoins: 0, lastAdReward: 0 }
}

function coinTotal(claims: Save['claims']) {
  let count = 0
  for (let mask of Object.values(claims)) {
    while (mask) {
      mask &= mask - 1
      count++
    }
  }
  return count
}

function receiptTotal(receipts: Partial<Record<string, number>>) {
  return Object.values(receipts).reduce<number>((total, cost) => total + (cost ?? 0), 0)
}

function legacyExtras(receipts: Save['crowdReceipts']) {
  return Math.max(1, ...Object.keys(receipts).map(Number)) - 1
}

function balanceOf(save: Save) {
  const upgrades = totalUpgradeCost(save.extraPlayers) - totalUpgradeCost(legacyExtras(save.crowdReceipts))
  return Math.max(0, coinTotal(save.claims) + save.clearCoins + save.adCoins -
    receiptTotal(save.skinReceipts) - receiptTotal(save.crowdReceipts) - upgrades)
}

export class Progress {
  private save: Save
  private balance: number
  private readonly storage?: StorageAccess

  constructor(storage?: StorageAccess) {
    this.storage = storage
    this.save = this.read()
    this.balance = balanceOf(this.save)
  }

  static browser() {
    try {
      return new Progress(window.localStorage)
    } catch {
      return new Progress()
    }
  }

  get highestUnlocked() { return this.save.highestUnlocked }
  get totalCoins() { return this.balance }
  get selectedSkin() { return this.save.skin }
  get startingCrowd() { return this.save.extraPlayers + 1 }

  adRewardReadyAt() {
    this.mergeStored()
    return this.save.lastAdReward ? this.save.lastAdReward + AD_COOLDOWN_MS : 0
  }

  grantAdReward(now = Date.now()) {
    if (now < this.adRewardReadyAt()) return false
    this.save.adCoins += AD_COINS
    this.save.lastAdReward = now
    this.balance += AD_COINS
    this.persist()
    return true
  }

  ownsSkin(skin: Skin) { return skin === DEFAULT_SKIN || this.save.skinReceipts[skin] !== undefined }

  equipSkin(skin: Skin) {
    if (!isSkin(skin)) return false
    this.mergeStored()
    if (!this.ownsSkin(skin)) {
      const { price } = SKINS[skin]
      if (price > this.balance) return false
      this.save.skinReceipts[skin] = price
      this.balance -= price
    }
    this.save.skin = skin
    this.persist()
    return true
  }

  upgradeCrowd(expectedSize: number) {
    this.mergeStored()
    if (expectedSize !== this.startingCrowd) return false
    const price = nextUpgradePrice(this.save.extraPlayers)
    if (price > this.balance || !Number.isSafeInteger(totalUpgradeCost(this.save.extraPlayers + 1))) return false
    this.save.extraPlayers++
    this.balance -= price
    this.persist()
    return true
  }

  isUnlocked(level: number) {
    return Number.isSafeInteger(level) && level > 0 && level <= this.highestUnlocked
  }

  hasCoin(level: number, index: number) {
    return !!(this.save.claims[level] & (1 << index))
  }

  claimCoin(level: number, index: number) {
    if (!this.isUnlocked(level) || !Number.isInteger(index) || index < 0 || index >= COIN_LIMIT) return false
    this.mergeStored()
    if (this.hasCoin(level, index)) return false
    this.save.claims[level] = (this.save.claims[level] ?? 0) | (1 << index)
    this.balance = balanceOf(this.save)
    this.persist()
    return true
  }

  finishLevel(level: number) {
    if (!this.isUnlocked(level)) return 0
    this.mergeStored()
    const next = level + 1
    if (!Number.isSafeInteger(next) || next <= this.highestUnlocked) return 0
    const reward = 12 + Math.min(24, Math.floor((level - 1) / 2) * 2)
    this.save.highestUnlocked = next
    this.save.clearCoins += reward
    this.balance += reward
    this.persist()
    return reward
  }

  private read(): Save {
    try {
      const value = JSON.parse(this.storage?.getItem(PROGRESS_KEY) ?? 'null') as Partial<Save> | null
      const save = empty()
      if (!value || !Number.isSafeInteger(value.highestUnlocked) || Number(value.highestUnlocked) < 1) return save
      save.highestUnlocked = Number(value.highestUnlocked)
      for (const [key, mask] of Object.entries(value.claims ?? {})) {
        const level = Number(key)
        if (Number.isSafeInteger(level) && level >= 1 && level <= save.highestUnlocked &&
            key === String(level) && Number.isInteger(mask) && mask >= 0 && mask <= maskLimit) save.claims[level] = mask
      }
      for (const [skin, price] of Object.entries(value.skinReceipts ?? {})) {
        if (isSkin(skin) && skin !== DEFAULT_SKIN && (price === 0 || price === legacySkins[skin] || price === SKINS[skin].price)) {
          save.skinReceipts[skin] = price
        }
      }
      for (const [size, price] of Object.entries(value.crowdReceipts ?? {})) {
        if (Object.hasOwn(legacyCrowds, size) && price === legacyCrowds[size]) save.crowdReceipts[size] = price
      }
      const extras = value.extraPlayers ?? 0
      save.extraPlayers = Math.max(legacyExtras(save.crowdReceipts),
        Number.isSafeInteger(extras) && extras >= 0 && Number.isSafeInteger(totalUpgradeCost(extras)) ? extras : 0)
      const bonus = value.clearCoins ?? 0
      const adCoins = value.adCoins ?? 0
      const lastAdReward = value.lastAdReward ?? 0
      if (Number.isSafeInteger(adCoins) && adCoins >= 0 && adCoins % AD_COINS === 0) save.adCoins = adCoins
      if (Number.isSafeInteger(lastAdReward) && lastAdReward >= 0) save.lastAdReward = lastAdReward
      if (Number.isSafeInteger(bonus) && bonus >= 0 && bonus <= (save.highestUnlocked - 1) * 36) save.clearCoins = bonus
      if (isSkin(value.skin)) {
        if (!value.skinReceipts && value.skin !== DEFAULT_SKIN) save.skinReceipts[value.skin] = 0
        if (value.skin === DEFAULT_SKIN || save.skinReceipts[value.skin] !== undefined) save.skin = value.skin
      }
      return save
    } catch {
      return empty()
    }
  }

  private mergeStored() {
    const latest = this.read()
    this.save.highestUnlocked = Math.max(this.highestUnlocked, latest.highestUnlocked)
    for (const [level, mask] of Object.entries(latest.claims)) {
      this.save.claims[level] = (this.save.claims[level] ?? 0) | mask
    }
    this.save.skinReceipts = { ...latest.skinReceipts, ...this.save.skinReceipts }
    this.save.crowdReceipts = { ...latest.crowdReceipts, ...this.save.crowdReceipts }
    this.save.extraPlayers = Math.max(this.save.extraPlayers, latest.extraPlayers)
    this.save.clearCoins = Math.max(this.save.clearCoins, latest.clearCoins)
    this.save.adCoins = Math.max(this.save.adCoins, latest.adCoins)
    this.save.lastAdReward = Math.max(this.save.lastAdReward, latest.lastAdReward)
    this.balance = balanceOf(this.save)
  }

  private persist() {
    try {
      this.storage?.setItem(PROGRESS_KEY, JSON.stringify(this.save))
    } catch {
      // A blocked or full storage area still allows play in this tab.
    }
  }
}

