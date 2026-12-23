import { useEffect, useId, useRef, useState } from 'react'
import type { Run } from './game'
import { browserRewardedAds, rewardedAdsAvailable } from './google-rewarded-ads'
import { AD_COINS } from './rewarded-ads'
import { audio } from './audio/manager'
import { platformRewardedAds, platformRewardsAvailable, usesPlatformAds } from './playgama'

export function CoinVideo() {
  const gold = useId()
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={gold} x2=".8" y2="1">
          <stop stopColor="#fffac6" />
          <stop offset=".32" stopColor="#ffe65f" />
          <stop offset=".69" stopColor="#ffb919" />
          <stop offset="1" stopColor="#e8870c" />
        </linearGradient>
      </defs>
      <path d="M4 26C-2 43 13 61 32 62c19 0 32-16 29-34z" fill="#a24a14" />
      <path d="M4 24c0-12 11-21 26-22 15-1 29 10 30 23l1 9c0 13-12 24-28 25C17 60 4 50 3 37z" fill="#db8214" />
      <ellipse cx="31" cy="28" rx="27" ry="25" fill={`url(#${gold})`} stroke="#ffd95c" strokeWidth="2" />
      <ellipse cx="31" cy="28" rx="21" ry="19" fill={`url(#${gold})`} stroke="#b75e11" strokeWidth="1.4" />
      <path d="M11 22a23 23 0 0 1 22-16m9 47 10-5" fill="none" stroke="#fff5b3" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M26 18a1 1 0 0 0-2 1v21a1 1 0 0 0 2 1l17-11a1 1 0 0 0 0-2z" fill="#74340d" opacity=".7" transform="translate(0 2)" />
      <path d="M26 17a1 1 0 0 0-2 1v21a1 1 0 0 0 2 1l17-11a1 1 0 0 0 0-2z" fill="#fff9cc" stroke="#9a4d12" strokeWidth="1.2" />
    </svg>
  )
}

export function RewardDialog({ run, close }: { run: Run; close: () => void }) {
  const usePlatform = usesPlatformAds()
  const available = usePlatform ? platformRewardsAvailable() : rewardedAdsAvailable
  const dialog = useRef<HTMLDialogElement>(null)
  const attempt = useRef<AbortController | null>(null)
  const [status, setStatus] = useState(available ? '' : 'Unavailable')
  const [loading, setLoading] = useState(false)
  const [readyAt, setReadyAt] = useState(() => run.adRewardReadyAt())
  const [now, setNow] = useState(Date.now)
  const seconds = Math.max(0, Math.ceil((readyAt - now) / 1000))

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      attempt.current?.abort()
      audio.setAdPlaying(false)
      element?.close()
    }
  }, [])

  useEffect(() => {
    if (!seconds) return
    const timer = window.setTimeout(() => setNow(Date.now()), 250)
    return () => window.clearTimeout(timer)
  }, [now, seconds])

  async function watch() {
    if (attempt.current || !available) return
    const next = run.adRewardReadyAt()
    if (next > Date.now()) { setReadyAt(next); setNow(Date.now()); return }
    const controller = new AbortController()
    attempt.current = controller
    setLoading(true)
    setStatus('Loading…')
    audio.play('adRequest')
    const result = await (usePlatform ? platformRewardedAds : browserRewardedAds).watch(controller.signal, () => {
      audio.setAdPlaying(true)
      dialog.current?.close()
    })
    if (controller.signal.aborted) return
    audio.setAdPlaying(false)
    attempt.current = null
    const awarded = result === 'earned' && run.grantAdReward()
    audio.play(awarded ? 'adEarned' : result === 'closed' ? 'adClosed' : 'denied')
    setStatus(awarded ? '50 coins added!' : result === 'closed' ? 'Video closed' : result === 'earned' ? 'Reward on cooldown' : 'Unavailable')
    setReadyAt(run.adRewardReadyAt())
    setNow(Date.now())
    setLoading(false)
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }

  return (
    <dialog ref={dialog} className="runner-shop reward-dialog" aria-label="Video coin reward"
      onCancel={event => { event.preventDefault(); close() }}>
      <button className="reward-close" type="button" aria-label="Close rewards" onClick={close}>×</button>
      <button className="reward-play" type="button" aria-label="Watch video"
        disabled={!available || loading || seconds > 0} onClick={watch}><CoinVideo /></button>
      <strong className="reward-value arcade">+{AD_COINS}<span className="coin-icon" aria-hidden="true" /></strong>
      <div className="reward-status" role="status">{seconds > 0 ? (status === '50 coins added!' ? `✓ · ${seconds}s` : `${seconds}s`) : status}</div>
    </dialog>
  )
}

