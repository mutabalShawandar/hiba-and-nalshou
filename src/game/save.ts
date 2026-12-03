import type { LevelId } from './level'

export interface Progress {
  checkpoint: number
  collected: string[]
  /** Gates latched open for good. */
  gates: string[]
  /** Pigeon flocks already cleared. */
  flocks: string[]
  /** Paw tags already dug up. */
  dug: string[]
  /** Crate positions in pixels, in level order. */
  crates: number[]
  seen: string[]
  completed: boolean
}

export interface Settings { music: boolean; sound: boolean; largeButtons: boolean }

// The tutorial keeps the key of the first prototype so existing progress survives.
const PROGRESS: Record<LevelId, string> = {
  tutorial: 'hiba-nalshou.progress.v1',
  damascus: 'hiba-nalshou.damascus.v1',
  petra: 'hiba-nalshou.petra.v1',
}
const SETTINGS = 'hiba-nalshou.settings.v1'
const STORY = 'hiba-nalshou.story.v1'

export const newProgress = (): Progress => ({
  checkpoint: -1, collected: [], gates: [], flocks: [], dug: [], crates: [], seen: [], completed: false,
})

function read<T extends object>(key: string, fallback: T): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<T>) } : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be full or blocked; the game stays playable without saving.
  }
}

/** Fields written by the first prototype. */
interface Legacy { gateOpen?: boolean; pigeonsGone?: boolean; dug?: unknown; crateX?: number | null }

export function loadProgress(id: LevelId): Progress | null {
  const saved = read(PROGRESS[id], newProgress()) as (Progress & Legacy) | null
  if (!saved || id !== 'tutorial') return saved
  if (saved.gateOpen) saved.gates = ['gate']
  if (saved.pigeonsGone) saved.flocks = ['pigeons']
  if (!Array.isArray(saved.dug)) saved.dug = saved.dug ? ['tag-2'] : []
  if (typeof saved.crateX === 'number') saved.crates = [saved.crateX]
  delete saved.gateOpen
  delete saved.pigeonsGone
  delete saved.crateX
  return saved
}
export const saveProgress = (id: LevelId, p: Progress) => write(PROGRESS[id], p)
/** True when there is something to continue. */
export const inProgress = (p: Progress | null) => !!p && !p.completed && (p.checkpoint >= 0 || p.collected.length > 0)

const storySeen = () => !!read(STORY, { seen: false })?.seen
export const markStorySeen = (seen: boolean) => write(STORY, { seen })
/** True until the opening story has been watched or skipped, unless a journey is already under way. */
export const needsStory = () => !storySeen() && (Object.keys(PROGRESS) as LevelId[]).every(id => {
  const p = loadProgress(id)
  return !p || (!p.completed && !inProgress(p))
})

export const settings: Settings = read<Settings>(SETTINGS, { music: true, sound: true, largeButtons: false })
  ?? { music: true, sound: true, largeButtons: false }
export const saveSettings = () => write(SETTINGS, settings)
