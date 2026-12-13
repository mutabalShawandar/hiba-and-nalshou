import Phaser from 'phaser'
import { audio } from '../game/audio'
import { controls } from '../game/input'
import { label, lines, t } from '../game/text'
import type { LevelScene } from './LevelScene'

const KEYS = ['tomb1', 'tomb2', 'tomb3'] as const

/** A secret room behind a tomb door in Petra: a short, quiet scene with its own small surprise. */
export class TombScene extends Phaser.Scene {
  private egg = 1
  private index = 0
  private text!: Phaser.GameObjects.Text
  private closing = false
  private age = 0
  private script: string[] = []

  constructor() { super('tomb') }

  init(data: { egg: number }) { this.egg = data.egg }

  create() {
    const { width } = this.scale
    const mid = width / 2
    this.closing = false
    this.index = 0
    this.age = 0
    controls.clear()
    this.cameras.main.fadeIn(350, 10, 6, 8)
    this.script = lines(KEYS[this.egg - 1])

    this.add.rectangle(0, 0, width, 360, 0x1a0c0e).setOrigin(0)
    // Carved rock walls and a sandy floor.
    this.add.tileSprite(0, 0, width, 250, 'tile-sand-fill').setOrigin(0).setTint(0x7a5a5a)
    this.add.tileSprite(0, 250, width, 110, 'tile-sand-fill').setOrigin(0).setTint(0xb89a80)
    this.add.rectangle(0, 246, width, 4, 0x1a0c0e).setOrigin(0)
    this.add.image(mid, 150, 'vignette').setDisplaySize(width, 360)
    this.add.rectangle(mid, 120, 150, 190, 0x0c0608, 0.6).setStrokeStyle(3, 0x3a1c18)

    // Lamp light on the wall.
    this.add.image(mid + 150, 190, 'pt-brazier').setOrigin(0.5, 1)
    const glow = this.add.image(mid + 150, 160, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(2.4).setAlpha(0.7)
    this.tweens.add({ targets: glow, alpha: 0.5, scale: 2.1, duration: 260, yoyo: true, repeat: -1 })

    this.scene_props()
    const floor = 276
    this.add.sprite(mid - 90, floor, 'hiba').setOrigin(0.5, 1).setScale(1.6).play('hiba-idle')
    this.add.sprite(mid - 30, floor, 'nalshou').setOrigin(0.5, 1).setScale(1.6).play('nalshou-idle')

    this.add.rectangle(mid, 314, width - 80, 62, 0x2a1710, 0.92).setStrokeStyle(2, 0xe0a93c)
    this.text = label(this, mid, 308, '', 12).setWordWrapWidth(width - 110)
    label(this, mid + (width - 100) / 2 - 8, 336, t('tombLeave'), 9, '#c9a87a').setOrigin(1, 0.5)
    this.show()

    this.input.on('pointerup', () => this.next())
  }

  /** What makes each room different. */
  private scene_props() {
    const mid = this.scale.width / 2
    if (this.egg === 1) {
      // Teta's carving: a heart, a T and the year, lit softly.
      const g = this.add.graphics()
      g.fillStyle(0xf0c070, 1)
      g.fillRect(mid - 28, 60, 16, 4).fillRect(mid - 22, 60, 4, 22)
      g.fillRect(mid + 2, 62, 4, 4).fillRect(mid + 14, 62, 4, 4).fillRect(mid - 2, 66, 24, 4).fillRect(mid + 2, 70, 16, 4).fillRect(mid + 6, 74, 8, 4)
      label(this, mid, 100, '1974', 12, '#f0c070')
    } else if (this.egg === 2) {
      // A hundred bats, who all leave at the first bark.
      this.bats = Array.from({ length: 24 }, (_, i) =>
        this.add.rectangle(mid - 62 + (i % 8) * 18, 44 + Math.floor(i / 8) * 20, 8, 6, 0x120608))
    } else {
      this.add.image(mid + 56, 246, 'pt-jars').setOrigin(0.5, 1).setScale(0.9)
      this.add.image(mid + 100, 244, 'postcard-piece').setOrigin(0.5, 1)
    }
  }
  private bats: Phaser.GameObjects.Rectangle[] = []

  private show() {
    this.age = 0
    this.text.setText(this.script[this.index])
    // The bats react to the second line, where Nalshou barks.
    if (this.egg === 2 && this.index === 1) {
      audio.bark()
      this.time.delayedCall(450, () => audio.bark())
      this.time.delayedCall(900, () => audio.bark())
      this.bats.forEach((b, i) => this.tweens.add({
        targets: b, x: b.x + Phaser.Math.Between(-200, 200), y: -30, duration: 900 + i * 25, delay: 500 + i * 15, ease: 'Sine.easeIn',
      }))
    }
  }

  private next() {
    if (this.closing || this.age < 0.3) return
    this.index++
    if (this.index < this.script.length) return this.show()
    this.closing = true
    this.cameras.main.fadeOut(300, 10, 6, 8)
    this.cameras.main.once('camerafadeoutcomplete', () => {
      const level = this.scene.get('level') as LevelScene
      this.scene.stop()
      level.leaveTomb(this.egg)
    })
  }

  update(_: number, delta: number) {
    this.age += delta / 1000
    if (controls.pressed('interact') || controls.pressed('jump')) this.next()
  }
}
