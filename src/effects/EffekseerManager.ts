import type { Camera, WebGLRenderer } from 'three'
import type { WorldPosition } from '../run-events'

export const EFFECTS = ['dust', 'launch', 'growth', 'multiply', 'drain', 'impact', 'clash', 'firework', 'confetti', 'defeat', 'coin'] as const
export type EffectName = typeof EFFECTS[number]
type Color = readonly [number, number, number, number]

type Effect = object
type Handle = {
  readonly exists: boolean
  stop(): void
  setRotation(x: number, y: number, z: number): void
  setScale(x: number, y: number, z: number): void
  setAllColor(red: number, green: number, blue: number, alpha: number): void
}

type Context = {
  init(gl: WebGL2RenderingContext | WebGLRenderingContext, settings: { instanceMaxCount: number; squareMaxCount: number }): boolean | void
  setRestorationOfStatesFlag(restore: boolean): void
  loadEffect(path: string, scale: number, onLoad: () => void, onError: (reason: string, path: string) => void): Effect
  releaseEffect(effect: Effect): void
  play(effect: Effect, x: number, y: number, z: number): Handle | null
  stopAll(): void
  update(frames: number): void
  draw(): void
  setProjectionMatrix(matrix: Float32Array): void
  setCameraMatrix(matrix: Float32Array): void
}

type Runtime = {
  initRuntime(path: string, loaded: () => void, failed: () => void): void
  createContext(): Context
  releaseContext(context: Context): void
}

type EffectOptions = {
  scale?: number
  rotation?: WorldPosition
  color?: Color
  decorative?: boolean
  delay?: number
}

type Request = { name: EffectName; position: WorldPosition; options: EffectOptions; at: number }
type Active = { handle: Handle; decorative: boolean }
const base = import.meta.env.BASE_URL
let runtimePromise: Promise<Runtime> | undefined

function runtime() {
  if (!runtimePromise) {
    runtimePromise = new Promise<Runtime>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = base + 'effekseer/effekseer.min.js'
      script.onload = () => {
        const api = (window as Window & { effekseer?: Runtime }).effekseer
        if (!api) {
          reject(new Error('Effekseer WebGL API was missing'))
          return
        }
        api.initRuntime(base + 'effekseer/effekseer.wasm', () => resolve(api), () => reject(new Error('Effekseer WebAssembly failed to initialize')))
      }
      script.onerror = () => reject(new Error('Effekseer WebGL script failed to load'))
      document.head.append(script)
    })
  }
  return runtimePromise
}

export class EffekseerManager {
  private context: Context | undefined
  private api: Runtime | undefined
  private assets = new Map<EffectName, Effect>()
  private active: Active[] = []
  private pending: Request[] = []
  private projection = new Float32Array(16)
  private view = new Float32Array(16)
  private disposed = false
  private preparing: Promise<void> | undefined
  private allocatedEffects = new Set<Effect>()
  private clock = 0
  private renderer: WebGLRenderer
  private limit: number

  constructor(renderer: WebGLRenderer, compact: boolean) {
    this.renderer = renderer
    this.limit = compact ? 6 : 8
  }

  prepare() {
    if (!this.preparing) this.preparing = this.initialize()
    return this.preparing
  }

  private async initialize() {
    const api = await runtime()
    if (this.disposed) return
    this.api = api
    const context = api.createContext()
    this.context = context
    const initialized = context.init(this.renderer.getContext(), { instanceMaxCount: 950, squareMaxCount: 1250 })
    this.renderer.resetState()
    if (initialized === false) throw new Error('Effekseer could not attach to the game WebGL context')
    context.setRestorationOfStatesFlag(false)

    const results = await Promise.allSettled(EFFECTS.map(name => this.load(context, name)))
    if (this.disposed) return
    this.renderer.resetState()
    const failures = results.filter(result => result.status === 'rejected')
    if (failures.length) throw new Error(failures.map(result => String(result.reason)).join('\n'))
  }

  private load(context: Context, name: EffectName) {
    return new Promise<void>((resolve, reject) => {
      const effect = context.loadEffect(
        base + 'effects/' + name + '.efk',
        1,
        () => {
          if (!this.disposed) this.assets.set(name, effect)
          resolve()
        },
        (reason, path) => reject(new Error(name + ': ' + reason + ' (' + path + ')')),
      )
      this.allocatedEffects.add(effect)
    })
  }

  play(name: EffectName, position: WorldPosition, options: EffectOptions = {}) {
    if (this.disposed || this.pending.length >= 24) return
    if (options.decorative && !this.assets.has(name)) return
    this.pending.push({ name, position, options, at: this.clock + (options.delay ?? 0) })
  }

  private spawn(context: Context, request: Request, effect: Effect) {
    const { decorative, scale = 1, color, rotation } = request.options
    if (this.active.length >= this.limit - 2 && decorative) return
    if (this.active.length >= this.limit) {
      const expendable = this.active.findIndex(instance => instance.decorative)
      if (expendable < 0) return
      this.active[expendable].handle.stop()
      this.active.splice(expendable, 1)
    }

    const handle = context.play(effect, ...request.position)
    if (!handle) return
    handle.setScale(scale, scale, scale)
    if (rotation) handle.setRotation(...rotation)
    if (color) handle.setAllColor(...color)
    this.active.push({ handle, decorative: decorative ?? false })
  }

  render(camera: Camera, delta: number) {
    this.clock += Math.min(delta, .18)
    const context = this.context
    if (!context || !this.assets.size || this.disposed) return

    for (let index = this.active.length - 1; index >= 0; index--) {
      if (!this.active[index].handle.exists) this.active.splice(index, 1)
    }
    let waiting = 0
    for (const request of this.pending) {
      const effect = this.assets.get(request.name)
      if (effect && request.at <= this.clock) {
        this.spawn(context, request, effect)
      } else if (request.at + .45 > this.clock) {
        this.pending[waiting++] = request
      }
    }
    this.pending.length = waiting
    if (!this.active.length) return

    context.update(Math.min(delta, .1) * 60)
    this.projection.set(camera.projectionMatrix.elements)
    this.view.set(camera.matrixWorldInverse.elements)
    context.setProjectionMatrix(this.projection)
    context.setCameraMatrix(this.view)
    try {
      context.draw()
    } finally {
      // Both renderers use the same GL context. Three must invalidate its cached bindings.
      this.renderer.resetState()
    }
  }

  get needsFrame() {
    return this.active.length > 0 || this.pending.some(request => request.at + .45 > this.clock)
  }

  stop() {
    this.pending.length = 0
    this.active.length = 0
    this.context?.stopAll()
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stop()
    const release = () => {
      const context = this.context
      if (!context) return
      for (const effect of this.allocatedEffects) context.releaseEffect(effect)
      this.api?.releaseContext(context)
      this.context = undefined
      this.assets.clear()
      this.allocatedEffects.clear()
    }
    if (this.preparing) void this.preparing.then(release, release)
    else release()
  }
}
