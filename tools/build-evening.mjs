// Evening art for chapter 1, derived from the daytime Damascus layers plus a few drawn sprites.
// Run after build-assets from the project root: node tools/build-evening.mjs
import { blank, readPng, writePng } from './png.mjs'

const IN = 'assets/damascus/backgrounds', OUT = 'assets/damascus/evening'
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const set = (img, x, y, rgb, a = 255) => {
  if (x >= 0 && y >= 0 && x < img.w && y < img.h) img.data.set([...rgb, a], (y * img.w + x) * 4)
}

// ---------- sky: dithered dusk gradient, stars and a crescent ----------
const stops = [[0, [18, 20, 52]], [0.35, [42, 36, 88]], [0.6, [92, 58, 112]], [0.78, [168, 88, 106]], [1, [232, 146, 96]]]
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
const wide = blank(1280, 360)
for (let y = 0; y < 360; y++) for (let x = 0; x < 1280; x++) {
  const k = Math.min(1, Math.max(0, y / 300 + (bayer[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.09))
  // Snap to bands so the dithering reads as pixel art.
  const q = Math.round(k * 22) / 22
  const i = Math.max(1, stops.findIndex(s => s[0] >= q))
  const [a, ca] = stops[i - 1], [b, cb] = stops[i]
  set(wide, x, y, ca.map((v, c) => Math.round(v + (cb[c] - v) * (q - a) / (b - a))))
}
for (let n = 0; n < 300; n++) {
  const x = Math.floor(random() * 1276) + 2, y = Math.floor(random() ** 1.6 * 190) + 1
  set(wide, x, y, random() < 0.2 ? [255, 244, 210] : [180, 184, 232])
  if (n % 17 === 0) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) set(wide, x + dx, y + dy, [150, 150, 205])
}
for (let y = -16; y <= 16; y++) for (let x = -16; x <= 16; x++) {
  if (x * x + y * y <= 225 && (x - 7) ** 2 + (y + 4) ** 2 > 190) set(wide, 128 + x, 66 + y, [255, 238, 190])
}
writePng(`${OUT}/sky.png`, wide)

// ---------- night versions of the keyed layers, with lit windows and lamps ----------
function night(name, mul, add, windows) {
  const src = readPng(`${IN}/${name}.png`), out = blank(src.w, src.h)
  const lum = i => src.data[i * 4] * 0.3 + src.data[i * 4 + 1] * 0.59 + src.data[i * 4 + 2] * 0.11
  for (let i = 0; i < src.w * src.h; i++) {
    const j = i * 4, [r, g, b, a] = src.data.subarray(j, j + 4)
    if (!a) continue
    const glow = windows.lamps && r > 225 && g > 165 && b < 120
    const rgb = glow ? [255, 206, 112] : [r, g, b].map((v, c) => Math.round(v * mul[c] + add[c]))
    out.data.set([...rgb, a], j)
  }
  // Small dark openings become warm windows, a random share of them.
  const seen = new Uint8Array(src.w * src.h)
  const opening = i => src.data[i * 4 + 3] && lum(i) < windows.dark && src.data[i * 4] >= src.data[i * 4 + 1]
  for (let start = 0; start < src.w * src.h; start++) {
    if (seen[start] || !opening(start)) continue
    const stack = [start], pts = []
    seen[start] = 1
    while (stack.length) {
      const i = stack.pop()
      pts.push(i)
      for (const j of [i - 1, i + 1, i - src.w, i + src.w]) {
        if (j >= 0 && j < seen.length && !seen[j] && opening(j)) { seen[j] = 1; stack.push(j) }
      }
    }
    if (pts.length < 3 || pts.length > windows.size || random() > windows.share) continue
    const colour = random() < 0.75 ? [255, 190, 92] : [255, 226, 150]
    for (const i of pts) out.data.set(colour, i * 4)
  }
  writePng(`${OUT}/${name}.png`, out)
}
night('city', [0.24, 0.24, 0.4], [18, 16, 44], { dark: 140, size: 30, share: 0.3 })
night('courtyard', [0.32, 0.28, 0.4], [16, 10, 34], { dark: 105, size: 60, share: 0.3, lamps: true })
night('souq', [0.48, 0.36, 0.42], [16, 8, 28], { dark: 60, size: 30, share: 0.12, lamps: true })

// ---------- drawn sprites ----------
const barrel = blank(30, 30)
for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) {
  const dx = x - 14.5, dy = y - 14.5, d = Math.hypot(dx, dy)
  if (d > 15) continue
  let c = Math.floor((x + 1) / 5) % 2 ? [160, 94, 48] : [180, 110, 56]
  if (x % 5 === 4) c = [104, 56, 32]
  if (d > 13.6) c = [42, 23, 16]
  else if (d > 11) c = dy + dx < 0 ? [150, 150, 158] : [92, 90, 104]
  else if (d > 10) c = [60, 34, 22]
  else if (d < 3) c = d < 1.6 ? [226, 178, 80] : [60, 34, 22]
  set(barrel, x, y, c)
}
writePng(`${OUT}/barrel.png`, barrel)

// Two frames of a swift, facing left.
const swift = [[
  '..........dd..........', '.........dbd..........', '.........dbbd.........', '..........dbbd........',
  '....ddd...dbbbd.......', '...dbbbdddbbbbd.......', '.oodbebbbbbbbbbddd....', '...dwwbbbbbbbbbbbbdd..',
  '....dwwwwwbbbbddddbbd.', '......dddwwddd.....dd.', '.........dd...........', '......................',
], [
  '......................', '......................', '......................', '......................',
  '....ddd...............', '...dbbbdddddddd.......', '.oodbebbbbbbbbbddd....', '...dwwbbbbbbbbbbbbdd..',
  '....dwwwwbbbbbbdddbbd.', '......ddddbbbbd....dd.', '..........dbbbd.......', '...........ddd........',
]]
const colours = { d: [28, 22, 44], b: [104, 98, 146], w: [224, 216, 234], e: [255, 255, 255], o: [255, 184, 70] }
const birds = blank(44, 12)
swift.forEach((rows, f) => rows.forEach((row, y) => [...row].forEach((ch, x) => colours[ch] && set(birds, f * 22 + x, y, colours[ch]))))
writePng(`${OUT}/swift.png`, birds)

// Soft stepped light used (additively) around lamps.
const glow = blank(96, 96)
for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
  const k = 1 - Math.hypot(x - 47.5, y - 47.5) / 48
  if (k > 0) set(glow, x, y, [255, 180, 90], Math.round(Math.ceil(k * 8) / 8 * k * 190))
}
writePng(`${OUT}/glow.png`, glow)
console.log('evening art done')
