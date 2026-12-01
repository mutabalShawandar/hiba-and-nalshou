// The pictures of the opening cinematic, staged from the Damascus art plus a few drawn pixel details.
// Positions are measured from the centre of the screen so wider screens only show more scenery.
import Phaser from 'phaser'
import { audio } from './audio'
import { label, t } from './text'

/** One caption key per shot, in order. */
export const SHOTS = ['story1', 'story2', 'story3', 'story4', 'story5', 'story6'] as const

const FLOOR = 282

type Scene = Phaser.Scene

export function drawShot(scene: Scene, index: number) {
  const mid = Math.round(scene.scale.width / 2)
  ;[courtyardDay, courtyardNight, tin, lastCard, rooftop, dawn][index](scene, mid)
}

// ---------- pieces ----------

/** A scenery layer that drifts slowly sideways. */
function layer(scene: Scene, key: string, y: number, drift = 0, tint?: number) {
  const sprite = scene.add.tileSprite(0, y, scene.scale.width, 360, key).setOrigin(0)
  if (tint !== undefined) sprite.setTint(tint)
  if (drift) scene.tweens.add({ targets: sprite, tilePositionX: drift, duration: 24000 })
  return sprite
}

function ground(scene: Scene, tile: string, tint = 0xffffff) {
  scene.add.tileSprite(0, FLOOR, scene.scale.width, 360 - FLOOR, `tile-${tile}`).setOrigin(0).setTint(tint)
}

const prop = (scene: Scene, x: number, key: string, scale = 2, y = FLOOR) =>
  scene.add.image(x, y, key).setOrigin(0.5, 1).setScale(scale)

function actor(scene: Scene, x: number, key: string, animation: string, left = false, y = FLOOR) {
  return scene.add.sprite(x, y + 1, key).setOrigin(0.5, 1).setScale(2).setFlipX(left).play(`${key}-${animation}`)
}

function lamp(scene: Scene, x: number, y: number, size: number) {
  const glow = scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(size)
  scene.tweens.add({ targets: glow, alpha: 0.65, scale: size * 0.94, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
}

/** Petals, dust or fireflies drifting through the air. */
function motes(scene: Scene, colour: number, count: number, fall: number) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * scene.scale.width, y = 30 + Math.random() * 230
    const dot = scene.add.rectangle(x, y, 2, 2, colour).setDepth(10).setAlpha(0.25)
    scene.tweens.add({
      targets: dot, x: x + 20 - Math.random() * 40, y: y + fall, alpha: 0.9,
      duration: 2200 + Math.random() * 2600, delay: Math.random() * 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    })
  }
}

/** Teta: the baker's sprite redrawn with a blue headscarf and an indigo dress. */
function teta(scene: Scene) {
  if (scene.textures.exists('teta')) return
  const source = scene.textures.get('umm-karim').getSourceImage() as HTMLImageElement
  const canvas = scene.textures.createCanvas('teta', source.width, source.height)!
  canvas.context.drawImage(source, 0, 0)
  const image = canvas.context.getImageData(0, 0, source.width, source.height), d = image.data
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const row = Math.floor(i / 4 / source.width) % 80
    if (row < 48 && g >= r * 0.82 && g > b * 1.12) {
      d[i] = g * 0.72; d[i + 1] = g * 0.98; d[i + 2] = Math.min(255, g * 1.3)
    } else if (r > g * 1.45 && b >= g * 0.85) {
      d[i] = b * 0.8; d[i + 1] = g; d[i + 2] = Math.min(255, r * 1.05)
    }
  }
  canvas.context.putImageData(image, 0, 0)
  canvas.refresh()
  for (let i = 0; i < 4; i++) canvas.add(i, 0, i * 64, 0, 64, 80)
}

/** A cushioned stone bench; `x` is its centre. */
function bench(scene: Scene, x: number, tint = 1) {
  const g = scene.add.graphics()
  const shade = (c: number) => {
    const part = (s: number) => Math.round(((c >> s) & 255) * tint) << s
    return part(16) | part(8) | part(0)
  }
  const box = (dx: number, y: number, w: number, h: number, c: number) => g.fillStyle(shade(c)).fillRect(x + dx, y, w, h)
  box(-52, FLOOR - 28, 104, 6, 0x2a1710)
  box(-50, FLOOR - 26, 100, 8, 0xa8403a)
  box(-50, FLOOR - 26, 100, 2, 0xd0685a)
  box(-48, FLOOR - 18, 96, 4, 0xe6c9a0)
  for (const leg of [-44, 32]) {
    box(leg, FLOOR - 14, 12, 14, 0xb89470)
    box(leg + 8, FLOOR - 14, 4, 14, 0x7a5c46)
  }
}

