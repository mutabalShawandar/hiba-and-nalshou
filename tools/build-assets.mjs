// Turns the generated Damascus source art into game-ready pixel assets.
// Run from the project root: node tools/build-assets.mjs   (no dependencies)
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const OUT = 'assets/damascus'

// ---------- PNG ----------
function readPng(file) {
  const b = fs.readFileSync(file)
  let p = 8, w, h, type
  const idat = []
  while (p < b.length) {
    const len = b.readUInt32BE(p), tag = b.toString('ascii', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len)
    if (tag === 'IHDR') {
      w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]
      if (d[8] !== 8 || (type !== 2 && type !== 6) || d[12] !== 0) throw new Error(`${file}: unsupported PNG format`)
    }
    if (tag === 'IDAT') idat.push(d)
    p += len + 12
  }
  const n = type === 6 ? 4 : 3, stride = w * n, raw = zlib.inflateSync(Buffer.concat(idat))
  const px = Buffer.alloc(h * stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const a = x >= n ? px[y * stride + x - n] : 0
      const up = y ? px[(y - 1) * stride + x] : 0
      const c = y && x >= n ? px[(y - 1) * stride + x - n] : 0
      let pred = 0
      if (f === 1) pred = a
      else if (f === 2) pred = up
      else if (f === 3) pred = (a + up) >> 1
      else if (f === 4) {
        const q = a + up - c, qa = Math.abs(q - a), qb = Math.abs(q - up), qc = Math.abs(q - c)
        pred = qa <= qb && qa <= qc ? a : qb <= qc ? up : c
      }
      px[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + pred) & 255
    }
  }
  const img = blank(w, h)
  for (let i = 0; i < w * h; i++) {
    img.data[i * 4] = px[i * n]; img.data[i * 4 + 1] = px[i * n + 1]; img.data[i * 4 + 2] = px[i * n + 2]
    img.data[i * 4 + 3] = n === 4 ? px[i * n + 3] : 255
  }
  return img
}

const CRC = Array.from({ length: 256 }, (_, i) => {
  let c = i
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function chunk(tag, data) {
  const body = Buffer.concat([Buffer.from(tag), data])
  let c = 0xffffffff
  for (const v of body) c = CRC[(c ^ v) & 255] ^ (c >>> 8)
  const head = Buffer.alloc(4), tail = Buffer.alloc(4)
  head.writeUInt32BE(data.length); tail.writeUInt32BE((c ^ 0xffffffff) >>> 0)
  return Buffer.concat([head, body, tail])
}
function writePng(file, img) {
  const { w, h, data } = img, raw = Buffer.alloc(h * (w * 4 + 1))
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]))
}

// ---------- image helpers ----------
function blank(w, h) { return { w, h, data: Buffer.alloc(w * h * 4) } }
function blit(dst, src, ox, oy) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const dx = ox + x, dy = oy + y, s = (y * src.w + x) * 4
    if (dx < 0 || dy < 0 || dx >= dst.w || dy >= dst.h || src.data[s + 3] < 128) continue
    src.data.copy(dst.data, (dy * dst.w + dx) * 4, s, s + 4)
  }
}
function keyMagenta(img) {
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] - d[i + 1] > 90 && d[i + 2] - d[i + 1] > 90 && d[i] > 150 && d[i + 2] > 130) d[i + 3] = 0
  }
  // Peel the purple fringe left where art blends into the key colour.
  const { w, h } = img
  for (let pass = 0; pass < 3; pass++) {
    const edge = []
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4
      if (!d[i + 3] || d[i] - d[i + 1] < 40 || d[i + 2] - d[i + 1] < 40) continue
      if (!d[i - 1] || !d[i + 7] || !d[i - w * 4 + 3] || !d[i + w * 4 + 3]) edge.push(i)
    }
    for (const i of edge) d[i + 3] = 0
  }
  return img
}

