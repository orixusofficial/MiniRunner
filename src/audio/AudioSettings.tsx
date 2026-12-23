import { useEffect, useRef, useSyncExternalStore } from 'react'
import { audio } from './manager'
import './settings.css'

export function AudioIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z" />
      {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />}
    </svg>
  )
}

export function AudioSettings({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const settings = useSyncExternalStore(audio.subscribe, audio.snapshot)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog ref={dialog} className="runner-shop audio-settings" aria-labelledby="audio-title"
      onCancel={event => { event.preventDefault(); close() }}>
      <div className="audio-heading">
        <h2 className="arcade shop-title" id="audio-title">Sound</h2>
        <button type="button" className="audio-close" aria-label="Close sound settings" onClick={close}>×</button>
      </div>
      {(['master', 'music', 'sfx'] as const).map(channel => (
        <label key={channel} className="audio-volume">
          <span>{{ master: 'Master', music: 'Music', sfx: 'Sound effects' }[channel]}</span>
          <input type="range" min="0" max="100" value={Math.round(settings[channel] * 100)}
            onChange={event => audio.configure({ [channel]: Number(event.currentTarget.value) / 100 })} />
          <output>{Math.round(settings[channel] * 100)}%</output>
        </label>
      ))}
      <button type="button" className="shop-action audio-mute" onClick={() => audio.configure({ muted: !settings.muted })}>
        {settings.muted ? 'Unmute' : 'Mute'}
      </button>
    </dialog>
  )
}