/** A small picture postcard, `w` by 34 pixels. */
function card(scene: Scene, x: number, y: number, view: 'ferry' | 'lighthouse' | 'temple' | 'canal' | 'island') {
  const g = scene.add.graphics({ x: Math.round(x), y: Math.round(y) })
  const box = (dx: number, dy: number, w: number, h: number, c: number) => g.fillStyle(c).fillRect(dx, dy, w, h)
  box(-26, -19, 52, 38, 0x2a1710)
  box(-25, -18, 50, 36, 0xf6e8c8)
  const sky = { ferry: 0xf2a86a, lighthouse: 0x7ec4e0, temple: 0xf4b8b0, canal: 0x9fb4c8, island: 0x68b8d8 }[view]
  box(-22, -15, 44, 22, sky)
  box(-22, 7, 44, 8, view === 'temple' ? 0x4c7a48 : 0x2f7098)
  if (view === 'ferry') { box(-12, 3, 24, 6, 0x6a2c28); box(-6, -3, 12, 6, 0xfff2d2); box(2, -9, 4, 6, 0x2a1710) }
  if (view === 'lighthouse') { box(-16, 3, 18, 6, 0x8a6a48); box(-10, -11, 6, 14, 0xfff2d2); box(-10, -5, 6, 3, 0xc03830); box(-11, -14, 8, 3, 0xffd75a) }
  if (view === 'temple') for (const [w, dy] of [[28, 1], [20, -5], [12, -11]]) { box(-w / 2, dy, w, 3, 0x7a2430); box(-w / 2 + 4, dy + 3, w - 8, 3, 0xfff2d2) }
  if (view === 'canal') { box(-20, -8, 10, 15, 0xc8704c); box(10, -11, 10, 18, 0xd89858); box(-8, 9, 18, 3, 0x2a1710); box(8, 6, 2, 3, 0x2a1710) }
  if (view === 'island') { box(-14, -2, 28, 9, 0xe0b870); box(-8, -8, 12, 6, 0xf0d090); box(-5, -12, 6, 4, 0xc87848); box(8, -6, 6, 4, 0xf0d090) }
  return g
}

// ---------- shots ----------

function courtyardDay(scene: Scene, mid: number) {
  teta(scene)
  layer(scene, 'bg-sky', 0, 40)
  layer(scene, 'bg-courtyard', -78, 18)
  ground(scene, 'courtyard-paving')
  prop(scene, mid - 250, 'lemon-tree')
  prop(scene, mid + 235, 'fountain')
  bench(scene, mid - 120)
  scene.add.sprite(mid - 70, FLOOR + 1, 'teta', 2).setOrigin(0.5, 1).setScale(2)
  actor(scene, mid + 30, 'hiba', 'crouch', true)
  actor(scene, mid + 122, 'nalshou', 'sit', true)
  motes(scene, 0xfff2d2, 26, 36)
}

function courtyardNight(scene: Scene, mid: number) {
  layer(scene, 'ev-sky', 0, 20)
  layer(scene, 'ev-courtyard', -78)
  ground(scene, 'courtyard-paving', 0x7a76a8)
  prop(scene, mid - 250, 'lemon-tree').setTint(0x7a76a8)
  prop(scene, mid + 235, 'fountain').setTint(0x8a86b8)
  bench(scene, mid - 78, 0.72)
  // Teta's tea glass and lamp are still on the seat.
  lamp(scene, mid - 100, FLOOR - 46, 2.2)
  prop(scene, mid - 100, 'lantern-on', 1.2, FLOOR - 25)
  const glass = scene.add.graphics()
  glass.fillStyle(0xdff0f0, 0.8).fillRect(mid - 66, FLOOR - 40, 9, 14)
  glass.fillStyle(0xa85020).fillRect(mid - 65, FLOOR - 35, 7, 8)
  actor(scene, mid + 40, 'hiba', 'idle', true)
  actor(scene, mid + 112, 'nalshou', 'sit', true)
  motes(scene, 0xf0f0ff, 18, 70)
}