// Splits a keyed sheet into grid cells. Each connected shape goes to the cell holding its centre,
// so art that slightly crosses a cell edge stays whole.
function cells(img, cols, rows) {
  const { w, h, data } = img, seen = new Uint8Array(w * h)
  const groups = Array.from({ length: cols * rows }, () => [])
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !data[start * 4 + 3]) continue
    const stack = [start], pts = []
    seen[start] = 1
    let sx = 0, sy = 0
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w
      pts.push(i); sx += x; sy += y
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, j = ny * w + nx
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[j] && data[j * 4 + 3]) { seen[j] = 1; stack.push(j) }
      }
    }
    if (pts.length < 60) continue
    const col = Math.floor(sx / pts.length / w * cols), row = Math.floor(sy / pts.length / h * rows)
    for (const i of pts) groups[row * cols + col].push(i)
  }
  return groups.map((pts, index) => {
    if (!pts.length) throw new Error(`empty sheet cell ${index}`)
    let x0 = w, y0 = h, x1 = 0, y1 = 0
    for (const i of pts) {
      const x = i % w, y = (i - x) / w
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    const out = blank(x1 - x0 + 1, y1 - y0 + 1)
    for (const i of pts) {
      const x = i % w, y = (i - x) / w
      data.copy(out.data, ((y - y0) * out.w + x - x0) * 4, i * 4, i * 4 + 4)
    }
    return { img: out, bottom: y1, row: Math.floor(index / cols) }
  })
}

// Median-cut palette shared by a set of images.
function palette(images, size) {
  const sample = []
  for (const im of images) for (let i = 0; i < im.data.length; i += 4 * 7) {
    if (im.data[i + 3]) sample.push([im.data[i], im.data[i + 1], im.data[i + 2]])
  }
  const boxes = [sample]
  while (boxes.length < size) {
    let best = -1, channel = 0, score = 0
    boxes.forEach((box, b) => {
      if (box.length < 2) return
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0
        for (const p of box) { lo = Math.min(lo, p[c]); hi = Math.max(hi, p[c]) }
        const s = (hi - lo) * Math.sqrt(box.length)
        if (s > score) { score = s; best = b; channel = c }
      }
    })
    if (best < 0) break
    const box = boxes[best].sort((a, b) => a[channel] - b[channel]), mid = box.length >> 1
    boxes.splice(best, 1, box.slice(0, mid), box.slice(mid))
  }
  return boxes.map(box => [0, 1, 2].map(c => Math.round(box.reduce((s, p) => s + p[c], 0) / box.length)))
}

// Downscales onto a hard pixel grid: each output pixel takes the most common palette colour of its block.
function pixelize(src, w, h, pal) {
  const out = blank(w, h), cache = new Map()
  const nearest = (r, g, b) => {
    const key = (r << 16) | (g << 8) | b
    let v = cache.get(key)
    if (v === undefined) {
      let d = Infinity
      pal.forEach((p, i) => {
        const e = 2 * (p[0] - r) ** 2 + 4 * (p[1] - g) ** 2 + 3 * (p[2] - b) ** 2
        if (e < d) { d = e; v = i }
      })
      cache.set(key, v)
    }
    return v
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xa = Math.floor(x * src.w / w), xb = Math.max(xa + 1, Math.floor((x + 1) * src.w / w))
    const ya = Math.floor(y * src.h / h), yb = Math.max(ya + 1, Math.floor((y + 1) * src.h / h))
    const votes = new Map()
    let solid = 0
    for (let sy = ya; sy < yb; sy++) for (let sx = xa; sx < xb; sx++) {
      const i = (sy * src.w + sx) * 4
      if (!src.data[i + 3]) continue
      solid++
      const c = nearest(src.data[i], src.data[i + 1], src.data[i + 2])
      // Centre samples count double so one-pixel details survive.
      const centre = Math.abs(sx - (xa + xb - 1) / 2) <= (xb - xa) / 4 && Math.abs(sy - (ya + yb - 1) / 2) <= (yb - ya) / 4
      votes.set(c, (votes.get(c) || 0) + (centre ? 2 : 1))
    }
    if (solid * 2 < (xb - xa) * (yb - ya)) continue
    const [c] = [...votes].sort((a, b) => b[1] - a[1])[0]
    out.data.set([...pal[c], 255], (y * w + x) * 4)
  }
  return out
}
const scaled = (img, k, pal) => pixelize(img, Math.max(1, Math.round(img.w * k)), Math.max(1, Math.round(img.h * k)), pal)

// ---------- sources ----------
const board = JSON.parse(fs.readFileSync('canvas/boards/a2b904fd-b77d-45ab-ae8f-ba612407ecc5.json', 'utf8'))
const registry = JSON.parse(fs.readFileSync('canvas/assets.json', 'utf8')).assets
function source(nodeId) {
  const node = board.nodes.find(n => n.id === nodeId)
  const asset = node && registry[node.data.assetId]
  if (!asset) throw new Error(`no generated image for ${nodeId}`)
  return readPng(asset.path)
}
const manifest = {
  level: 'damascus', designResolution: [640, 360], tileSize: 32,
  characters: {}, tiles: {}, props: {}, backgrounds: {}, minigame: {}, ui: {},
}

