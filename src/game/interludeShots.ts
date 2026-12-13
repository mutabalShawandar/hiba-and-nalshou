// The between-chapters interlude: Hiba and Nalshou leave Damascus and travel south to Petra,
// following Teta's second card. The journey is shown on a hand-drawn map, a night on the road,
// and the rose-coloured mouth of the Siq, which leads straight into chapter 2.
// Like the opening, everything is staged in code from the existing art plus a few drawn details.
// Positions are measured from the centre of the screen so wider screens only show more scenery.
import Phaser from 'phaser'
import { Key, label, t } from './text'

/** One caption key per shot, in order. */
export const ROAD_SHOTS: readonly Key[] = ['road1', 'road2', 'road3']

const FLOOR = 282

type Scene = Phaser.Scene

export function drawRoad(scene: Scene, index: number) {
  const mid = Math.round(scene.scale.width / 2)
  ;[travelMap, desertNight, siqMouth][index](scene, mid)
}

// ---------- shared pieces ----------

function ground(scene: Scene, tile: string, tint = 0xffffff) {
  scene.add.tileSprite(0, FLOOR, scene.scale.width, 360 - FLOOR, `tile-${tile}`).setOrigin(0).setTint(tint)
}

const prop = (scene: Scene, x: number, key: string, scale = 2, y = FLOOR) =>
  scene.add.image(x, y, key).setOrigin(0.5, 1).setScale(scale)

function actor(scene: Scene, x: number, key: string, animation: string, left = false, y = FLOOR) {
  return scene.add.sprite(x, y + 1, key).setOrigin(0.5, 1).setScale(2).setFlipX(left).play(`${key}-${animation}`)
}

