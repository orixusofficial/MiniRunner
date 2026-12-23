import { expect, test } from 'bun:test'
import { googleRewardedAds } from '../src/google-rewarded-ads'
import type { PublisherTag } from '../src/google-rewarded-ads'
import { Progress } from '../src/progression'

function fixture() {
  const listeners = new Map<string, (event: object) => void>()
  const slot = { addService: () => slot }
  let saved: string | null = null
  const storage = { getItem: () => saved, setItem: (_key: string, value: string) => { saved = value } }
  const progress = new Progress(storage)
  const gpt = {
    cmd: { push: (callback: () => void) => callback() },
    enums: { OutOfPageFormat: { REWARDED: 1 } },
    defineOutOfPageSlot: () => slot,
    pubads: () => ({
      addEventListener: (name: string, callback: (event: object) => void) => listeners.set(name, callback),
      removeEventListener: (name: string) => listeners.delete(name),
    }),
    enableServices() {},
    display() {},
    destroySlots() {},
  } as unknown as PublisherTag
  const abort = new AbortController()
  const emit = (name: string, event = {}) => listeners.get(name)?.({ slot, ...event })
  return { listeners, progress, storage, abort, emit, result: googleRewardedAds(gpt, '/123/game').watch(abort.signal, () => {}) }
}

test('Google video completion and reward confirmation pay once and persist with the cooldown', async () => {
  const ad = fixture()
  ad.emit('rewardedSlotReady', { makeRewardedVisible: () => true })
  ad.emit('rewardedSlotVideoCompleted')
  const grant = ad.listeners.get('rewardedSlotGranted')!
  ad.emit('rewardedSlotGranted')
  ad.emit('rewardedSlotGranted')
  ad.emit('rewardedSlotClosed')
  grant({})
  expect(ad.listeners.size).toBe(0)
  if (await ad.result === 'earned') expect(ad.progress.grantAdReward(100_000)).toBe(true)
  expect(ad.progress.totalCoins).toBe(50)
  const reloaded = new Progress(ad.storage)
  expect(reloaded.totalCoins).toBe(50)
  expect(reloaded.adRewardReadyAt()).toBe(130_000)
  expect(reloaded.grantAdReward(129_999)).toBe(false)
  expect(reloaded.upgradeCrowd(1)).toBe(true)
  expect(new Progress(ad.storage).totalCoins).toBe(30)
})

test('skip, failure, cancellation and an unconfirmed video never pay', async () => {
  for (const outcome of ['skipped', 'empty', 'cancelled', 'unconfirmed']) {
    const ad = fixture()
    if (outcome === 'empty') ad.emit('slotRenderEnded', { isEmpty: true })
    else {
      ad.emit('rewardedSlotReady', { makeRewardedVisible: () => true })
      if (outcome === 'skipped') ad.emit('rewardedSlotGranted')
      if (outcome === 'unconfirmed') ad.emit('rewardedSlotVideoCompleted')
      if (outcome === 'cancelled') ad.abort.abort()
      else ad.emit('rewardedSlotClosed')
    }
    expect(await ad.result).toBe(outcome === 'empty' ? 'unavailable' : 'closed')
    expect(ad.progress.totalCoins).toBe(0)
  }
})
