import bridge from '@playgama/bridge'
import type { RewardedAds, RewardResult } from './rewarded-ads'

const saveKeys = ['mini-runner.progress.v1', 'mini-runner.audio.v1']
const cache = new Map<string, string>()
const listeners = new Set<() => void>()
let initialized = false
let hosted = false
let sentReady = false
let hostPaused = false
let hostAudio = true
let adBusy = false
let locale = 'en'
let writes = Promise.resolve()

function withDeadline<T>(request: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Playgama request timed out')), ms)
    request.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}

function readLocal(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}

function writeLocal(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* The in-memory save still works. */ }
}

export const platformStorage = {
  getItem(key: string) {
    return cache.get(key) ?? (!initialized ? readLocal(key) : null)
  },
  setItem(key: string, value: string) {
    cache.set(key, value)
    if (!initialized) { writeLocal(key, value); return }
    writes = writes.then(async () => {
      if (cache.get(key) !== value) return
      const pendingKey = key + '.playgama-pending'
      try {
        await withDeadline(bridge.storage.set(key, value), 4500)
        try { localStorage.removeItem(pendingKey) } catch { /* Storage can be restricted in frames. */ }
      } catch { writeLocal(pendingKey, value) }
    })
  },
}

export function platformLocale() { return locale }
export function platformPaused() { return hostPaused || adBusy }
export function platformAudioEnabled() { return hostAudio }
export function subscribePlatform(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function notify() { listeners.forEach(listener => listener()) }

export async function initializePlatform() {
  try {
    await withDeadline(bridge.initialize({ configFilePath: './playgama-bridge-config.json' }), 6500)
    initialized = true
    hosted = bridge.platform.id !== bridge.PLATFORM_ID.STANDALONE && bridge.platform.id !== bridge.PLATFORM_ID.MOCK
    hostPaused = bridge.platform.isPaused
    hostAudio = bridge.platform.isAudioEnabled
    locale = bridge.platform.language || navigator.language || 'en'
    bridge.platform.on(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, (paused: boolean) => { hostPaused = paused; notify() })
    bridge.platform.on(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, (enabled: boolean) => { hostAudio = enabled; notify() })
    bridge.setGameLoadingProgress(0)
    let saved: unknown
    try { saved = await withDeadline(bridge.storage.get(saveKeys, false), 4000) } catch { /* Restore local fallback below. */ }
    saveKeys.forEach((key, index) => {
      const pending = readLocal(key + '.playgama-pending')
      const remote = Array.isArray(saved) ? saved[index] : null
      const value = pending ?? (typeof remote === 'string' ? remote : remote && typeof remote === 'object'
        ? JSON.stringify(remote) : readLocal(key))
      if (value !== null) cache.set(key, value)
      if (pending !== null) platformStorage.setItem(key, pending)
    })
  } catch {
    locale = navigator.language || 'en'
  }
}

export function reportLoading(percent: number) {
  if (initialized) bridge.setGameLoadingProgress(percent)
}
export function markGameReady() {
  if (!initialized || sentReady) return
  sentReady = true
  reportLoading(100)
  void bridge.platform.sendMessage(bridge.PLATFORM_MESSAGE.GAME_READY).catch(() => {})
}

export function usesPlatformAds() { return hosted }
export function platformRewardsAvailable() { return hosted && bridge.advertisement.isRewardedSupported }

function requestAd(rewarded: boolean, signal?: AbortSignal, present?: () => void): Promise<RewardResult> {
  if (!hosted || platformPaused() || signal?.aborted) return Promise.resolve('unavailable')
  const sdk = bridge.advertisement
  if (rewarded ? !sdk.isRewardedSupported : !sdk.isInterstitialSupported) return Promise.resolve('unavailable')
  const activeState = rewarded ? sdk.rewardedState : sdk.interstitialState
  if (activeState === bridge.INTERSTITIAL_STATE.LOADING || activeState === bridge.INTERSTITIAL_STATE.OPENED) {
    return Promise.resolve('unavailable')
  }
  const event = rewarded ? bridge.EVENT_NAME.REWARDED_STATE_CHANGED : bridge.EVENT_NAME.INTERSTITIAL_STATE_CHANGED
  return new Promise(resolve => {
    let granted = false
    let closed = false
    let presented = false
    let settled = false
    let timer = setTimeout(() => finish('unavailable'), 15_000)
    const abort = () => finish('closed')
    function finish(result: RewardResult) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      sdk.off(event, changed)
      signal?.removeEventListener('abort', abort)
      adBusy = false
      notify()
      resolve(result)
    }
    function changed(state: string) {
      if (state === bridge.INTERSTITIAL_STATE.OPENED) {
        if (presented) return
        presented = true
        clearTimeout(timer)
        present?.()
      } else if (rewarded && state === bridge.REWARDED_STATE.REWARDED) {
        if (sdk.rewardedPlacement !== 'coin_reward') return
        granted = true
        // Some hosts signal the reward after the close, others before it.
        if (closed || !presented) finish('earned')
      } else if (state === bridge.INTERSTITIAL_STATE.CLOSED) {
        closed = true
        clearTimeout(timer)
        if (!rewarded || granted) finish(granted ? 'earned' : 'closed')
        else timer = setTimeout(() => finish('closed'), 500)
      } else if (state === bridge.INTERSTITIAL_STATE.FAILED) {
        finish('unavailable')
      }
    }
    sdk.on(event, changed)
    signal?.addEventListener('abort', abort, { once: true })
    adBusy = true
    notify()
    try {
      if (rewarded) sdk.showRewarded('coin_reward')
      else sdk.showInterstitial('level_completed')
    } catch { finish('unavailable') }
  })
}

export const platformRewardedAds: RewardedAds = { watch: (signal, present) => requestAd(true, signal, present) }
export async function showLevelBreak() { await requestAd(false) }