function lamp(scene: Scene, x: number, y: number, size: number, tint = 0xffffff) {
  const glow = scene.add.image(x, y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(size).setTint(tint)
  scene.tweens.add({ targets: glow, alpha: 0.65, scale: size * 0.94, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
  return glow
}

/** Dust, embers or fireflies drifting through the air. */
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

/** A field of still stars, brightest near the top. */
function stars(scene: Scene, count: number) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * scene.scale.width, y = 12 + Math.random() * 200
    const star = scene.add.rectangle(x, y, 1, 1, 0xfff2d2).setAlpha(0.3 + Math.random() * 0.5)
    scene.tweens.add({ targets: star, alpha: 0.15, duration: 1200 + Math.random() * 1800, yoyo: true, repeat: -1, delay: Math.random() * 2000 })
  }
}

// ---------- shots ----------

/** Shot 1: an aged map with an ink route that draws itself from Damascus south to Petra. */
function travelMap(scene: Scene, mid: number) {
  const { width } = scene.scale
  // A dark desk, then the parchment with a torn, shaded border.
  scene.add.rectangle(0, 0, width, 360, 0x2a1b12).setOrigin(0)
  const paper = scene.add.graphics()
  paper.fillStyle(0x1f120c).fillRect(16, 14, width - 32, 332)
  paper.fillStyle(0xe6d2a0).fillRect(22, 20, width - 44, 320)
  // Age blotches and a soft sun-browned edge.
  paper.fillStyle(0xd8bf86, 0.5)
  for (let i = 0; i < 18; i++) paper.fillCircle(30 + Math.random() * (width - 60), 30 + Math.random() * 300, 6 + Math.random() * 16)
  paper.fillStyle(0xc9a86a, 0.35)
  for (const [x, y, w, h] of [[22, 20, width - 44, 10], [22, 330, width - 44, 10], [22, 20, 10, 320], [width - 32, 20, 10, 320]] as const) paper.fillRect(x, y, w, h)

  // The Mediterranean along the left, with a simple coast.
  const sea = scene.add.graphics()
  sea.fillStyle(0x7fb0c4, 0.8).fillRect(22, 20, 70, 320)
  sea.fillStyle(0xe6d2a0)
  sea.beginPath()
  sea.moveTo(92, 20)
  for (let y = 20; y <= 340; y += 20) sea.lineTo(92 + Math.sin(y / 34) * 10 - 6, y)
  sea.lineTo(width - 22, 340); sea.lineTo(width - 22, 20); sea.closePath(); sea.fillPath()
  // Ruled "sea" lines for an old-chart feel.
  sea.lineStyle(1, 0x5f93a8, 0.4)
  for (let y = 36; y < 330; y += 16) { sea.beginPath(); sea.moveTo(26, y); sea.lineTo(84, y + 4); sea.strokePath() }

  // Ink hills scattered across the land.
  const ink = scene.add.graphics().lineStyle(1.5, 0x7a4a2a, 0.9)
  const hill = (x: number, y: number, s: number) => {
    ink.beginPath(); ink.moveTo(x - s, y); ink.lineTo(x, y - s * 0.8); ink.lineTo(x + s, y)
    ink.moveTo(x - s * 0.4, y - s * 0.32); ink.lineTo(x, y - s * 0.62); ink.lineTo(x + s * 0.4, y - s * 0.32); ink.strokePath()
  }
  for (const [dx, dy, s] of [[-40, 150, 9], [60, 120, 7], [30, 210, 8], [-70, 250, 7], [100, 260, 9]] as const) hill(mid + dx, dy, s)

  // The route, Damascus (top) to Petra (bottom), as a curve the marker will trace.
  const points = [
    new Phaser.Math.Vector2(mid - 118, 78),
    new Phaser.Math.Vector2(mid - 70, 132),
    new Phaser.Math.Vector2(mid - 96, 186),
    new Phaser.Math.Vector2(mid - 40, 232),
    new Phaser.Math.Vector2(mid - 2, 292),
  ]
  const curve = new Phaser.Curves.Spline(points)
  const start = curve.getPoint(0), end = curve.getPoint(1)

  // Dashed ink trail, each dash fading in as the marker reaches it.
  const dashes = 46
  const trail: Phaser.GameObjects.Arc[] = []
  for (let i = 1; i < dashes; i++) {
    const p = curve.getPoint(i / dashes)
    trail.push(scene.add.circle(p.x, p.y, 1.4, 0x8a3a24).setAlpha(0).setDepth(4))
  }
  trail.forEach((dot, i) => scene.tweens.add({ targets: dot, alpha: 0.95, duration: 120, delay: 700 + (i / dashes) * 3600 }))

  // City marks and names.
  const place = (p: Phaser.Math.Vector2, key: Key, below: boolean) => {
    scene.add.star(p.x, p.y, 4, 2, 5, 0x8a3a24).setDepth(5)
    label(scene, p.x, p.y + (below ? 15 : -15), t(key), 11, '#6a3b1e').setStroke('#efe0ba', 3).setDepth(6)
  }
  place(start, 'mapDamascus', false)
  place(end, 'mapPetra', true)

  // Compass rose.
  const compass = scene.add.graphics({ x: width - 50, y: 62 })
  compass.lineStyle(1.5, 0x7a4a2a, 0.9).strokeCircle(0, 0, 13)
  compass.fillStyle(0x8a3a24).fillTriangle(0, -15, -4, 0, 4, 0)
  compass.fillStyle(0x7a4a2a).fillTriangle(0, 15, -4, 0, 4, 0)
  label(scene, width - 50, 44, 'N', 9, '#6a3b1e').setStroke('#efe0ba', 3).setDepth(6)

  // Teta's little postcard, carried down the route.
  const marker = scene.add.container(start.x, start.y).setDepth(8)
  const cardG = scene.add.graphics()
  cardG.fillStyle(0x2a1710).fillRect(-9, -7, 18, 14)
  cardG.fillStyle(0xf6e8c8).fillRect(-8, -6, 16, 12)
  cardG.fillStyle(0x7ec4e0).fillRect(-7, -5, 14, 7)
  cardG.fillStyle(0x2f7098).fillRect(-7, 2, 14, 3)
  cardG.fillStyle(0x2c5c9c).fillRect(-2, -3, 4, 6) // the little blue door
  marker.add(cardG)
  const pulse = lamp(scene, 0, 0, 0.7, 0xffe9a8).setBlendMode(Phaser.BlendModes.ADD)
  marker.add(pulse)
  scene.tweens.addCounter({
    from: 0, to: 1, duration: 3800, delay: 700, ease: 'Sine.easeInOut',
    onUpdate: tw => { const p = curve.getPoint(tw.getValue() ?? 0); marker.setPosition(p.x, p.y) },
  })

  motes(scene, 0xffe9a8, 14, -24)
}

/** Shot 2: a cold camp on the road south, under a wide field of stars. */
function desertNight(scene: Scene, mid: number) {
  const { width } = scene.scale
  // A deep-blue night sky that lifts toward the horizon.
  scene.add.rectangle(0, 0, width, 360, 0x24314f).setOrigin(0)
  scene.add.rectangle(0, 150, width, 130, 0x3a4168, 0.6).setOrigin(0)
  stars(scene, 110)
  // A bright low moon with a soft halo.
  lamp(scene, mid + 210, 66, 7, 0xcfe0ff)
  scene.add.circle(mid + 210, 66, 20, 0xeef2ff).setAlpha(0.35)
  scene.add.circle(mid + 210, 66, 15, 0xf6f8ff).setAlpha(0.95)

  // Dunes rolling behind the camp, pale in the moonlight.
  const dunes = scene.add.graphics()
  for (const [y, c] of [[232, 0x445074], [250, 0x566288]] as const) {
    dunes.fillStyle(c)
    dunes.beginPath(); dunes.moveTo(0, 360)
    for (let x = 0; x <= width; x += 24) dunes.lineTo(x, y + Math.sin(x / 90 + y) * 10)
    dunes.lineTo(width, 360); dunes.closePath(); dunes.fillPath()
  }
  ground(scene, 'sand-top', 0x9a96c0)
  ground(scene, 'sand-fill', 0x74709c)

  // A warm pool of firelight the camp sits in.
  const pool = scene.add.ellipse(mid, FLOOR, 220, 48, 0xffb060, 0.22).setBlendMode(Phaser.BlendModes.ADD)
  scene.tweens.add({ targets: pool, scaleX: 1.08, alpha: 0.3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })

  // The brazier stands between the two friends; the fire burns in its top bowl.
  const brazier = prop(scene, mid, 'pt-brazier', 2).setTint(0xd8c4b0)
  const bowlY = Math.round(brazier.y - brazier.displayHeight + 12)
  lamp(scene, mid, bowlY, 3, 0xffd27a)
  const fire = scene.add.graphics({ x: mid, y: bowlY })
  fire.fillStyle(0xe0a93c).fillTriangle(-7, 0, 0, -19, 7, 0)
  fire.fillStyle(0xf6d65a).fillTriangle(-4, 0, 0, -11, 4, 0)
  fire.fillStyle(0xfff2c0).fillTriangle(-2, 0, 0, -5, 2, 0)
  scene.tweens.add({ targets: fire, scaleY: 0.72, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })

  // Warm firelight on the near side, cool moonlight on the far side.
  actor(scene, mid - 70, 'hiba', 'idle').setTint(0xffd9a8)
  actor(scene, mid + 66, 'nalshou', 'sit', true).setTint(0xf0d8b0)
  motes(scene, 0xffc070, 18, -34) // embers
}

/** Shot 3: the rose-lit mouth of the Siq at dusk, the way into chapter 2. */
function siqMouth(scene: Scene, mid: number) {
  const { width } = scene.scale
  // The canyon backdrop, warmed by the last sun, behind a narrow gap in the cliffs.
  scene.add.tileSprite(0, 0, width, 360, 'pt-canyon').setOrigin(0).setTint(0xdf9a74)

  // Two great sandstone cliffs leaving a dark, narrow gorge down the middle.
  const gap = 46
  const cliff = (side: -1 | 1) => {
    const g = scene.add.graphics()
    const edge = mid + side * gap
    const outer = side < 0 ? 0 : width
    const bands = [0xc87a52, 0xb86a48, 0xd88a5e, 0xa85a3e, 0xc8744c]
    for (let i = 0; i < 24; i++) {
      g.fillStyle(bands[i % bands.length])
      const y = i * 14, jag = side * (6 + (i % 3) * 5)
      g.fillRect(Math.min(outer, edge + jag), y, Math.abs(outer - (edge + jag)), 15)
    }
    // A shaded inner face along the gorge.
    g.fillStyle(0x6a3a2c, 0.55).fillRect(side < 0 ? edge - 10 : edge, 0, 10, 360)
    return g
  }
  cliff(-1); cliff(1)
  // Rim light on the cliff tops.
  const rim = scene.add.graphics().fillStyle(0xffd9a8, 0.5)
  rim.fillRect(0, 0, mid - gap + 6, 6); rim.fillRect(mid + gap - 6, 0, width, 6)

  // Slanting dusk light down the gorge, and a warm glow deep inside.
  lamp(scene, mid, 150, 3.2, 0xffcf8a)
  const shaft = scene.add.graphics().fillStyle(0xffe0b0, 0.14)
  shaft.fillTriangle(mid - 26, 20, mid + 26, 20, mid + 8, 230)

  ground(scene, 'sand-top', 0xe6b48a)
  ground(scene, 'sand-fill', 0xcf9a72)
  prop(scene, mid - 150, 'pt-palm', 2).setTint(0xe0a070)
  prop(scene, mid + 150, 'pt-jars', 2).setTint(0xdf9a74)

  // The pair at the threshold, looking in.
  actor(scene, mid - 40, 'hiba', 'idle')
  const dog = actor(scene, mid + 28, 'nalshou', 'sniff', false)
  scene.time.delayedCall(2400, () => dog.play('nalshou-idle'))

  // Swifts wheeling out of the canyon into the dusk.
  for (let i = 0; i < 4; i++) {
    const bird = scene.add.sprite(mid + 10, 120 + i * 20, 'swift').play('swift-fly').setTint(0x5a3a30)
    scene.tweens.add({ targets: bird, x: bird.x - 300 - i * 60, y: bird.y - 40, duration: 7000 + i * 600, repeat: -1 })
  }
  motes(scene, 0xffe0b0, 22, -30)
}
