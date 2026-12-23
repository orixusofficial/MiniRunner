import { effects, runEffects } from './cues'
import type { Effect } from './cues'
import type { Run } from '../game'
import { platformStorage } from '../playgama'

const discovered = import.meta.glob<string>('./assets/*.{wav,ogg,mp3}', { eager: true, query: '?url', import: 'default' })
const assets = new Map(Object.entries(discovered).map(([path, url]) => [path.split('/').at(-1)!, url]))
const suppliedEffects: Partial<Record<Effect, string>> = {
  coin: 'coin.mp3', add: 'positive-gate.mp3', multiply: 'positive-gate.mp3',
  subtract: 'negative-gate.mp3', divide: 'negative-gate.mp3', impact: 'collision.mp3',
  grow: 'crowd-growth.mp3', battle: 'battle.mp3', victory: 'victory.mp3', defeat: 'defeat.mp3',
}
for (const file of Object.values(suppliedEffects)) assets.set(file, `${import.meta.env.BASE_URL}audio/${file}`)
const musicFile = 'background-music.mp3'
const musicUrl = `${import.meta.env.BASE_URL}audio/${musicFile}`
const key = 'mini-runner.audio.v1'
const defaults = { master: .8, music: .45, sfx: .85, muted: false }
type Settings = typeof defaults
type Voice = { source: AudioBufferSourceNode; gain: GainNode; priority: boolean; effect: Effect }
type Loop = { source: AudioBufferSourceNode; gain: GainNode }

const spacing: Partial<Record<Effect, number>> = { click: .075, coin: 0, hit: .14, impact: .22, grow: .65, shrink: .19 }
const priority = new Set<Effect>(['start', 'battle', 'victory', 'defeat', 'transition', 'adEarned'])

function loadSettings(): Settings {
  try {
    const saved = JSON.parse(platformStorage.getItem(key) ?? '{}') as Partial<Settings> | null
    const volume = (value: unknown, fallback: number) =>
      typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback
    return {
      master: volume(saved?.master, defaults.master),
      music: volume(saved?.music, defaults.music),
      sfx: volume(saved?.sfx, defaults.sfx),
      muted: saved?.muted === true,
    }
  } catch { return { ...defaults } }
}

class GameAudio {
  private settings = loadSettings()
  private listeners = new Set<() => void>()
  private context?: AudioContext
  private buses?: { master: GainNode; music: GainNode; sfx: GainNode }
  private buffers = new Map<string, Promise<AudioBuffer | undefined>>()
  private voices = new Set<Voice>()
  private last = new Map<Effect, number>()
  private variants = new Map<Effect, string>()
  private music?: Loop
  private steps?: Loop
  private phase: Run['phase'] = 'ready'
  private adPlaying = false
  private shopOpen = false
  private platformSilent = false

  snapshot = () => this.settings
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  configure(update: Partial<Settings>) {
    this.settings = { ...this.settings, ...update }
    platformStorage.setItem(key, JSON.stringify(this.settings))
    this.updateMix()
    this.listeners.forEach(listener => listener())
  }

