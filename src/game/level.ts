// Level layouts. Horizontal values are in 32 px tiles; vertical values are rows from the top.
export const TILE = 32
export const GROUND = 9

export type LevelId = 'tutorial' | 'damascus' | 'petra'
type Key = keyof typeof import('../i18n/en.json')

export interface Block { x: number; y: number; w: number; h?: number; top: string; fill: string }
export interface Ledge { x: number; y: number; w: number; look: 'awning' | 'wood-planks' | 'sand-planks' }
/** A platform that slides between its position and position + (dx, dy) once per period (seconds). */
export interface Mover { x: number; y: number; w: number; dx: number; dy: number; period: number; phase: number }
/** `latch` opens it for good. With `hold`, it is also open while someone stands on that plate. */
export interface Gate { id: string; x: number; latch: number; hold?: number }
export interface Crate { x: number; min: number; wall: number }
export interface Flock { id: string; awning: Ledge; from: number; to: number }
/** Barrels start at `from` and roll left to `to` while the leader is nearby. */
export interface Roller { from: number; to: number; speed: number; every: number }
/** Swifts cross leftwards from `from` to `to` at the given row. */
export interface Swoop { from: number; to: number; y: number; speed: number; every: number }
export interface Pickup { id: string; x: number; y: number; hidden?: boolean }

export interface LevelDef {
  id: LevelId
  width: number
  start: number
  /** Dusk turns to night between these tiles; omitted for a daytime level. */
  nightfall?: { from: number; to: number }
  blocks: Block[]
  ledges: Ledge[]
  hiddenLedges: Ledge[]
  movers: Mover[]
  crumblers: { x: number; y: number; w: number }[]
  water: { from: number; to: number }[]
  rollers: Roller[]
  swoops: Swoop[]
  gates: Gate[]
  /** While the leader is inside, the follower stays put. */
  /** Walls too tall to jump. Hiba and Nalshou stand at the paw mark `x` for a leg up; once on top at `haul`, Hiba pulls Nalshou up by rope. `top` is the wall's top row, `wall` its left face (a tile column). */
  /** The night taxi boss fight: it starts when the leader passes tile `trigger` and fights between tiles `left` and `right`. */
  taxi?: { trigger: number; left: number; right: number }
  /** Secret rooms behind tomb doors: `x` is the door's tile, `egg` the room that opens. */
  tombs?: { x: number; egg: 1 | 2 | 3 }[]
  boosts?: { x: number; haul: number; wall: number; top: number }[]
  tunnels: { from: number; to: number }[]
  crates: Crate[]
  flocks: Flock[]
  digs: { x: number; tag: string }[]
  postcards: Pickup[]
  tags: Pickup[]
  lanterns: number[]
  hints: { id: Key; x: number; speaker?: Key }[]
  karim: { x: number; say?: Key }[]
  /** Where Umm Karim waits at the end. */
  goal: number
  door: number
  souq: { from: number; to: number }
  balconies: { x: number; y: number }[]
  scenery: [string, number][]
  intro: Key
  ending: Key
  mosaic: 3 | 4
  /** Who waits at the end (a name key) and the tint of their sprite. */
  guide: Key
  /** Teta's note, read the first time each pickup is found. */
  notes?: Record<string, Key>
  /** Sprite key of the friend who waits; defaults to Umm Karim. */
  guideSprite?: string
  /** Sandstone look: tints terrain and swaps the backdrop. */
  desert?: boolean
}

const roof = (x: number, w: number, y = GROUND, h?: number): Block =>
  ({ x, y, w, h, top: 'rooftop-ledge', fill: 'ablaq-wall' })
const paving = (x: number, w: number, y = GROUND): Block =>
  ({ x, y, w, top: 'courtyard-paving', fill: 'limestone-wall' })

