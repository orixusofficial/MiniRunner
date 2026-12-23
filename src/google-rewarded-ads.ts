import type { RewardedAds, RewardResult } from './rewarded-ads'

type Slot = { addService(service: PubAds): Slot }
type Events = {
  rewardedSlotReady: { slot: Slot; makeRewardedVisible(): boolean }
  rewardedSlotGranted: { slot: Slot }
  rewardedSlotVideoCompleted: { slot: Slot }
  rewardedSlotClosed: { slot: Slot }
  slotRenderEnded: { slot: Slot; isEmpty: boolean }
}
type PubAds = {
  addEventListener<K extends keyof Events>(name: K, callback: (event: Events[K]) => void): void
  removeEventListener<K extends keyof Events>(name: K, callback: (event: Events[K]) => void): void
}
export type PublisherTag = {
  cmd: { push(callback: () => void): void }
  enums: { OutOfPageFormat: { REWARDED: number } }
  pubads(): PubAds
  defineOutOfPageSlot(path: string, format: number): Slot | null
  enableServices(): void
  display(slot: Slot): void
  destroySlots(slots: Slot[]): void
}

export function googleRewardedAds(gpt: PublisherTag, unit: string): RewardedAds {
  return {
    watch(signal, onPresent) {
      return new Promise<RewardResult>(resolve => {
        if (signal.aborted) { resolve('closed'); return }
        let settled = false
        let cleanup = () => {}
        const finish = (result: RewardResult) => {
          if (settled) return
          settled = true
          clearTimeout(timeout)
          signal.removeEventListener('abort', abort)
          cleanup()
          resolve(result)
        }
        const abort = () => finish('closed')
        let timeout = setTimeout(() => finish('unavailable'), 15_000)
        signal.addEventListener('abort', abort, { once: true })

        gpt.cmd.push(() => {
          if (settled) return
          try {
            const slot = gpt.defineOutOfPageSlot(unit, gpt.enums.OutOfPageFormat.REWARDED)
            if (!slot) { finish('unavailable'); return }
            const service = gpt.pubads()
            let shown = false
            let granted = false
            let videoCompleted = false
            const ready = (event: Events['rewardedSlotReady']) => {
              if (event.slot !== slot || shown || settled) return
              try {
                shown = true
                onPresent()
                if (!event.makeRewardedVisible()) { finish('unavailable'); return }
                if (settled) return
                clearTimeout(timeout)
                timeout = setTimeout(() => finish('unavailable'), 180_000)
              } catch { finish('unavailable') }
            }
            const grant = (event: Events['rewardedSlotGranted']) => {
              if (event.slot === slot && shown) granted = true
            }
            const complete = (event: Events['rewardedSlotVideoCompleted']) => {
              if (event.slot === slot && shown) videoCompleted = true
            }
            const close = (event: Events['rewardedSlotClosed']) => {
              if (event.slot === slot) finish(granted && videoCompleted ? 'earned' : 'closed')
            }
            const empty = (event: Events['slotRenderEnded']) => {
              if (event.slot === slot && event.isEmpty) finish('unavailable')
            }
            cleanup = () => {
              service.removeEventListener('rewardedSlotReady', ready)
              service.removeEventListener('rewardedSlotGranted', grant)
              service.removeEventListener('rewardedSlotVideoCompleted', complete)
              service.removeEventListener('rewardedSlotClosed', close)
              service.removeEventListener('slotRenderEnded', empty)
              gpt.destroySlots([slot])
            }
            service.addEventListener('rewardedSlotReady', ready)
            service.addEventListener('rewardedSlotGranted', grant)
            service.addEventListener('rewardedSlotVideoCompleted', complete)
            service.addEventListener('rewardedSlotClosed', close)
            service.addEventListener('slotRenderEnded', empty)
            slot.addService(service)
            gpt.enableServices()
            gpt.display(slot)
          } catch { finish('unavailable') }
        })
      })
    },
  }
}

export const rewardedAdsAvailable = /^\/\d+\/[^\s]+$/.test(import.meta.env.VITE_GAM_REWARDED_AD_UNIT?.trim() ?? '')
let loadTag: Promise<PublisherTag> | undefined

export const browserRewardedAds: RewardedAds = {
  async watch(signal, onPresent) {
    const unit = import.meta.env.VITE_GAM_REWARDED_AD_UNIT?.trim()
    if (!unit || !rewardedAdsAvailable) return 'unavailable'
    try {
      loadTag ??= new Promise<PublisherTag>((resolve, reject) => {
        const host = window as Window & { googletag?: PublisherTag }
        const tag = host.googletag ??= { cmd: [] } as unknown as PublisherTag
        if (typeof tag.pubads === 'function') { resolve(tag); return }
        const script = document.createElement('script')
        const timeout = setTimeout(fail, 10_000)
        function fail() {
          clearTimeout(timeout)
          script.remove()
          reject(new Error('Google Publisher Tag unavailable'))
        }
        script.async = true
        script.crossOrigin = 'anonymous'
        script.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js'
        script.onload = () => { clearTimeout(timeout); resolve(host.googletag ?? tag) }
        script.onerror = fail
        document.head.append(script)
      }).catch(error => { loadTag = undefined; throw error })
      const tag = await loadTag
      return await googleRewardedAds(tag, unit).watch(signal, onPresent)
    } catch { return 'unavailable' }
  },
}