// ---------- characters ----------
function character(name, sheets, size, anims, heightPx, colours = 40) {
  const loaded = sheets.map(s => ({ ...s, frames: cells(keyMagenta(source(s.node)), s.cols, s.rows) }))
  const base = size ?? heightPx / loaded[0].frames[0].img.h
  const pal = palette(loaded.flatMap(s => s.frames.map(f => f.img)), colours)
  const frames = loaded.flatMap(s => {
    const k = base * (s.adjust ?? 1)
    return s.frames.map(f => {
      // Movement sheets keep each frame's height above the row's ground line.
      const ground = Math.max(...s.frames.filter(o => o.row === f.row).map(o => o.bottom))
      const img = scaled(f.img, k, pal)
      let sum = 0, n = 0
      for (let i = 0; i < img.w * img.h; i++) if (img.data[i * 4 + 3]) { sum += i % img.w; n++ }
      return { img, cx: Math.round(sum / n), lift: s.keepLift ? Math.round((ground - f.bottom) * k) : 0 }
    })
  })
  const half = Math.max(...frames.map(f => Math.max(f.cx, f.img.w - f.cx)))
  const fw = Math.ceil((half * 2 + 2) / 16) * 16
  const fh = Math.ceil((Math.max(...frames.map(f => f.img.h + f.lift)) + 2) / 16) * 16
  const cols = 8, out = blank(cols * fw, Math.ceil(frames.length / cols) * fh)
  frames.forEach((f, i) => blit(out, f.img,
    (i % cols) * fw + fw / 2 - f.cx, Math.floor(i / cols) * fh + fh - 1 - f.lift - f.img.h))
  const file = `characters/${name}.png`
  writePng(`${OUT}/${file}`, out)
  manifest.characters[name] = {
    file, frameWidth: fw, frameHeight: fh, columns: cols, frameCount: frames.length,
    facing: 'right', anchor: [fw / 2, fh - 1], animations: anims,
  }
  return { k: base, sheet: out, fw, fh }
}
const anim = (frames, fps, loop = true) => ({ frames, fps, loop })

const hiba = character('hiba', [
  { node: 'dm-hiba-move', cols: 4, rows: 2, keepLift: true },
  { node: 'dm-hiba-actions', cols: 4, rows: 2 },
], null, {
  idle: anim([0, 1], 2), run: anim([2, 3, 4, 5, 6, 7], 10), jump: anim([8], 1, false), fall: anim([9], 1, false),
  hang: anim([10], 1, false), climb: anim([11], 1, false), push: anim([12, 13], 4), crouch: anim([14], 1, false),
  focus: anim([15], 1, false),
}, 64)

// Nalshou shares Hiba's scale; the action sheet was drawn slightly larger, hence the adjustment.
const nalshou = character('nalshou', [
  { node: 'dm-nalshou-move', cols: 4, rows: 2, keepLift: true },
  { node: 'dm-nalshou-actions', cols: 4, rows: 2, adjust: 0.85 },
], hiba.k, {
  idle: anim([0, 1], 3), run: anim([2, 3, 4, 5, 6, 7], 12), jump: anim([8], 1, false), fall: anim([9], 1, false),
  sit: anim([10], 1, false), bark: anim([11, 0], 6, false), sniff: anim([12], 1, false), dig: anim([13, 12], 6),
  crawl: anim([14], 1, false), happy: anim([15, 0], 4),
})

const karim = character('umm-karim', [{ node: 'dm-umm-karim', cols: 4, rows: 1 }], null,
  { idle: anim([0, 1], 2), wave: anim([2, 3], 4) }, 76)

