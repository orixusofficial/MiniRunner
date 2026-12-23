import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Run } from './game'
import { SKINS, SKIN_OPTIONS } from './skins'
import type { Skin } from './skins'
import { nextUpgradePrice } from './starting-crowd'
import { audio } from './audio/manager'
import type { Effect } from './audio/cues'
import { RunnerFigure, ShopLock } from './ShopArt'

export type ShopSection = 'skins' | 'crowd'

function Price({ amount }: { amount: number }) {
  return <span className="shop-price">{amount ? <><i className="shop-coin" aria-hidden="true" />{amount.toLocaleString()}</> : 'Free'}</span>
}

function Tile({ label, detail, locked, equipped, action, children }: {
  label: string
  detail: ReactNode
  locked?: boolean
  equipped?: boolean
  action?: () => void
  children: ReactNode
}) {
  const content = <>
    {locked && <ShopLock />}
    <span className="shop-tile-art">{children}</span>
    <strong>{label}</strong>
    {detail}
  </>
  const className = `shop-tile${equipped ? ' shop-tile-equipped' : ''}`
  return (
    <li>{action ? <button type="button" className={className} onClick={action}
      aria-label={locked ? `${label}, locked` : undefined} aria-pressed={equipped}>{content}</button>
      : <div className={className}>{content}</div>}</li>
  )
}

function CrowdPreview({ size, color }: { size: number; color: string }) {
  const visible = Math.min(size, 12)
  const columns = Math.min(4, visible)
  const rows = Math.ceil(visible / columns)
  const unit = visible <= 2 ? 1.55 : visible <= 4 ? 1.04 : .85
  return (
    <svg viewBox="0 0 128 75" aria-hidden="true">
      {Array.from({ length: visible }, (_, index) => {
        const row = Math.floor(index / columns)
        const inRow = Math.min(columns, visible - row * columns)
        const x = (128 - inRow * 29 * unit) / 2 + index % columns * 29 * unit
        const y = (75 - rows * 21 * unit) / 2 + row * 21 * unit
        return <g key={index} transform={`translate(${x} ${y}) scale(${unit * .62})`}><RunnerFigure color={color} /></g>
      })}
    </svg>
  )
}

export function RunnerShop({ section, changeSection, close, run, balance, skin, crowd }: {
  section: ShopSection
  changeSection: (section: ShopSection) => void
  close: () => void
  run: Run
  balance: number
  skin: Skin
  crowd: number
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [message, setMessage] = useState('')
  const price = nextUpgradePrice(crowd - 1)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      window.clearTimeout(timer.current)
      if (element?.open) element.close()
    }
  }, [])

  function activate(success: boolean, cue?: Effect) {
    if (cue) audio.play(success ? cue : 'denied')
    window.clearTimeout(timer.current)
    setMessage(success ? '' : 'Not enough coins')
    if (!success) timer.current = window.setTimeout(() => setMessage(''), 1600)
  }

  function switchSection(next: ShopSection) {
    activate(true)
    list.current?.scrollTo(0, 0)
    changeSection(next)
  }

  return (
    <dialog ref={dialog} className="runner-shop" aria-labelledby="shop-title" onCancel={event => { event.preventDefault(); close() }}>
      <div className="shop-header">
        <button type="button" className="shop-back" onClick={close} aria-label="Back to start">← Back</button>
        <h2 className="shop-title arcade" id="shop-title">{section === 'skins' ? 'Skin Shop' : 'Starting Crowd'}</h2>
        <div className="shop-balance" aria-label={`${balance} coins available`} aria-live="polite">
          <span className="coin-icon" aria-hidden="true" /><strong>{balance.toLocaleString()}</strong>
        </div>
      </div>
      <nav className="shop-nav" aria-label="Shop sections">
        <button type="button" aria-pressed={section === 'skins'} onClick={() => switchSection('skins')}>Skins</button>
        <button type="button" aria-pressed={section === 'crowd'} onClick={() => switchSection('crowd')}>Starting Crowd</button>
      </nav>
      <ul ref={list} className={`shop-grid ${section === 'crowd' ? 'shop-grid-crowd' : ''}`}>
        {section === 'skins' ? SKIN_OPTIONS.map(option => (
          <Tile key={option} label={SKINS[option].label} locked={!run.ownsSkin(option)} equipped={skin === option}
            detail={skin === option ? <span className="shop-equipped">Equipped · {SKINS[option].price || 'Free'}</span> : <Price amount={SKINS[option].price} />}
            action={() => {
              const cue = run.ownsSkin(option) ? 'skin' : 'purchase'
              activate(run.equipSkin(option), cue)
            }}>
            <svg viewBox="0 0 58 63" aria-hidden="true"><g transform="translate(9 4)"><RunnerFigure color={SKINS[option].color} /></g></svg>
          </Tile>
        )) : <>
          <Tile label={crowd === 1 ? '1 Runner' : `${crowd.toLocaleString()} Runners`} equipped detail={<span className="shop-equipped">Current</span>}>
            <CrowdPreview size={crowd} color={SKINS[skin].color} />
          </Tile>
          <Tile label={`${(crowd + 1).toLocaleString()} Runners`} locked={balance < price} detail={<Price amount={price} />}
            action={() => activate(run.upgradeCrowd(crowd), 'upgrade')}>
            <CrowdPreview size={crowd + 1} color={SKINS[skin].color} />
          </Tile>
        </>}
      </ul>
      <div className="shop-message" role="status">{message}</div>
    </dialog>
  )
}