const tutorial: LevelDef = {
  id: 'tutorial',
  width: 180,
  start: 4,
  blocks: [
    paving(0, 30),
    roof(16, 4, 8, 1), roof(20, 4, 7, 2),
    paving(30, 10), roof(43, 7, 8), roof(53, 25),
    // Wall with a crawl space (24 px) underneath.
    { x: 58, y: 5, w: 6, h: 3.25, top: 'rooftop-ledge', fill: 'limestone-wall' },
    roof(78, 14, 6),
    paving(92, 6), paving(105, 75),
  ],
  ledges: [
    { x: 82, y: 3, w: 3, look: 'wood-planks' },
    { x: 126, y: 7, w: 4, look: 'awning' },
    { x: 131, y: 5, w: 6, look: 'awning' },
    { x: 142, y: 5, w: 3, look: 'awning' },
  ],
  hiddenLedges: [{ x: 150, y: 6, w: 3, look: 'wood-planks' }],
  movers: [], crumblers: [], water: [], rollers: [], swoops: [],
  gates: [{ id: 'gate', x: 66, latch: 61 }],
  tunnels: [{ from: 57.5, to: 64.5 }],
  crates: [{ x: 73, min: 69, wall: 78 }],
  flocks: [{ id: 'pigeons', awning: { x: 100, y: 8, w: 3, look: 'awning' }, from: 98, to: 105 }],
  digs: [{ x: 112, tag: 'tag-2' }],
  postcards: [
    { id: 'card-1', x: 22, y: 5.2 },
    { id: 'card-2', x: 83.5, y: 2.1 },
    { id: 'card-3', x: 151.5, y: 4, hidden: true },
  ],
  tags: [
    { id: 'tag-1', x: 46, y: 7.4 },
    { id: 'tag-2', x: 112, y: 8.4 }, // buried
    { id: 'tag-3', x: 143.5, y: 4.4 },
  ],
  lanterns: [28, 54, 70, 94, 120, 166],
  hints: [
    { id: 'hintJump', x: 12 }, { id: 'hintSwap', x: 26 }, { id: 'hintTunnel', x: 54.5 },
    { id: 'hintCrate', x: 71 }, { id: 'hintPigeons', x: 95 }, { id: 'hintDig', x: 109 },
    { id: 'hintFocus', x: 148 },
  ],
  karim: [{ x: 8 }, { x: 123, say: 'hintSouq' }, { x: 173 }],
  goal: 173,
  door: 177,
  souq: { from: 118, to: 160 },
  balconies: [{ x: 83.5, y: 3 }],
  scenery: [
    ['arched-door', 2], ['jasmine-pot', 11], ['lemon-tree', 14], ['terracotta-pot', 31], ['fountain', 36],
    ['jasmine-pot', 56], ['orange-basket', 68], ['terracotta-pot', 96], ['lemon-tree', 116],
    ['orange-basket', 129], ['terracotta-pot', 139], ['orange-basket', 157], ['fountain', 163],
    ['lemon-tree', 170], ['jasmine-pot', 175],
  ],
  intro: 'intro',
  ending: 'ending',
  mosaic: 3,
  guide: 'karim',
}