// ---------- terrain ----------
const tileNames = ['rooftop-ledge', 'ablaq-wall', 'limestone-wall', 'courtyard-paving', 'wood-planks', 'wood-lattice', 'awning', 'souq-brick']
const tileCells = cells(keyMagenta(source('dm-tiles')), 4, 2)
const tilePal = palette(tileCells.map(c => c.img), 48)
const tileset = blank(4 * 64, 2 * 64)
const tileBlocks = tileCells.map((c, i) => {
  // Trim the dark frame drawn around each swatch (the awning has an open scalloped edge).
  const m = Math.round(c.img.w * (tileNames[i] === 'wood-planks' ? 0.06 : 0.012)), inner = blank(c.img.w - 2 * m, c.img.h - 2 * m)
  for (let y = 0; y < inner.h; y++) c.img.data.copy(inner.data, y * inner.w * 4, ((y + m) * c.img.w + m) * 4, ((y + m) * c.img.w + m + inner.w) * 4)
  const block = pixelize(inner, 64, 64, tilePal)
  blit(tileset, block, (i % 4) * 64, Math.floor(i / 4) * 64)
  const repeat = ['rooftop-ledge', 'courtyard-paving', 'awning'].includes(tileNames[i]) ? 'x' : 'xy'
  manifest.tiles[tileNames[i]] = { x: (i % 4) * 64, y: Math.floor(i / 4) * 64, width: 64, height: 64, repeat }
  return block
})
writePng(`${OUT}/tiles/terrain.png`, tileset)
manifest.tileset = { file: 'tiles/terrain.png', note: 'Each material is a 64x64 repeat block made of four 32px tiles.' }

// ---------- props ----------
const props = [
  ['crate', 36], ['hand-cart', 46], ['terracotta-pot', 44], ['jasmine-pot', 44],
  ['lantern-off', 40], ['lantern-on', 40], ['fountain', 60], ['lemon-tree', 88],
  ['jasmine-vine', 52], ['lattice-balcony', 96], ['arched-door', 104], ['orange-basket', 32],
  ['postcard-piece', 26], ['paw-tag', 24], ['keepsake-box', 28], ['pigeon', 24],
]
const propImages = {}
cells(keyMagenta(source('dm-props')), 4, 4).forEach((c, i) => {
  const [name, height] = props[i]
  const img = scaled(c.img, height / c.img.h, palette([c.img], 40))
  propImages[name] = img
  writePng(`${OUT}/props/${name}.png`, img)
  manifest.props[name] = { file: `props/${name}.png`, width: img.w, height: img.h }
})

// ---------- backgrounds ----------
const layers = [['sky', 'dm-bg-sky', 0.1, false, 128], ['city', 'dm-bg-city', 0.3, true, 64],
  ['courtyard', 'dm-bg-courtyard', 0.6, true, 64], ['souq', 'dm-bg-souq', 0.6, false, 96]]
const layerImages = {}
for (const [name, node, scrollFactor, keyed, colours] of layers) {
  let img = source(node)
  if (keyed) img = keyMagenta(img)
  const half = pixelize(img, 640, 360, palette([img], colours))
  // Original plus mirrored copy: repeats horizontally with no seam.
  const out = blank(1280, 360)
  for (let y = 0; y < 360; y++) for (let x = 0; x < 640; x++) {
    const s = (y * 640 + x) * 4
    half.data.copy(out.data, (y * 1280 + x) * 4, s, s + 4)
    half.data.copy(out.data, (y * 1280 + 1279 - x) * 4, s, s + 4)
  }
  layerImages[name] = out
  writePng(`${OUT}/backgrounds/${name}.png`, out)
  manifest.backgrounds[name] = { file: `backgrounds/${name}.png`, width: 1280, height: 360, repeatX: true, scrollFactor }
}

// ---------- mosaic mini game ----------
const lid = source('dm-mosaic')
writePng(`${OUT}/minigame/mosaic-lid.png`, pixelize(lid, 240, 240, palette([lid], 64)))
manifest.minigame.mosaic = { file: 'minigame/mosaic-lid.png', size: 240, grids: [3, 4] }

// ---------- interface ----------
const uiNames = ['left', 'right', 'down', 'jump', 'bark', 'focus', 'interact', 'pause',
  'portrait-hiba', 'portrait-nalshou', 'map', 'album']
const uiCells = cells(keyMagenta(source('dm-ui')), 4, 3)
const uiPal = palette(uiCells.map(c => c.img), 48)
const uiSheet = blank(4 * 64, 3 * 64)
uiCells.forEach((c, i) => {
  const img = scaled(c.img, 62 / Math.max(c.img.w, c.img.h), uiPal)
  const x = (i % 4) * 64, y = Math.floor(i / 4) * 64
  blit(uiSheet, img, x + ((64 - img.w) >> 1), y + ((64 - img.h) >> 1))
  manifest.ui[uiNames[i]] = { x, y, width: 64, height: 64 }
})
writePng(`${OUT}/ui/controls.png`, uiSheet)
manifest.uiSheet = 'ui/controls.png'

