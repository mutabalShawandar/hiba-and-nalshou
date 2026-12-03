import Phaser from 'phaser'
import { audio } from './audio'
import { LevelDef, TILE } from './level'

const px = (tiles: number) => tiles * TILE
type Layer = { sprite: Phaser.GameObjects.TileSprite; factor: number; kind: 'day' | 'night' | 'souq'; alpha: number }
type Tintable = Phaser.GameObjects.GameObject & { setTint(color: number): unknown }

const mix = (from: number, to: number, k: number) => {
  const channel = (shift: number) => Math.round(Phaser.Math.Linear((from >> shift) & 255, (to >> shift) & 255, k)) << shift
  return channel(16) | channel(8) | channel(0)
}

/** Parallax scenery, the fall of evening, lamp light, drifting motes, water and ambience. */
export class Atmosphere {
  /** 0 in daylight, 1 at full night. */
  night = 0
  private layers: Layer[] = []
  private souqAmount = 0
  private shaded: { object: Tintable; to: number }[] = []
  private glows: Phaser.GameObjects.Image[] = []
  private motes: { dot: Phaser.GameObjects.Rectangle; seed: number }[] = []
  private dark?: Phaser.GameObjects.Rectangle
  private vignette?: Phaser.GameObjects.Image
  private shafts: { image: Phaser.GameObjects.Image; x: number; seed: number }[] = []
  private waves!: Phaser.GameObjects.Graphics
  private time = 0
  private cricket = 1
  private splashing = 0
  private applied = -1

  constructor(private scene: Phaser.Scene, private def: LevelDef) {
    const add = (key: string, y: number, factor: number, kind: Layer['kind'], depth: number, alpha = 1) => {
      const sprite = scene.add.tileSprite(0, y, 860, 360, key).setOrigin(0).setScrollFactor(0).setDepth(depth)
      this.layers.push({ sprite, factor, kind, alpha })
    }
    if (def.desert) {
      add('pt-canyon', 0, 0.3, 'day', -18)
    } else {
      add('bg-sky', 0, 0.1, 'day', -20)
      add('bg-city', -30, 0.25, 'day', -18)
      add('bg-courtyard', 62, 0.5, 'day', -16)
      add('bg-souq', 0, 0.5, 'souq', -14)
    }
    if (def.nightfall && !def.desert) {
      add('ev-sky', 0, 0.05, 'night', -19)
      add('ev-city', -30, 0.25, 'night', -17)
      add('ev-courtyard', 62, 0.5, 'night', -15)
      add('ev-souq', 0, 0.5, 'souq', -13)
    }
    // Night over the desert is a deep blue wash.
    if (def.desert && def.nightfall) this.dark = scene.add.rectangle(0, 0, 1280, 360, 0x0a0f2e).setOrigin(0).setScrollFactor(0).setDepth(5).setAlpha(0)
    this.addLighting(scene, def)
    this.waves = scene.add.graphics().setDepth(3)
    for (let i = 0; i < 34; i++) {
      const dot = scene.add.rectangle(Math.random() * 860, Math.random() * 320, 2, 2, 0xfff2d2).setScrollFactor(0).setDepth(9)
      this.motes.push({ dot, seed: Math.random() * 100 })
    }
  }