const damascus: LevelDef = {
  id: 'damascus',
  width: 272,
  start: 4,
  nightfall: { from: 55, to: 160 },
  blocks: [
    // Evening roofs.
    paving(0, 18), roof(21, 7), roof(31, 5, 7), roof(39, 6),
    // Barrel lane, entered after the loose planks.
    paving(60, 36), roof(96, 6, 7),
    // River: a stone pier between two rafts, then the water gate.
    paving(113, 3), paving(129, 33),
    // Night souq: a high roof that needs the crate, then the dark gap.
    roof(162, 10, 6), paving(189, 9),
    // Rooftop climb.
    roof(203, 9, 5), roof(218, 8, 5), roof(238, 8, 7), paving(246, 26),
  ],
  ledges: [
    { x: 72, y: 7, w: 3, look: 'awning' },
    { x: 82, y: 7, w: 3, look: 'awning' },
  ],
  hiddenLedges: [
    { x: 179, y: 7, w: 3, look: 'wood-planks' },
    { x: 184, y: 8, w: 3, look: 'wood-planks' },
  ],
  movers: [
    { x: 103, y: 8.75, w: 3, dx: 5, dy: 0, period: 6, phase: 0 },
    { x: 118, y: 8.75, w: 3, dx: 6, dy: 0, period: 5.5, phase: 0.5 },
    { x: 199, y: 8.5, w: 3, dx: 0, dy: -3.5, period: 6, phase: 0 },
    { x: 227, y: 6, w: 3, dx: 6, dy: 0, period: 6, phase: 0 },
  ],
  crumblers: [
    { x: 47, y: 9, w: 2 }, { x: 51.5, y: 9, w: 2 }, { x: 56, y: 9, w: 2 },
    { x: 214, y: 5, w: 2 },
  ],
  water: [{ from: 45, to: 60 }, { from: 102, to: 113 }, { from: 116, to: 129 }],
  rollers: [
    { from: 95, to: 66, speed: 105, every: 3 },
    { from: 261, to: 250, speed: 115, every: 2.7 },
  ],
  swoops: [
    { from: 213, to: 202, y: 3, speed: 100, every: 3.4 },
    { from: 237, to: 217, y: 2.9, speed: 130, every: 3 },
  ],
  gates: [{ id: 'watergate', x: 144, hold: 137.5, latch: 148 }],
  tunnels: [],
  crates: [{ x: 156, min: 153, wall: 162 }],
  flocks: [{ id: 'souq-pigeons', awning: { x: 174, y: 7.5, w: 3, look: 'awning' }, from: 172, to: 179 }],
  digs: [{ x: 168, tag: 'tag-2' }],
  postcards: [
    { id: 'card-1', x: 52.5, y: 6.4 },
    { id: 'card-2', x: 114.5, y: 6.2 },
    { id: 'card-3', x: 215, y: 2.6, hidden: true },
  ],
  tags: [
    { id: 'tag-1', x: 83.5, y: 6.3 },
    { id: 'tag-2', x: 168, y: 5.4 }, // buried
    { id: 'tag-3', x: 232, y: 4.8 },
  ],
  lanterns: [42, 63, 99, 132, 151, 165, 192, 220, 247],
  hints: [
    { id: 'dmPlanks', x: 43.5 }, { id: 'dmBarrels', x: 64.5 }, { id: 'dmRiver', x: 100 },
    { id: 'dmGate', x: 134 }, { id: 'dmCrate', x: 153 }, { id: 'dmDark', x: 170.5 },
    { id: 'dmSwifts', x: 194 },
  ],
  karim: [{ x: 9 }, { x: 130.5, say: 'dmHalfway' }, { x: 264 }],
  goal: 264,
  door: 268,
  souq: { from: 128, to: 195 },
  balconies: [{ x: 24, y: 9.4 }, { x: 206, y: 5.6 }, { x: 241, y: 7.4 }],
  scenery: [
    ['arched-door', 2], ['jasmine-pot', 12], ['lemon-tree', 15], ['terracotta-pot', 23], ['jasmine-pot', 43],
    ['orange-basket', 61], ['terracotta-pot', 69], ['jasmine-pot', 98], ['fountain', 134],
    ['orange-basket', 141], ['lemon-tree', 150], ['terracotta-pot', 159], ['jasmine-pot', 171],
    ['orange-basket', 191], ['terracotta-pot', 197], ['jasmine-pot', 210], ['terracotta-pot', 224],
    ['fountain', 253], ['lemon-tree', 257], ['jasmine-pot', 262], ['lemon-tree', 271],
  ],
  intro: 'dmIntro',
  ending: 'dmEnding',
  mosaic: 4,
  guide: 'karim',
}

const sand = (x: number, w: number, y = GROUND, h?: number): Block =>
  ({ x, y, w, h, top: 'sand-top', fill: 'sand-fill' })