  private load(name: string, context: AudioContext) {
    const url = name === musicFile ? musicUrl : assets.get(name)
    if (!url) return Promise.resolve(undefined)
    let request = this.buffers.get(name)
    if (!request) {
      request = fetch(url).then(response => {
        if (!response.ok) throw new Error('Audio file unavailable')
        return response.arrayBuffer()
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => undefined)
      this.buffers.set(name, request)
    }
    return request
  }

  private unlock = () => {
    if (!this.context) {
      try { this.context = new AudioContext() } catch { return }
      const master = this.context.createGain()
      const music = this.context.createGain()
      const sfx = this.context.createGain()
      master.gain.value = 0
      music.gain.value = sfx.gain.value = 0
      music.connect(master)
      sfx.connect(master)
      master.connect(this.context.destination)
      this.buses = { master, music, sfx }
      for (const file of new Set(Object.values(suppliedEffects))) void this.load(file, this.context)
      for (const effect of ['click', 'start', 'coin', 'add', 'multiply', 'impact'] as const) {
        for (const file of effects[effect]) void this.load(file, this.context)
      }
    }
    if (this.context.state !== 'running') {
      void this.context.resume().then(() => this.updateMix()).catch(() => {})
    }
    this.updateMix()
  }

  private click = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('button:not(:disabled)')) {
      this.unlock()
      this.play('click')
    }
  }

  play(effect: Effect, delay = 0) {
    const context = this.context
    const buses = this.buses
    if (!context || !buses || this.settings.muted || this.adPlaying || this.platformSilent || document.hidden) return
    const stamp = performance.now()
    if (stamp - (this.last.get(effect) ?? -Infinity) < (spacing[effect] ?? .06) * 1000) return
    const supplied = suppliedEffects[effect]
    const files = supplied ? [supplied] : effects[effect].filter(name => assets.has(name))
    if (!files.length) return
    this.last.set(effect, stamp)
    const choices = files.length > 1 ? files.filter(file => file !== this.variants.get(effect)) : files
    const file = choices[Math.floor(Math.random() * choices.length)]
    this.variants.set(effect, file)
    const phase = this.phase
    void this.load(file, context).then(buffer => {
      const fatalImpact = effect === 'impact' && phase === 'running' && this.phase === 'defeat'
      if (!buffer || this.context !== context || context.state !== 'running' ||
          this.settings.muted || this.adPlaying || this.platformSilent || document.hidden || (phase !== this.phase && !fatalImpact) ||
          performance.now() - stamp > 500) return
      const important = priority.has(effect)
      const time = context.currentTime
      for (const voice of this.voices) {
        if (voice.effect !== effect) continue
        voice.gain.gain.setTargetAtTime(0, time, .018)
        voice.source.stop(time + .075)
        this.voices.delete(voice)
      }
      if (this.voices.size >= 8) {
        if (!important && effect !== 'coin') return
        const oldest = [...this.voices].find(voice => !voice.priority) ?? this.voices.values().next().value
        if (oldest) {
          this.voices.delete(oldest)
          oldest.source.stop()
        }
      }
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffer
      gain.gain.value = effect === 'grow' || effect === 'shrink' ? .32 : effect === 'click' ? .32
        : effect === 'coin' ? .52 : effect === 'multiply' ? .88 : fatalImpact ? .42 : .76
      source.connect(gain).connect(buses.sfx)
      const voice = { source, gain, priority: important, effect }
      this.voices.add(voice)
      source.onended = () => { source.disconnect(); gain.disconnect(); this.voices.delete(voice) }
      source.start(context.currentTime + delay)
    })
  }

  private stopLoop(kind: 'music' | 'steps') {
    const loop = this[kind]
    if (!loop) return
    this[kind] = undefined
    const time = loop.source.context.currentTime
    loop.gain.gain.setTargetAtTime(0, time, .025)
    loop.source.stop(time + .12)
  }

  private async startLoop(kind: 'music' | 'steps', name: string) {
    const context = this.context
    if (!context || this[kind]) return
    const buffer = await this.load(name, context)
    if (!buffer || this.context !== context || this[kind] || !this.wantsLoop(kind)) return
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    source.loop = true
    gain.gain.value = kind === 'steps' ? .16 : 1
    source.connect(gain).connect(kind === 'music' ? this.buses!.music : this.buses!.sfx)
    this[kind] = { source, gain }
    source.onended = () => { source.disconnect(); gain.disconnect() }
    source.start()
  }

  private wantsLoop(kind: 'music' | 'steps') {
    // Keep a single music playhead across screen changes and fades.
    return kind === 'music' || (!this.adPlaying && !this.platformSilent && !document.hidden && this.phase === 'running')
  }

  private updateMix = () => {
    const context = this.context
    const buses = this.buses
    if (!context || !buses) return
    const t = context.currentTime
    buses.master.gain.setTargetAtTime(this.settings.muted || this.adPlaying || this.platformSilent || document.hidden ? 0 : this.settings.master, t, .025)
    buses.sfx.gain.setTargetAtTime(this.settings.sfx, t, .025)
    const musicLevel = this.phase === 'victory' || this.phase === 'defeat' ? 0
      : this.shopOpen ? .12 : this.phase === 'ready' ? .24 : .56
    buses.music.gain.setTargetAtTime(this.settings.music * musicLevel, t, .07)
    void this.startLoop('music', musicFile)
    if (this.wantsLoop('steps')) void this.startLoop('steps', 'running-loop.ogg')
    else this.stopLoop('steps')
  }

  setAdPlaying(playing: boolean) {
    this.adPlaying = playing
    if (playing) for (const voice of this.voices) voice.source.stop()
    this.updateMix()
  }

  setShopOpen(open: boolean) {
    this.shopOpen = open
    this.updateMix()
  }

  setPlatformSilent(silent: boolean) {
    this.platformSilent = silent
    if (silent) for (const voice of this.voices) voice.source.stop()
    this.updateMix()
  }

  attach(run: Run) {
    this.phase = run.phase
    document.addEventListener('pointerdown', this.unlock, true)
    document.addEventListener('pointerup', this.unlock, true)
    document.addEventListener('keydown', this.unlock, true)
    document.addEventListener('click', this.click, true)
    document.addEventListener('visibilitychange', this.updateMix)
    const unsubscribe = run.subscribeEvents(event => {
      if (run.phase !== this.phase || event.type === 'start') {
        this.phase = run.phase
        for (const voice of this.voices) voice.source.stop()
        this.updateMix()
      }
      runEffects(event).forEach((effect, index) => this.play(effect, index * .065))
    })
    return () => {
      unsubscribe()
      document.removeEventListener('pointerdown', this.unlock, true)
      document.removeEventListener('pointerup', this.unlock, true)
      document.removeEventListener('keydown', this.unlock, true)
      document.removeEventListener('click', this.click, true)
      document.removeEventListener('visibilitychange', this.updateMix)
      this.stopLoop('music')
      this.stopLoop('steps')
      if (this.context) void this.context.close().catch(() => {})
      this.context = this.buses = undefined
      this.buffers.clear()
      this.voices.clear()
      this.last.clear()
      this.variants.clear()
      this.adPlaying = false
      this.shopOpen = false
    }
  }
}

export const audio = new GameAudio()

