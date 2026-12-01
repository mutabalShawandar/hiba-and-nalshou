export interface Progress {
  checkpoint: number
  collected: string[]
  gateOpen: boolean
  pigeonsGone: boolean
  dug: boolean
  crateX: number | null
  seen: string[]
  completed: boolean
}

export interface Settings { music: boolean; sound: boolean; largeButtons: boolean }

const PROGRESS = 'hiba-nalshou.progress.v1'
const SETTINGS = 'hiba-nalshou.settings.v1'

export const newProgress = (): Progress => ({
  checkpoint: -1, collected: [], gateOpen: false, pigeonsGone: false, dug: false,
  crateX: null, seen: [], completed: false,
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

export const loadProgress = () => read(PROGRESS, newProgress())
export const saveProgress = (p: Progress) => write(PROGRESS, p)
export const settings: Settings = read<Settings>(SETTINGS, { music: true, sound: true, largeButtons: false })
  ?? { music: true, sound: true, largeButtons: false }
export const saveSettings = () => write(SETTINGS, settings)
