import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { GameScene } from './Scene'
import { Run } from './game'
import { Progress } from './progression'
import { SKINS } from './skins'
import { RunnerShop } from './RunnerShop'
import { ShopIllustration } from './ShopArt'
import type { ShopSection } from './RunnerShop'
import { CoinVideo, RewardDialog } from './RewardDialog'
import { audio } from './audio/manager'
import { AudioIcon, AudioSettings } from './audio/AudioSettings'
import { platformAudioEnabled, platformLocale, platformPaused, platformRewardsAvailable, platformStorage, showLevelBreak, subscribePlatform, usesPlatformAds } from './playgama'
import './App.css'

function Icon({ name, size = 24 }: { name: 'runner' | 'flag' | 'drag' | 'reset'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'runner' && <><circle cx="15.5" cy="4.2" r="2" fill="currentColor" stroke="none" /><path d="m6 10 4-2 3 .9 2 3.3 4-.5M12.5 9l-2 5 4 2.5-1 4M10.5 14l-3 3.5H3" /></>}
      {name === 'flag' && <path d="M5 21V4m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0" />}
      {name === 'drag' && <path d="M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4" />}
      {name === 'reset' && <path d="M4 11a8 8 0 1 1 2.4 6M4 5v6h6" />}
    </svg>
  )
}

function Title() {
  return <>MINI <span>RUNNER</span></>
}

function Hud({ run, walletIcon }: { run: Run; walletIcon: RefObject<HTMLSpanElement | null> }) {
  const { phase, count, progress, enemy, notice, level, runCoins, totalCoins, skin } = useSyncExternalStore(run.subscribe, run.snapshot)
  const [shop, setShop] = useState<ShopSection | null>(null)
  const [rewardOpen, setRewardOpen] = useState(false)
  const [audioOpen, setAudioOpen] = useState(false)
  const transitionPending = useRef(false)
  const { muted } = useSyncExternalStore(audio.subscribe, audio.snapshot)
  const rewardButton = useRef<HTMLButtonElement>(null)
  const ready = phase === 'ready'
  const won = phase === 'victory'
  const lost = phase === 'defeat'
  const battle = phase === 'battle'
  const results = won || lost
  const canShowReward = !usesPlatformAds() || platformRewardsAvailable()

  async function continueRun() {
    if (transitionPending.current || platformPaused()) return
    if (!won) { run.tryAgain(); return }
    transitionPending.current = true
    try {
      await showLevelBreak()
      run.nextLevel()
    } finally { transitionPending.current = false }
  }

  useEffect(() => {
    audio.setShopOpen(ready && (shop !== null || rewardOpen))
    return () => audio.setShopOpen(false)
  }, [ready, rewardOpen, shop])

  return (
    <>
      <header className="hud">
        <div className="hud-left">
          {!ready && <div className="mini-title arcade"><Title /></div>}
          <div className="squad">
            <Icon name="runner" />
            <strong className="arcade" aria-label={`Your crowd: ${count}`}>{count.toLocaleString(platformLocale())}</strong>
          </div>
        </div>
        {!ready && !results && (
          <div className="level-progress">
            <span className="level-label arcade">LEVEL {level}</span>
            <div className="progress-track" role="progressbar" aria-label="Level progress" aria-valuenow={progress}>
              <span className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <Icon name="flag" size={18} />
          </div>
        )}
        <div className="hud-right">
          <div className="coin-wallet" aria-label={`Total coins: ${totalCoins}`}>
            <span className="coin-icon" ref={walletIcon} aria-hidden="true" />
            <strong className="arcade" data-coin-total>{totalCoins.toLocaleString(platformLocale())}</strong>
          </div>
          {!ready && !results && (
            <button className="restart" type="button" aria-label="Restart level" title="Restart level" onClick={run.start}><Icon name="reset" /></button>
          )}
        </div>
      </header>

      {battle && <div className="battle-counter arcade"><span>{count.toLocaleString()}</span><small>VS</small><span>{enemy}</span></div>}
      {phase === 'running' && notice && (
        <div className="notice-anchor" aria-live="polite">
          <span className={`notice arcade ${notice.kind}`} key={notice.id}>{notice.text}</span>
        </div>
      )}
      {ready && (
        <section className="start-screen" aria-labelledby="game-title" inert={rewardOpen}>
          <h1 className="hero-title arcade" id="game-title"><Title /></h1>
          <span className="start-level level-label arcade">LEVEL {level}</span>
          <button className="shop-corner shop-corner-skin" type="button" aria-haspopup="dialog" aria-label="Skin Shop" onClick={() => { audio.play('shop'); setShop('skins') }}>
            <ShopIllustration crowd={false} />
          </button>
          <button className="shop-corner shop-corner-crowd" type="button" aria-haspopup="dialog" aria-label="Starting Crowd Upgrade" onClick={() => { audio.play('shop'); setShop('crowd') }}>
            <ShopIllustration crowd />
          </button>
          <div className="start-actions">
            <button className="play-button arcade" type="button" onClick={run.start}>Tap to start</button>
          </div>
          {canShowReward && <button ref={rewardButton} className="reward-shortcut" type="button" aria-label="Earn coins with a video"
            aria-haspopup="dialog" onClick={() => { audio.play('adOpen'); setRewardOpen(true) }}><CoinVideo /></button>}
        </section>
      )}
      {ready && rewardOpen && <RewardDialog run={run} close={() => {
        setRewardOpen(false)
        requestAnimationFrame(() => rewardButton.current?.focus())
      }} />}
      {ready && shop && <RunnerShop section={shop} changeSection={setShop} close={() => setShop(null)}
        run={run} balance={totalCoins} skin={skin} crowd={Number(count)} />}
      {(ready || results) && <button type="button" className="audio-shortcut" aria-label="Sound settings"
        aria-haspopup="dialog" onClick={() => setAudioOpen(true)}><AudioIcon muted={muted} /></button>}
      {(ready || results) && audioOpen && <AudioSettings close={() => setAudioOpen(false)} />}
      {(ready || (phase === 'running' && progress < 8)) && (
        <div className="steer-hint"><Icon name="drag" size={21} /><span>Drag to steer</span></div>
      )}
      {results && (
        <section className={`result-screen ${lost ? 'result-lost' : 'result-won'}`} aria-labelledby="result-title">
          <div className="result-copy">
            <span className="level-label arcade">LEVEL {level}</span>
            <h1 className="result-title arcade" id="result-title">{won ? 'Victory!' : 'Defeat'}</h1>
            <p>{lost ? run.defeatsAtFinish ? (enemy ? `${enemy} rivals still standing.` : 'Both crowds were eliminated.') : 'Your crowd ran out.' : `${count.toLocaleString()} runners survived.`}</p>
            <div className="result-coins" aria-label={`${runCoins} coins collected this run`}>
              <span className="coin-icon" aria-hidden="true" />
              <strong className="arcade">+{runCoins}</strong>
              <span>coins this run</span>
            </div>
            <button className="play-button arcade" type="button" onClick={continueRun}>
              {won ? 'Continue' : 'Try again'}
            </button>
          </div>
        </section>
      )}
    </>
  )
}