  /** A soft vignette on every level, plus slanting light shafts falling into the Siq. */
  private addLighting(scene: Phaser.Scene, def: LevelDef) {
    const W = 640, H = 360
    if (!scene.textures.exists('vignette')) {
      const tex = scene.textures.createCanvas('vignette', W, H)!
      const ctx = tex.context
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62)
      g.addColorStop(0, 'rgba(10,4,6,0)')
      g.addColorStop(1, 'rgba(10,4,6,0.55)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      tex.refresh()
    }
    const vignette = scene.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDepth(8)
    this.vignette = vignette
    if (!def.desert) return
    if (!scene.textures.exists('shaft')) {
      const tex = scene.textures.createCanvas('shaft', 64, 256)!
      const ctx = tex.context
      const g = ctx.createLinearGradient(0, 0, 64, 0)
      g.addColorStop(0, 'rgba(255,226,160,0)')
      g.addColorStop(0.5, 'rgba(255,226,160,1)')
      g.addColorStop(1, 'rgba(255,226,160,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 64, 256)
      const fade = ctx.createLinearGradient(0, 0, 0, 256)
      fade.addColorStop(0, 'rgba(0,0,0,0)')
      fade.addColorStop(1, 'rgba(0,0,0,1)')
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = fade
      ctx.fillRect(0, 0, 64, 256)
      tex.refresh()
    }
    for (let i = 0; i < 4; i++) {
      const shaft = scene.add.image(60 + i * 170, -10, 'shaft').setOrigin(0.5, 0).setScrollFactor(0).setDepth(-12)
        .setBlendMode(Phaser.BlendModes.ADD).setAngle(14).setScale(1.4 + (i % 2) * 0.8, 1.7).setAlpha(0.22)
      this.shafts.push({ image: shaft, x: 60 + i * 170, seed: i * 1.7 })
    }
  }

  /** Scenery that darkens towards `to` as night falls. */
  shade(object: Tintable, to = 0x8a84b8) { if (this.def.desert) return; this.shaded.push({ object, to }); this.applied = -1 }

  /** A pool of light that appears after dusk. */
  glow(x: number, y: number, size = 1) {
    if (!this.def.nightfall) return
    const image = this.scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(size).setDepth(this.def.desert ? 6 : 1).setAlpha(0)
    image.setData('seed', Math.random() * 10)
    this.glows.push(image)
    return image
  }

  resize(width: number) { this.layers.forEach(l => l.sprite.setSize(width, 360)) }

  update(dt: number, leaderX: number) {
    this.time += dt
    const fall = this.def.nightfall
    this.night = fall ? Phaser.Math.Clamp((leaderX - px(fall.from)) / px(fall.to - fall.from), 0, 1) : 0
    const inSouq = leaderX > px(this.def.souq.from) && leaderX < px(this.def.souq.to)
    this.souqAmount = Phaser.Math.Clamp(this.souqAmount + (inSouq ? 1.5 : -1.5) * dt, 0, 1)

    this.dark?.setAlpha(this.night * 0.55)
    // Shafts drift slowly with the camera and fade as the sun drops.
    const shine = Math.max(0, 1 - this.night * 1.4)
    for (const s of this.shafts) {
      s.image.setAlpha((0.17 + Math.sin(this.time * 0.5 + s.seed) * 0.05) * shine)
        .setX(Phaser.Math.Wrap(s.x - this.scene.cameras.main.scrollX * 0.12, -120, this.scene.scale.width + 120))
    }
    this.vignette?.setScale(this.scene.scale.width / 640, 1)
    const scroll = this.scene.cameras.main.scrollX
    for (const l of this.layers) {
      l.sprite.tilePositionX = Math.round(scroll * l.factor)
      const night = l.sprite.texture.key.startsWith('ev-')
      let alpha = l.alpha
      if (l.kind === 'night') alpha = this.night
      if (l.kind === 'souq') alpha = this.souqAmount * (night ? this.night : 1)
      l.sprite.setAlpha(alpha).setVisible(alpha > 0.01)
    }
    if (Math.abs(this.night - this.applied) > 0.015) {
      this.applied = this.night
      this.shaded.forEach(s => s.object.active && s.object.setTint(mix(0xffffff, s.to, this.night)))
    }
    for (const g of this.glows) {
      const seed = g.getData('seed') as number
      const flicker = 0.9 + Math.sin(this.time * 7 + seed) * 0.05 + Math.sin(this.time * 13 + seed * 3) * 0.04
      g.setAlpha((0.12 + this.night * 0.7) * flicker)
    }
    // Petals by day drift into fireflies by night.
    const width = this.scene.scale.width
    for (const { dot, seed } of this.motes) {
      const firefly = this.night > 0.5
      const drift = firefly ? 6 : 16
      dot.x = Phaser.Math.Wrap(seed * 97 + this.time * (drift + (seed % 5) * 2) - scroll * 0.9, 0, width)
      dot.y = Phaser.Math.Wrap(seed * 53 + (firefly ? Math.sin(this.time + seed) * 18 : this.time * 12), 20, 340)
      dot.setFillStyle(firefly ? 0xd8ff7a : 0xfff6e8, firefly ? Math.max(0, Math.sin(this.time * 2 + seed * 7)) : 0.5)
    }
    this.drawWater(scroll, width)
    this.sounds(dt, leaderX)
  }

  private drawWater(scroll: number, width: number) {
    const g = this.waves.clear()
    for (const w of this.def.water) {
      const left = px(w.from), right = px(w.to)
      if (right < scroll || left > scroll + width) continue
      g.fillStyle(mix(0x3f9db0, 0x172a5a, this.night), 0.9).fillRect(left, 334, right - left, 26)
      for (let row = 0; row < 3; row++) {
        g.fillStyle(row === 0 ? mix(0xd8fbff, 0x8fa6e8, this.night) : mix(0x8fd8e0, 0xe8a45a, this.night), 0.8 - row * 0.2)
        for (let x = left + 4; x < right - 12; x += 22) {
          const shift = Math.sin(this.time * 2 + x * 0.07 + row) * 5
          g.fillRect(Math.round(x + shift), 334 + row * 8 + Math.round(Math.sin(this.time * 3 + x * 0.05)), 10 - row * 2, 2)
        }
      }
    }
  }

  private sounds(dt: number, leaderX: number) {
    this.cricket -= dt
    if (this.night > 0.35 && this.cricket <= 0) {
      this.cricket = 0.7 + Math.random() * 2
      audio.cricket(0.008 + Math.random() * 0.012)
    }
    this.splashing -= dt
    if (this.splashing <= 0 && this.def.water.some(w => leaderX > px(w.from - 6) && leaderX < px(w.to + 6))) {
      this.splashing = 0.55
      audio.water(0.045)
    }
  }
}
