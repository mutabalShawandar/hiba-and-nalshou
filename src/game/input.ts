export const ACTIONS = ['left', 'right', 'down', 'jump', 'ability', 'interact', 'swap', 'pause'] as const
export type Action = (typeof ACTIONS)[number]

const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyJ: 'ability', KeyK: 'interact', Enter: 'interact',
  Tab: 'swap', KeyL: 'swap', Escape: 'pause', KeyP: 'pause',
}

type Source = 'keys' | 'touch' | 'bot'

/** One input state fed by keyboard, touch buttons and the development bot. */
class Controls {
  private sources: Record<Source, Set<Action>> = { keys: new Set(), touch: new Set(), bot: new Set() }
  /** Presses that began and ended between two frames still count once. */
  private tapped = new Set<Action>()
  private now = new Set<Action>()
  private before = new Set<Action>()

  constructor() {
    window.addEventListener('keydown', e => {
      const action = KEYS[e.code]
      if (!action) return
      e.preventDefault()
      if (!e.repeat) this.tapped.add(action)
      this.sources.keys.add(action)
    })
    window.addEventListener('keyup', e => {
      const action = KEYS[e.code]
      if (action) this.sources.keys.delete(action)
    })
    window.addEventListener('blur', () => this.clear())
  }

  set(source: Source, held: Iterable<Action>) { this.sources[source] = new Set(held) }
  tap(action: Action) { this.tapped.add(action) }
  clear() { Object.values(this.sources).forEach(s => s.clear()); this.tapped.clear() }

  /** Called once per frame before any scene reads input. */
  step() {
    this.before = this.now
    this.now = new Set(ACTIONS.filter(a =>
      this.tapped.has(a) || Object.values(this.sources).some(s => s.has(a))))
    this.tapped.clear()
  }

  held(a: Action) { return this.now.has(a) }
  pressed(a: Action) { return this.now.has(a) && !this.before.has(a) }
  released(a: Action) { return !this.now.has(a) && this.before.has(a) }
}

export const controls = new Controls()