export default function App() {
  const [run] = useState(() => new Run(new Progress(platformStorage)))
  const paused = useSyncExternalStore(subscribePlatform, platformPaused)
  const level = useSyncExternalStore(run.subscribe, run.levelSnapshot)
  const skin = useSyncExternalStore(run.subscribe, run.skinSnapshot)
  const walletIcon = useRef<HTMLSpanElement>(null)
  const coinOverlay = useRef<HTMLDivElement>(null)
  const [keys] = useState(() => new Set<string>())
  const drag = useRef<{ id: number; x: number } | null>(null)

  useEffect(() => audio.attach(run), [run])
  useEffect(() => {
    const sync = () => {
      const paused = platformPaused()
      if (paused) { keys.clear(); drag.current = null }
      audio.setPlatformSilent(paused || !platformAudioEnabled())
    }
    sync()
    return subscribePlatform(sync)
  }, [keys])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (platformPaused()) return
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
      if (!['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(key)) return
      keys.add(key)
      if (run.phase === 'running') event.preventDefault()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key)
    }
    const clear = () => { keys.clear(); drag.current = null }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clear)
    }
  }, [keys, run])

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || run.phase !== 'running' || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX }
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const pointer = drag.current
    if (!pointer || pointer.id !== event.pointerId) return
    const sensitivity = 16 / Math.min(event.currentTarget.clientWidth, 680)
    run.steer((event.clientX - pointer.x) * sensitivity)
    pointer.x = event.clientX
  }

  function pointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  return (
    <main className="app" inert={paused}>
      <div className="render-surface" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd}>
        <GameScene run={run} level={level} playerColor={SKINS[skin].color} keys={keys} coinOverlay={coinOverlay} walletIcon={walletIcon} />
      </div>
      <Hud run={run} walletIcon={walletIcon} />
      <div className="coin-flights" ref={coinOverlay} aria-hidden="true" />
    </main>
  )
}




