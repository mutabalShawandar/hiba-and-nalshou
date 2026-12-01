// Cuts a seamless loop from the supplied Damascus music.
// Run from the project root: node tools/build-music.mjs   (no dependencies, 16-bit PCM WAV only)
import fs from 'node:fs'

const SOURCE = 'assets/audio/source/damascus-music-take-2.wav'
const OUT = 'assets/audio/damascus-music-loop.wav'

const file = fs.readFileSync(SOURCE)
let p = 12, fmt, data
while (p + 8 <= file.length) {
  const id = file.toString('ascii', p, p + 4), size = file.readUInt32LE(p + 4), body = file.subarray(p + 8, p + 8 + size)
  if (id === 'fmt ') fmt = { format: body.readUInt16LE(0), channels: body.readUInt16LE(2), rate: body.readUInt32LE(4), bits: body.readUInt16LE(14) }
  if (id === 'data') data = body
  p += 8 + size + (size & 1)
}
if (!fmt || !data || fmt.format !== 1 || fmt.bits !== 16) throw new Error('expected a 16-bit PCM WAV')
const { channels, rate } = fmt
const samples = Float64Array.from({ length: data.length / 2 }, (_, i) => data.readInt16LE(i * 2) / 32768)
const frames = samples.length / channels
const mono = Float64Array.from({ length: frames }, (_, i) => (samples[i * channels] + samples[i * channels + 1]) / 2)

// Similarity of two windows, 1 = identical.
function match(a, b, n, stride = 1) {
  let ab = 0, aa = 0, bb = 0
  for (let i = 0; i < n; i += stride) { const x = mono[a + i], y = mono[b + i]; ab += x * y; aa += x * x; bb += y * y }
  return ab / Math.sqrt(aa * bb + 1e-12)
}

// 1. Find the repeat length near 16 s, to the sample.
const probe = 2 * rate, at = 2 * rate
let length = 0, best = -2
for (let l = Math.round(15.8 * rate); l <= Math.round(16.2 * rate); l++) {
  const score = match(at, at + l, probe, 23)
  if (score > best) { best = score; length = l }
}
// 2. Pick the start whose join matches best.
const fade = Math.round(0.05 * rate)
let start = 0, join = -2
for (let s = 0; s + length + fade <= frames; s += Math.round(0.01 * rate)) {
  const score = match(s, s + length, fade)
  if (score > join) { join = score; start = s }
}
// 3. Cut, blending the audio that follows the loop end into the loop start.
const out = samples.slice(start * channels, (start + length) * channels)
for (let i = 0; i < fade; i++) for (let c = 0; c < channels; c++) {
  const t = i / fade
  out[i * channels + c] = samples[(start + length + i) * channels + c] * (1 - t) + out[i * channels + c] * t
}
const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const gain = 10 ** (-3 / 20) / peak // peak at -3 dBFS, leaving room for effects

const head = Buffer.alloc(44), body = Buffer.alloc(out.length * 2)
out.forEach((v, i) => body.writeInt16LE(Math.round(v * gain * 32767), i * 2))
head.write('RIFF', 0); head.writeUInt32LE(36 + body.length, 4); head.write('WAVEfmt ', 8)
head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(channels, 22)
head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * channels * 2, 28); head.writeUInt16LE(channels * 2, 32); head.writeUInt16LE(16, 34)
head.write('data', 36); head.writeUInt32LE(body.length, 40)
fs.writeFileSync(OUT, Buffer.concat([head, body]))

// Report the join: the step from last to first sample against typical steps in the track.
const steps = []
for (let i = channels; i < out.length; i += channels) steps.push(Math.abs(out[i] - out[i - channels]))
steps.sort((a, b) => a - b)
console.log({
  startSeconds: +(start / rate).toFixed(3), loopSeconds: +(length / rate).toFixed(4),
  repeatMatch: +best.toFixed(3), joinMatch: +join.toFixed(3),
  seamStep: +Math.abs(out[0] - out[out.length - channels]).toFixed(4),
  typicalStep99: +steps[Math.floor(steps.length * 0.99)].toFixed(4),
  kilobytes: Math.round((44 + body.length) / 1024),
})
