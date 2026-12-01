import Phaser from 'phaser'
import { audio } from '../game/audio'
import { controls } from '../game/input'
import { LevelId } from '../game/level'
import { markStorySeen } from '../game/save'
import { drawShot, SHOTS } from '../game/storyShots'
import { button, label, lines, t } from '../game/text'

const TYPE_SPEED = 42
const DARK = [14, 8, 12] as const

/** The opening cinematic: a few staged shots with typed captions, advanced by tapping, skippable at any time. */
export class StoryScene extends Phaser.Scene {
  /** The level to start afterwards; without one the story returns to the title. */
  private next?: LevelId
  shot = 0
  line = 0
  private age = 0
  private body!: Phaser.GameObjects.Text
  private hint!: Phaser.GameObjects.Text
  private changing = false
  private leaving = false

  constructor() { super('story') }

  init(data: { next?: LevelId; shot?: number }) {
    this.next = data.next
    this.shot = data.shot ?? 0
    this.line = 0
  }

  create() {
    this.leaving = false
    controls.clear()
    audio.startMusic('storyMusic')
    this.input.on('pointerup', (_: Phaser.Input.Pointer, over: unknown[]) => {
      // Taps on the Skip button belong to the button.
      if (!over.length) this.advance()
    })
    const redraw = () => this.show()
    this.scale.on('resize', redraw)
    this.events.once('shutdown', () => this.scale.off('resize', redraw))
    this.show()
  }

  update(_: number, delta: number) {
    if (controls.pressed('pause')) return this.finish()
    if (controls.pressed('jump') || controls.pressed('interact')) this.advance()
    this.age += delta / 1000
    this.type()
  }

  private get captions() { return lines(SHOTS[this.shot]) }

  /** Builds the current shot from scratch. */
  private show() {
    this.tweens.killAll()
    this.time.removeAllEvents()
    this.children.removeAll(true)
    this.changing = false
    const { width } = this.scale
    drawShot(this, this.shot)

    // Cinema bars; the lower one holds the caption.
    this.add.rectangle(0, 0, width, 18, 0x0e080c).setOrigin(0).setDepth(20)
    this.add.rectangle(0, 292, width, 68, 0x0e080c, 0.92).setOrigin(0).setDepth(20)
    this.body = label(this, width / 2, 320, '', 13).setDepth(21).setWordWrapWidth(Math.min(560, width - 60))
    this.hint = label(this, width - 12, 348, t('next'), 9, '#c9a87a').setOrigin(1, 0.5).setDepth(21)
    this.tweens.add({ targets: this.hint, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 })
    // The music's licence asks for a visible credit.
    label(this, 8, 9, t('musicCredit'), 8, '#a89080').setOrigin(0, 0.5).setDepth(21)
    button(this, width - 48, 32, t('skip'), () => this.finish(), 70).setDepth(22)
    this.age = 0
    this.type()
    if (!this.leaving) this.cameras.main.fadeIn(600, ...DARK)
  }

  /** Reveals the caption letter by letter without letting it reflow. */
  private type() {
    const full = this.captions[this.line]
    let left = Math.floor(this.age * TYPE_SPEED)
    this.hint.setVisible(left >= full.length)
    if (left >= full.length) return void this.body.setText(full)
    this.body.setText(this.body.getWrappedText(full).map(row => {
      const part = row.slice(0, Math.max(0, left))
      left -= row.length + 1
      return part.padEnd(row.length, ' ')
    }))
  }

  private advance() {
    if (this.changing || this.leaving || this.age < 0.3) return
    const full = this.captions[this.line]
    if (this.age * TYPE_SPEED < full.length) {
      this.age = full.length / TYPE_SPEED
      return
    }
    if (this.line + 1 < this.captions.length) {
      this.line++
      this.age = 0
      return
    }
    if (this.shot + 1 >= SHOTS.length) return this.finish()
    this.changing = true
    this.cameras.main.fadeOut(450, ...DARK)
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.shot++
      this.line = 0
      this.show()
    })
  }

  private finish() {
    if (this.leaving) return
    this.leaving = true
    markStorySeen(true)
    const go = () => {
      if (!this.next) return void this.scene.start('title')
      this.scene.start('level', { id: this.next })
      this.scene.launch('hud')
    }
    const camera = this.cameras.main
    camera.resetFX()
    camera.fadeOut(500, ...DARK)
    camera.once('camerafadeoutcomplete', go)
  }
}
