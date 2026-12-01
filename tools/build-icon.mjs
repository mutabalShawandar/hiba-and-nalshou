// Android launcher icon and splash screens, composed from the game's own pixel art.
// Run from the project root: node tools/build-icon.mjs
import { blank, readPng, writePng } from './png.mjs'

const RES = 'android/app/src/main/res'
const DP = 16 // master pixels per dp; the adaptive icon is 108 dp square
const SIZE = 108 * DP

const hiba = readPng('assets/damascus/characters/hiba.png')
const dog = readPng('assets/damascus/characters/nalshou.png')
const terrain = readPng('assets/damascus/tiles/terrain.png')

/** A frame cut to its drawn pixels, keeping only the top `rows`: a head-and-shoulders portrait. */
function bust(sheet, frame, fw, fh, rows) {
  const ox = (frame % 8) * fw, oy = Math.floor(frame / 8) * fh
  let x0 = fw, y0 = fh, x1 = 0
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    if (!sheet.data[((oy + y) * sheet.w + ox + x) * 4 + 3]) continue
    y0 = Math.min(y0, y)
  }
  for (let y = y0; y < y0 + rows; y++) for (let x = 0; x < fw; x++) {
    if (!sheet.data[((oy + y) * sheet.w + ox + x) * 4 + 3]) continue
    x0 = Math.min(x0, x); x1 = Math.max(x1, x)
  }
  const out = blank(x1 - x0 + 1, rows)
  for (let y = 0; y < rows; y++) {
    const from = ((oy + y0 + y) * sheet.w + ox + x0) * 4
    sheet.data.copy(out.data, y * out.w * 4, from, from + out.w * 4)
  }
  return out
}

/** Alpha-blends `src` onto `dst`, enlarged by a whole number with hard pixel edges. */
function paint(dst, src, ox, oy, scale = 1, flip = false) {
  for (let y = 0; y < src.h * scale; y++) for (let x = 0; x < src.w * scale; x++) {
    const dx = Math.round(ox) + x, dy = Math.round(oy) + y
    if (dx < 0 || dy < 0 || dx >= dst.w || dy >= dst.h) continue
    const sx = Math.floor(x / scale), s = (Math.floor(y / scale) * src.w + (flip ? src.w - 1 - sx : sx)) * 4
    blend(dst, (dy * dst.w + dx) * 4, src.data.subarray(s, s + 3), src.data[s + 3] / 255)
  }
}
function blend(img, i, rgb, a) {
  if (a <= 0) return
  const under = img.data[i + 3] / 255, out = a + under * (1 - a)
  for (let c = 0; c < 3; c++) img.data[i + c] = Math.round((rgb[c] * a + img.data[i + c] * under * (1 - a)) / out)
  img.data[i + 3] = Math.round(out * 255)
}

/** Averages blocks of pixels, so every density is smooth and true to the master. */
function resize(src, w, h) {
  const out = blank(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xa = x * src.w / w, xb = (x + 1) * src.w / w, ya = y * src.h / h, yb = (y + 1) * src.h / h
    let r = 0, g = 0, b = 0, a = 0, area = 0
    for (let sy = Math.floor(ya); sy < yb; sy++) for (let sx = Math.floor(xa); sx < xb; sx++) {
      const k = (Math.min(xb, sx + 1) - Math.max(xa, sx)) * (Math.min(yb, sy + 1) - Math.max(ya, sy))
      const i = (sy * src.w + sx) * 4, alpha = src.data[i + 3] * k
      r += src.data[i] * alpha; g += src.data[i + 1] * alpha; b += src.data[i + 2] * alpha; a += alpha; area += k
    }
    if (a) out.data.set([r / a, g / a, b / a, a / area].map(Math.round), (y * w + x) * 4)
  }
  return out
}

