// Chapter 1 layout. Horizontal values are in 32 px tiles; vertical values are rows from the top.
export const TILE = 32
export const GROUND = 9

export interface Block { x: number; y: number; w: number; h?: number; top: string; fill: string }
export interface Ledge { x: number; y: number; w: number; look: 'awning' | 'wood-planks' }

const roof = (x: number, w: number, y = GROUND, h?: number): Block =>
  ({ x, y, w, h, top: 'rooftop-ledge', fill: 'ablaq-wall' })
const paving = (x: number, w: number, y = GROUND): Block =>
  ({ x, y, w, top: 'courtyard-paving', fill: 'limestone-wall' })

export const level = {
  width: 180,
  start: { x: 4 },
  blocks: [
    paving(0, 30),
    roof(16, 4, 8, 1), roof(20, 4, 7, 2),
    paving(30, 10), roof(43, 7, 8), roof(53, 25),
    // Wall with a crawl space (24 px) underneath.
    { x: 58, y: 5, w: 6, h: 3.25, top: 'rooftop-ledge', fill: 'limestone-wall' },
    roof(78, 14, 6),
    paving(92, 6), paving(105, 75),
  ] as Block[],
  ledges: [
    { x: 82, y: 3, w: 3, look: 'wood-planks' },
    { x: 126, y: 7, w: 4, look: 'awning' },
    { x: 131, y: 5, w: 6, look: 'awning' },
    { x: 142, y: 5, w: 3, look: 'awning' },
  ] as Ledge[],
  hiddenLedge: { x: 150, y: 6, w: 3, look: 'wood-planks' } as Ledge,
  gate: { x: 66 },
  plate: { x: 61 },
  /** While the leader is inside, the follower stays put. */
  tunnel: { from: 57.5, to: 64.5 },
  crate: { x: 73, min: 69, wall: 78 },
  pigeons: { awning: { x: 100, y: 8, w: 3, look: 'awning' } as Ledge, from: 98, to: 105 },
  digSpot: { x: 112 },
  postcards: [
    { id: 'card-1', x: 22, y: 5.2, hidden: false },
    { id: 'card-2', x: 83.5, y: 2.1, hidden: false },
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
  ] as const,
  karim: { start: 8, souq: 123, end: 173 },
  door: 177,
  souq: { from: 118, to: 160 },
  scenery: [
    ['arched-door', 2], ['jasmine-pot', 11], ['lemon-tree', 14], ['terracotta-pot', 31], ['fountain', 36],
    ['jasmine-pot', 56], ['orange-basket', 68], ['terracotta-pot', 96], ['lemon-tree', 116],
    ['orange-basket', 129], ['terracotta-pot', 139], ['orange-basket', 157], ['fountain', 163],
    ['lemon-tree', 170], ['jasmine-pot', 175],
  ] as [string, number][],
}
