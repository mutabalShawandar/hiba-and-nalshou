// Minimal PNG reading and writing shared by the asset scripts (no dependencies).
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

// ---------- PNG ----------
export function readPng(file) {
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
export function writePng(file, img) {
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
export function blank(w, h) { return { w, h, data: Buffer.alloc(w * h * 4) } }
export function blit(dst, src, ox, oy) {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
    const dx = ox + x, dy = oy + y, s = (y * src.w + x) * 4
    if (dx < 0 || dy < 0 || dx >= dst.w || dy >= dst.h || src.data[s + 3] < 128) continue
    src.data.copy(dst.data, (dy * dst.w + dx) * 4, s, s + 4)
  }
}
