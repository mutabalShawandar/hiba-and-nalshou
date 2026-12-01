// Cuts the supplied sound effect recordings into separate game sounds.
// Run from the project root: node tools/build-audio.mjs   (no dependencies, 16-bit PCM WAV only)
import fs from 'node:fs'

const OUT = 'assets/audio'
// peak: target level in dBFS. Frequent sounds sit lower in the mix.
const SOUNDS = [
  { source: 'nalshou-bark-take-3.wav', name: 'nalshou-bark', peak: -1.5 },
  { source: 'jump-take-4.wav', name: 'jump', peak: -6 },
]

for (const sound of SOUNDS) {

  const file = fs.readFileSync(`${OUT}/source/${sound.source}`)
  let p = 12, fmt, data
  while (p + 8 <= file.length) {
    const id = file.toString('ascii', p, p + 4), size = file.readUInt32LE(p + 4), body = file.subarray(p + 8, p + 8 + size)
    if (id === 'fmt ') fmt = { format: body.readUInt16LE(0), channels: body.readUInt16LE(2), rate: body.readUInt32LE(4), bits: body.readUInt16LE(14) }
    if (id === 'data') data = body
    p += 8 + size + (size & 1)
  }
  if (!fmt || !data || fmt.format !== 1 || fmt.bits !== 16) throw new Error('expected a 16-bit PCM WAV')

  // Mix to mono.
  const mono = Float64Array.from({ length: data.length / 2 / fmt.channels }, (_, i) => {
    let sum = 0
    for (let c = 0; c < fmt.channels; c++) sum += data.readInt16LE((i * fmt.channels + c) * 2) / 32768
    return sum / fmt.channels
  })

  // A sound is a stretch that rises above -30 dB; its edges extend until it falls below -50 dB.
  const step = Math.round(fmt.rate * 0.01)
  const level = []
  for (let i = 0; i < mono.length; i += step) {
    const part = mono.subarray(i, i + step)
    level.push(10 * Math.log10(part.reduce((s, v) => s + v * v, 0) / part.length + 1e-12))
  }
  const spans = []
  for (let i = 0; i < level.length; i++) {
    if (level[i] < -30) continue
    let a = i, b = i
    while (a > 0 && level[a - 1] > -50) a--
    while (b < level.length - 1 && level[b + 1] > -50) b++
    const last = spans.at(-1)
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b)
    else spans.push([a, b])
    i = b
  }

  function wav(samples) {
    const head = Buffer.alloc(44), body = Buffer.alloc(samples.length * 2)
    samples.forEach((v, i) => body.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2))
    head.write('RIFF', 0); head.writeUInt32LE(36 + body.length, 4); head.write('WAVEfmt ', 8)
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22)
    head.writeUInt32LE(fmt.rate, 24); head.writeUInt32LE(fmt.rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34)
    head.write('data', 36); head.writeUInt32LE(body.length, 40)
    return Buffer.concat([head, body])
  }

  spans.forEach(([a, b], n) => {
    const cut = mono.slice(a * step, Math.min(mono.length, (b + 1) * step))
    const peak = cut.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    const gain = 10 ** (sound.peak / 20) / peak
    const fadeIn = Math.round(fmt.rate * 0.004), fadeOut = Math.round(fmt.rate * 0.03)
    const out = cut.map((v, i) => v * gain * Math.min(1, i / fadeIn, (cut.length - 1 - i) / fadeOut))
    const name = `${sound.name}-${n + 1}.wav`
    fs.writeFileSync(`${OUT}/${name}`, wav(out))
    console.log(name, `from ${(a * step / fmt.rate).toFixed(2)}s`, `${(out.length / fmt.rate).toFixed(2)}s long`,
      `original peak ${(20 * Math.log10(peak)).toFixed(1)} dB`)
  })
}
