// Draws Petra's sandstone ground: banded rock strata with cracks, topped by a lip of wind-blown sand.
// Run with `node tools/build-petra-ground.mjs`. Tiles are 128 x 128, seamless on both axes, drawn at 1:1.
import { blank, writePng } from './png.mjs'

const N = 128
let seed = 90210
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)

/** Smooth noise that wraps at the tile edge, with `cells` lattice points per side. */
function periodic(cells) {
  const g = Array.from({ length: cells * cells }, rand)
  const at = (x, y) => g[((y % cells) + cells) % cells * cells + ((x % cells) + cells) % cells]
  const ease = t => t * t * (3 - 2 * t)
  return (x, y) => {
    const fx = (x / N) * cells, fy = (y / N) * cells
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = ease(fx - x0), ty = ease(fy - y0)
    const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx
    const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx
    return top * (1 - ty) + bottom * ty
  }
}
const warp = periodic(4), grain = periodic(16), blotch = periodic(8), crack = periodic(6), pebble = periodic(32)

// Dark to light: the rock ramp, then the sand ramp.
const ROCK = [0x2e1214, 0x4a1d1c, 0x6b2b22, 0x8c3d2a, 0xb0553a, 0xcf7348, 0xe69658].map(hex)
const SAND = [0xb9764a, 0xd69a5c, 0xe8b673, 0xf5cf8e, 0xffe3a8].map(hex)
function hex(v) { return [(v >> 16) & 255, (v >> 8) & 255, v & 255] }
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
const ramp = (colors, v, x, y) => {
  const scaled = Math.min(colors.length - 1 - 1e-6, Math.max(0, v) * (colors.length - 1))
  const i = Math.floor(scaled)
  return colors[i + (scaled - i > BAYER[y & 3][x & 3] / 16 ? 1 : 0)]
}

/** Brightness of the rock at a point in the repeating block, before colour. */
function rock(x, y) {
  // Wavy horizontal strata, four bands per block, with a lit upper edge and a shaded lower one.
  const bend = (warp(x, y) - 0.5) * 22 + (blotch(x, y) - 0.5) * 6
  const phase = (((y + bend) / N) * 4) % 1
  const band = 0.34 + 0.3 * Math.sin(phase * Math.PI) + (phase < 0.07 ? 0.22 : 0) - (phase > 0.93 ? 0.16 : 0)
  const v = band + (grain(x, y) - 0.5) * 0.26 + (blotch(x, y) - 0.5) * 0.18
  // Hairline cracks: where a second noise field crosses a narrow value.
  const c = Math.abs(crack(x + 17, y * 1.4) - 0.5)
  return { v, cracked: c < 0.012 && y % N > 3 }
}

function paint(img, x, y, rgb) {
  const i = (y * N + x) * 4
  img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255
}

/** The face of the rock. `shift` offsets rows so that the fill tile continues the top tile's strata. */
function face(shift) {
  const img = blank(N, N)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const { v, cracked } = rock(x, (y + shift) % N)
    paint(img, x, y, cracked ? ROCK[0] : ramp(ROCK, v, x, y))
    // A few chips of light catch the grain.
    if (!cracked && pebble(x * 3, y * 3) > 0.9 && v > 0.45) paint(img, x, y, ROCK[Math.min(6, 4 + (pebble(x, y) > 0.5 ? 2 : 1))])
  }
  return img
}

const fill = face(64)

// The top tile: rock face (global rows 0..127) under a sand cap whose lower edge undulates.
const top = face(0)
for (let x = 0; x < N; x++) {
  const lip = 15 + Math.round((warp(x * 1.0, 3) - 0.5) * 12 + (grain(x * 2, 9) - 0.5) * 5)
  for (let y = 0; y < lip; y++) {
    const depth = y / lip
    // Lit from above: brightest at the top, deepening to a warm shadow under the lip.
    const dune = 0.78 - depth * 0.55 + (grain(x, y * 2) - 0.5) * 0.16
    paint(top, x, y, ramp(SAND, dune, x, y))
  }
  // A dark shadow line cast by the lip, then a soft one below it.
  paint(top, x, lip, ROCK[0])
  if (lip + 1 < N) paint(top, x, lip + 1, ROCK[1])
  if (lip + 2 < N && x % 2 === 0) paint(top, x, lip + 2, ROCK[2])
  // Grains and pebbles scattered on the sand.
  if (lip > 6 && pebble(x * 2, 5) > 0.82) paint(top, x, 2 + Math.floor(pebble(x, 77) * (lip - 6)), SAND[0])
  if (pebble(x, 40) > 0.9) { paint(top, x, 1, SAND[4]); paint(top, x, 0, SAND[4]) }
}
// Rows 48..63 of the top tile join the fill tile's first rows, so make them match at the seam.
for (let y = 48; y < 64; y++) for (let x = 0; x < N; x++) {
  const { v, cracked } = rock(x, y)
  paint(top, x, y, cracked ? ROCK[0] : ramp(ROCK, v, x, y))
}

writePng('assets/petra/sand-top.png', top)
writePng('assets/petra/sand-fill.png', fill)
console.log('Petra ground written')