function tin(scene: Scene, mid: number) {
  const { width } = scene.scale
  scene.add.tileSprite(0, 0, width, 360, 'tile-limestone-wall').setOrigin(0).setTint(0x6a4c58)
  ground(scene, 'wood-planks', 0xa87860)
  prop(scene, mid + 225, 'lattice-balcony', 1.6, 160).setTint(0x8a6a70)
  lamp(scene, mid + 4, 220, 3.4)
  prop(scene, mid - 245, 'jasmine-pot').setTint(0xc0a0a0)
  actor(scene, mid - 118, 'hiba', 'crouch')
  actor(scene, mid + 150, 'nalshou', 'sniff', true)
  const g = scene.add.graphics()
  const box = (x: number, y: number, w: number, h: number, c: number) => g.fillStyle(c).fillRect(mid + x, y, w, h)
  box(-36, 226, 76, 26, 0x2a1710); box(-34, 228, 72, 22, 0x2f6a68)   // open lid
  box(-38, 252, 80, 30, 0x2a1710); box(-36, 254, 76, 26, 0x3f8a82)
  for (let x = -30; x < 36; x += 14) box(x, 264, 6, 6, 0xe0a93c)
  box(-30, 246, 20, 8, 0xf6e8c8); box(-4, 244, 22, 10, 0xe8d4ac); box(22, 247, 12, 7, 0xf6e8c8)
  const views = ['ferry', 'lighthouse', 'temple', 'canal', 'island'] as const
  views.forEach((view, i) => {
    const x = mid - 140 + i * 70, y = 100 + Math.abs(i - 2) * 16
    const c = card(scene, mid, 240, view).setScale(0.2).setAlpha(0)
    scene.tweens.add({ targets: c, x, y, scale: 1, alpha: 1, duration: 800, delay: 600 + i * 350, ease: 'Back.easeOut' })
    scene.tweens.add({ targets: c, y: y - 5, duration: 1200, delay: 1500 + i * 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
  })
  motes(scene, 0xffd75a, 22, -30)
}

function lastCard(scene: Scene, mid: number) {
  const { width } = scene.scale
  scene.add.tileSprite(0, 0, width, 360, 'tile-wood-planks').setOrigin(0).setTint(0x6a4038)
  lamp(scene, mid, 150, 6)
  const g = scene.add.graphics({ x: mid, y: 154 })
  const box = (x: number, y: number, w: number, h: number, c: number) => g.fillStyle(c).fillRect(x, y, w, h)
  box(-186, -112, 380, 238, 0x1f100c)                                 // shadow
  box(-192, -118, 376, 236, 0x2a1710); box(-188, -114, 368, 228, 0xf6e8c8)
  // A hand-drawn blue door by the sea.
  const ink = 0x2c5c9c, wash = 0x5c94cc
  for (const [x, y, w] of [[-132, -66, 28], [-142, -60, 48], [-148, -52, 60]]) box(x, y, w, 8, ink)
  box(-148, -44, 60, 90, ink)
  box(-142, -48, 48, 94, wash); box(-132, -58, 28, 10, wash)
  box(-120, -58, 4, 104, ink)
  box(-130, -2, 6, 6, 0xe0a93c); box(-112, -2, 6, 6, 0xe0a93c)
  box(-160, 46, 84, 6, ink)
  for (let row = 0; row < 3; row++) for (let x = -168 + row * 14; x < -80; x += 32) {
    box(x, 62 + row * 12, 8, 3, wash); box(x + 8, 59 + row * 12, 8, 3, wash); box(x + 16, 62 + row * 12, 8, 3, wash)
  }
  box(-48, -96, 2, 192, 0xc8ac84)
  for (const y of [38, 62, 86]) box(-26, y, 180, 2, 0xd8c098)
  box(118, -96, 46, 38, 0xc8ac84); box(122, -92, 38, 30, 0xa8403a)    // stamp
  const words = (y: number, key: 'cardWords' | 'cardSigned', size: number) =>
    label(scene, mid + 68, y, t(key), size, '#2c4c80').setStroke('#f6e8c8', 0).setWordWrapWidth(200).setAlpha(0)
  const message = words(136, 'cardWords', 17), signature = words(206, 'cardSigned', 13)
  scene.tweens.add({ targets: message, alpha: 1, delay: 1500, duration: 1400 })
  scene.tweens.add({ targets: signature, alpha: 1, delay: 3000, duration: 900 })
  motes(scene, 0xffd75a, 16, -26)
}

function rooftop(scene: Scene, mid: number) {
  layer(scene, 'ev-sky', 0, 30)
  layer(scene, 'ev-city', -70, 22)
  ground(scene, 'rooftop-ledge', 0xb8aedc)
  lamp(scene, mid - 220, 262, 2)
  prop(scene, mid - 220, 'lantern-on')
  actor(scene, mid - 50, 'hiba', 'idle')
  const dog = actor(scene, mid + 55, 'nalshou', 'sit', true)
  // Nalshou answers once the last caption has had time to appear.
  scene.time.delayedCall(2600, () => {
    dog.play('nalshou-happy')
    audio.bark()
  })
  motes(scene, 0xd8ff8a, 20, -24)
}

function dawn(scene: Scene, mid: number) {
  layer(scene, 'bg-sky', 0, 60, 0xffc4b0)
  lamp(scene, mid + 190, 150, 7)
  layer(scene, 'bg-city', -70, 40, 0xffd8c8)
  ground(scene, 'rooftop-ledge')
  actor(scene, mid - 120, 'hiba', 'idle')
  actor(scene, mid - 30, 'nalshou', 'happy')
  for (let i = 0; i < 5; i++) {
    const bird = scene.add.sprite(mid - 90 - i * 46, 130 + (i % 3) * 22, 'swift').play('swift-fly')
    scene.tweens.add({ targets: bird, x: bird.x + 420, y: bird.y - 70, duration: 9000 + i * 500, repeat: -1 })
  }
  const title = label(scene, mid, 66, t('title'), 34, '#ffe9a8').setAlpha(0)
  scene.tweens.add({ targets: title, alpha: 1, delay: 1800, duration: 1500 })
  motes(scene, 0xfff2d2, 24, -34)
}