fs.writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2) + '\n')

// ---------- previews (review only, not shipped) ----------
function upscale(img, k) {
  const out = blank(img.w * k, img.h * k)
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const s = (Math.floor(y / k) * img.w + Math.floor(x / k)) * 4
    img.data.copy(out.data, (y * out.w + x) * 4, s, s + 4)
  }
  return out
}
function fill(img, rgb) { for (let i = 0; i < img.w * img.h; i++) img.data.set([...rgb, 255], i * 4); return img }
function frame(c, i) {
  const out = blank(c.fw, c.fh)
  for (let y = 0; y < c.fh; y++) {
    const s = ((Math.floor(i / 8) * c.fh + y) * c.sheet.w + (i % 8) * c.fw) * 4
    c.sheet.data.copy(out.data, y * c.fw * 4, s, s + c.fw * 4)
  }
  return out
}

// A staged 640x360 screen that checks relative scale and readability.
const scene = blank(640, 360)
blit(scene, layerImages.sky, 0, 0)
blit(scene, layerImages.city, -120, -30)
blit(scene, layerImages.courtyard, -60, 110)
const roof = (x, width, top) => {
  for (let tx = 0; tx < width; tx += 64) for (let ty = top; ty < 360; ty += 64) {
    blit(scene, tileBlocks[ty === top ? 0 : 1], x + tx, ty)
  }
}
roof(0, 256, 264); roof(384, 256, 264)
const stand = (img, cx, ground) => blit(scene, img, Math.round(cx - img.w / 2), ground - img.h)
stand(propImages['lattice-balcony'], 40, 200)
stand(propImages['jasmine-pot'], 232, 264)
stand(propImages['crate'], 600, 264)
stand(propImages['lantern-on'], 410, 264)
stand(propImages['postcard-piece'], 320, 150)
blit(scene, frame(karim, 2), 520 - karim.fw / 2, 265 - karim.fh)
blit(scene, frame(nalshou, 0), 110 - nalshou.fw / 2, 265 - nalshou.fh)
blit(scene, frame(hiba, 8), 300 - hiba.fw / 2, 240 - hiba.fh)
for (const [name, x, y] of [['left', 8, 288], ['right', 80, 288], ['jump', 566, 288], ['interact', 494, 288], ['pause', 568, 8], ['portrait-nalshou', 8, 8]]) {
  const u = manifest.ui[name], icon = blank(64, 64)
  for (let r = 0; r < 64; r++) uiSheet.data.copy(icon.data, r * 256, ((u.y + r) * uiSheet.w + u.x) * 4, ((u.y + r) * uiSheet.w + u.x + 64) * 4)
  blit(scene, icon, x, y)
}
writePng(`${OUT}/previews/scene.png`, upscale(scene, 2))

const chars = [hiba, nalshou, karim]
const sheetW = Math.max(...chars.map(c => c.sheet.w))
const contact = fill(blank(sheetW, chars.reduce((s, c) => s + c.sheet.h, 0)), [92, 128, 140])
chars.reduce((y, c) => { blit(contact, c.sheet, 0, y); return y + c.sheet.h }, 0)
writePng(`${OUT}/previews/characters.png`, upscale(contact, 2))

const seams = fill(blank(4 * 192 + 40, 2 * 192 + 24), [255, 0, 255])
tileBlocks.forEach((b, i) => {
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) blit(seams, b, 8 + (i % 4) * 200 + x * 64, 8 + Math.floor(i / 4) * 200 + y * 64)
})
writePng(`${OUT}/previews/tile-repeat.png`, upscale(seams, 2))

const objects = fill(blank(560 + 272, 4 * 112), [92, 128, 140])
props.forEach(([name], i) => {
  const img = propImages[name]
  blit(objects, img, 70 + (i % 4) * 140 - (img.w >> 1), Math.floor(i / 4) * 112 + 108 - img.h)
})
blit(objects, uiSheet, 568, 128)
writePng(`${OUT}/previews/props-ui.png`, upscale(objects, 2))

for (const [name, c] of Object.entries(manifest.characters)) console.log(name, `${c.frameWidth}x${c.frameHeight}`, c.frameCount, 'frames')
console.log('done', Object.keys(manifest.props).length, 'props')