// ---------- background: dusk sky, a large low sun and a few stars ----------
const stops = [[0, [30, 28, 74]], [0.45, [86, 56, 112]], [0.7, [190, 94, 104]], [1, [244, 166, 98]]]
const background = blank(SIZE, SIZE)
const cell = DP * 2 // the sky is drawn on a coarse grid to match the pixel art
for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell)
  const k = Math.min(1, ((gy + ((gx + gy) % 2) * 0.5) * cell) / (SIZE * 0.82))
  const i = Math.max(1, stops.findIndex(s => s[0] >= k))
  const [a, ca] = stops[i - 1], [b, cb] = stops[i]
  let rgb = ca.map((v, c) => Math.round(v + (cb[c] - v) * (k - a) / (b - a)))
  const sun = Math.hypot((gx + 0.5) * cell - SIZE / 2, (gy + 0.5) * cell - SIZE * 0.52)
  if (sun < 27 * DP) rgb = [255, 214, 138]
  else if (sun < 31 * DP) rgb = [247, 176, 112]
  background.data.set([...rgb, 255], (y * SIZE + x) * 4)
}
const star = blank(1, 1)
star.data.set([255, 244, 214, 255])
for (const [x, y] of [[24, 25], [37, 19], [79, 22], [88, 36], [19, 42], [66, 15]]) paint(background, star, x * DP, y * DP, DP)

// ---------- foreground: the two friends facing each other over a rooftop ledge ----------
const SCALE = 17
const foreground = blank(SIZE, SIZE)
const ledgeTop = 74 * DP
const girl = bust(hiba, 0, 64, 80, 40)
const retriever = bust(dog, 10, 64, 48, 28)
const gap = -2 * SCALE
const left = (SIZE - (girl.w + retriever.w) * SCALE - gap) / 2
paint(foreground, girl, left, ledgeTop - girl.h * SCALE + SCALE, SCALE)
paint(foreground, retriever, left + girl.w * SCALE + gap, ledgeTop - retriever.h * SCALE + SCALE, SCALE, true)
const ledge = blank(64, 40)
for (let y = 0; y < ledge.h; y++) terrain.data.copy(ledge.data, y * 64 * 4, y * terrain.w * 4, (y * terrain.w + 64) * 4)
for (let x = 0; x < SIZE; x += 64 * 10) paint(foreground, ledge, x, ledgeTop, 10)

// ---------- launcher icons ----------
const full = blank(SIZE, SIZE)
paint(full, background, 0, 0)
paint(full, foreground, 0, 0)
// The part a launcher shows: the central 72 dp.
const view = blank(72 * DP, 72 * DP)
paint(view, full, -18 * DP, -18 * DP)
function masked(inside) {
  const out = blank(view.w, view.h)
  view.data.copy(out.data)
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    if (!inside((x + 0.5) / out.w - 0.5, (y + 0.5) / out.h - 0.5)) out.data[(y * out.w + x) * 4 + 3] = 0
  }
  return out
}
const rounded = masked((x, y) => Math.hypot(Math.max(0, Math.abs(x) - 0.31), Math.max(0, Math.abs(y) - 0.31)) <= 0.15)
const round = masked((x, y) => Math.hypot(x, y) <= 0.48)

for (const [density, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const dir = `${RES}/mipmap-${density}`
  writePng(`${dir}/ic_launcher_background.png`, resize(background, 108 * k, 108 * k))
  writePng(`${dir}/ic_launcher_foreground.png`, resize(foreground, 108 * k, 108 * k))
  writePng(`${dir}/ic_launcher.png`, resize(rounded, 48 * k, 48 * k))
  writePng(`${dir}/ic_launcher_round.png`, resize(round, 48 * k, 48 * k))
}
// Store listing size, also useful as a preview.
writePng('docs/icon.png', resize(rounded, 512, 512))

// ---------- splash screens (Android 11 and earlier) ----------
const SPLASH = [30, 28, 74]
for (const [folder, w, h] of [
  ['drawable', 480, 320],
  ['drawable-land-mdpi', 480, 320], ['drawable-land-hdpi', 800, 480], ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960], ['drawable-land-xxxhdpi', 1920, 1280],
  ['drawable-port-mdpi', 320, 480], ['drawable-port-hdpi', 480, 800], ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600], ['drawable-port-xxxhdpi', 1280, 1920],
]) {
  const img = blank(w, h)
  for (let i = 0; i < w * h; i++) img.data.set([...SPLASH, 255], i * 4)
  const side = Math.round(Math.min(w, h) * 0.45)
  paint(img, resize(round, side, side), (w - side) / 2, (h - side) / 2)
  writePng(`${RES}/${folder}/splash.png`, img)
}
console.log('icon and splash screens written')