const petra: LevelDef = {
  id: 'petra',
  width: 284,
  start: 4,
  desert: true,
  nightfall: { from: 150, to: 236 },
  blocks: [
    // The road in, then the first steps of the Siq.
    sand(0, 20), sand(23, 5, 8), sand(31, 5, 7), sand(39, 6, 8),
    // Ground beyond the crumbling steps, then the boulder lane.
    sand(48, 22), sand(59, 3, 6), sand(84, 30),
    // The crate wall and its high ledge.
    sand(116, 34), sand(150, 10, 6),
    // Two rope lifts and the rock between them.
    sand(171, 3, 6), sand(187, 12, 6), sand(202, 6, 8),
    // The last stretch to the Treasury.
    sand(211, 70), sand(226, 3, 6),
  ],
  ledges: [
    { x: 95, y: 7, w: 3, look: 'sand-planks' },
    { x: 105, y: 7, w: 3, look: 'sand-planks' },
  ],
  hiddenLedges: [],
  movers: [
    { x: 161, y: 5.75, w: 3, dx: 5, dy: 0, period: 6, phase: 0 },
    { x: 176, y: 5.75, w: 3, dx: 6, dy: 0, period: 5.5, phase: 0.5 },
  ],
  crumblers: [{ x: 72.5, y: 9, w: 2 }, { x: 77, y: 9, w: 2 }, { x: 81.5, y: 9, w: 2 }],
  water: [],
  rollers: [{ from: 112, to: 88, speed: 105, every: 3 }, { from: 281, to: 262, speed: 110, every: 3 }],
  taxi: { trigger: 236, left: 231, right: 272 },
  tombs: [{ x: 50, egg: 1 }, { x: 119, egg: 2 }, { x: 214, egg: 3 }],
  boosts: [{ x: 56.5, haul: 60.5, wall: 59, top: 6 }, { x: 223.5, haul: 227.5, wall: 226, top: 6 }],
  swoops: [],
  gates: [],
  tunnels: [],
  crates: [{ x: 144, min: 141, wall: 150 }],
  flocks: [],
  digs: [{ x: 155, tag: 'tag-2' }],
  postcards: [
    { id: 'card-1', x: 77.8, y: 7.7 },
    { id: 'card-2', x: 172.5, y: 3.2 },
    { id: 'card-3', x: 33, y: 5.2 },
  ],
  tags: [
    { id: 'tag-1', x: 96.5, y: 6.3 },
    { id: 'tag-2', x: 155, y: 5.4 }, // buried
    { id: 'tag-3', x: 205, y: 6.4 },
  ],
  lanterns: [18, 42, 52, 86, 100, 130, 154, 172, 190, 205, 220, 236, 262],
  hints: [
    { id: 'ptSiq', x: 12 }, { id: 'ptBoost', x: 53 }, { id: 'ptSteps', x: 66 }, { id: 'ptBoulders', x: 86 },
    { id: 'ptCrate', x: 136 }, { id: 'ptDig', x: 152 }, { id: 'ptLifts', x: 158 }, { id: 'ptBoost2', x: 219 },
  ],
  karim: [{ x: 9 }, { x: 128, say: 'ptHalfway' }, { x: 274 }],
  goal: 274,
  door: 280,
  souq: { from: -100, to: -100 },
  balconies: [],
  scenery: [
    ['pt-palm', 2], ['pt-jars', 9.5], ['pt-stall', 14], ['pt-palm', 18], ['pt-tomb', 50], ['pt-jars', 53],
    ['pt-brazier', 55], ['pt-palm', 65], ['pt-brazier', 87], ['pt-camel', 91], ['pt-palm', 109], ['pt-jars', 112],
    ['pt-tomb', 119], ['pt-stall', 124.5], ['pt-palm', 134], ['pt-jars', 138], ['pt-brazier', 158], ['pt-palm', 192],
    ['pt-jars', 196], ['pt-brazier', 203], ['pt-tomb', 214], ['pt-palm', 219], ['pt-camel', 233], ['pt-palm', 239],
    ['pt-brazier', 249], ['pt-jars', 244],
  ],
  notes: { 'card-3': 'ptNote3', 'card-1': 'ptNote1', 'card-2': 'ptNote2' },
  intro: 'ptIntro',
  ending: 'ptEnding',
  mosaic: 4,
  guide: 'hamdan',
  guideSprite: 'hamdan',
}

export const LEVELS: Record<LevelId, LevelDef> = { tutorial, damascus, petra }
