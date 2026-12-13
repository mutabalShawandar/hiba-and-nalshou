import Phaser from 'phaser'
import { audio } from '../game/audio'
import { Action, controls } from '../game/input'
import { LevelId } from '../game/level'
import { saveSettings, settings } from '../game/save'
import { button, label, t } from '../game/text'
import type { LevelScene } from './LevelScene'

interface Pad { action: Action; image: Phaser.GameObjects.Image }

/** Touch controls, counters, dialogue and the pause menu. */
export class HudScene extends Phaser.Scene {
  private pads: Pad[] = []
  /** The movement stick: it appears under the thumb, and rests at `home` when untouched. */
  private stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }
  private home = { x: 84, y: 284 }
  private stickBase!: Phaser.GameObjects.Arc
  private stickKnob!: Phaser.GameObjects.Arc
  private stickArrows: Phaser.GameObjects.Text[] = []
  private counter!: Phaser.GameObjects.Text
  private message!: Phaser.GameObjects.Text
  private messageTime = 0
  private box?: Phaser.GameObjects.Container
  private speech: { speaker: string; lines: string[]; index: number; age: number; done?: () => void } | null = null
  private menu?: Phaser.GameObjects.Container
  private resumeFrames = 0
  private body?: Phaser.GameObjects.Text
  private tag!: Phaser.GameObjects.Text
  private card?: Phaser.GameObjects.Container
  /** Stops the press that opened the menu from closing it in the same frame. */
  private menuIsNew = false

  constructor() { super('hud') }

  private get level() { return this.scene.get('level') as LevelScene }
  /** True while dialogue or a menu owns the input. */
  get blocking() { return !!this.speech || !!this.menu || this.resumeFrames > 0 }

  create() {
    this.pads = []
    this.speech = null
    this.menu = this.box = undefined
    this.messageTime = this.resumeFrames = 0
    this.input.addPointer(3)
    const pad = (action: Action, frame: string) => {
      this.pads.push({ action, image: this.add.image(0, 0, 'controls', frame) })
    }
    pad('jump', 'jump')
    pad('ability', 'bark'); pad('interact', 'interact'); pad('swap', 'portrait-nalshou'); pad('pause', 'pause')
    this.stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }
    this.stickBase = this.add.circle(0, 0, 44, 0x2a1710, 0.35).setStrokeStyle(3, 0xe0a93c, 0.8)
    this.stickKnob = this.add.circle(0, 0, 20, 0xe0a93c, 0.85).setStrokeStyle(2, 0x5a3420)
    // Arrows around the ring show that left, right and down are all on the stick.
    this.stickArrows = ['◀', '▶', '▼'].map(c => label(this, 0, 0, c, 10, '#ffe9a8').setAlpha(0.7))
    this.counter = label(this, 0, 14, '', 12)
    this.message = label(this, 0, 44, '', 12).setAlpha(0)
    this.tag = label(this, 0, 28, '', 9, '#8ff5ff')
    this.card = undefined
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // Register the tap itself, so one shorter than a frame is not lost.
      const pad = !this.speech && !this.menu && this.pads.find(p => this.touches(p, pointer))
      if (pad) controls.tap(pad.action)
      // A touch on the left of the screen grabs the stick wherever it lands.
      else if (!this.speech && !this.menu && this.stick.id < 0 && pointer.x < this.scale.width * 0.45 && pointer.y > 100) {
        this.stick = { id: pointer.id, x: pointer.x, y: pointer.y, dx: 0, dy: 0 }
      }
      this.advance()
    })
    this.scale.on('resize', this.layout, this)
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this))
    this.layout()
  }

  private layout() {
    const w = this.scale.width, k = settings.largeButtons ? 1.2 : 1
    const at = (action: Action, x: number, y: number, size = 1) =>
      this.pads.find(p => p.action === action)!.image.setPosition(Math.round(x), Math.round(y)).setScale(k * size)
    this.home = { x: 84 * k, y: 360 - 76 * k }
    at('jump', w - 40 * k, 360 - 40 * k, 1.08)
    at('ability', w - 114 * k, 360 - 34 * k)
    at('interact', w - 62 * k, 360 - 110 * k, 0.92)
    at('swap', 36 * k, 34 * k, 0.92)
    at('pause', w - 30 * k, 28 * k, 0.75)
    this.counter.setX(w / 2)
    this.message.setX(w / 2)
    this.tag.setX(w / 2)
    if (this.speech) this.drawSpeech()
    if (this.menu) { this.closePause(); this.openPause() }
  }

  update(_: number, delta: number) {
    const level_ = this.level
    if (!level_.actors) return
    const hiba = level_.active === 'hiba'
    const show = (action: Action, visible: boolean, frame?: string) => {
      const image = this.pads.find(p => p.action === action)!.image
      image.setVisible(visible)
      if (frame) image.setFrame(frame)
    }
    show('ability', true, hiba ? 'focus' : 'bark')
    show('swap', true, hiba ? 'portrait-nalshou' : 'portrait-hiba')
    show('interact', level_.canInteract)

    // Any finger inside a button holds it, so a thumb can slide between buttons.
    const held: Action[] = []
    const pointers = this.input.manager.pointers.filter(p => p.isDown)
    for (const pad of this.pads) {
      const down = !this.speech && !this.menu && pointers.some(p => this.touches(pad, p))
      pad.image.setAlpha(down ? 1 : 0.8).setTint(down ? 0xffe9a8 : 0xffffff)
      if (down) held.push(pad.action)
    }
    this.updateStick(held, pointers, !!(this.speech || this.menu), level_.leader.low)
    controls.set('touch', held)

    const got = (ids: { id: string }[]) => ids.filter(i => level_.progress.collected.includes(i.id)).length
    this.counter.setText(`${t('postcards')} ${got(level_.def.postcards)}/${level_.def.postcards.length}   ${t('tags')} ${got(level_.def.tags)}/${level_.def.tags.length}`)
    this.tag.setText(level_.def.id === 'tutorial' ? t('tutorialTag') : '')
    this.messageTime -= delta / 1000
    this.message.setAlpha(Phaser.Math.Clamp(this.messageTime * 2, 0, 1))

    if (this.speech) {
      this.speech.age += delta / 1000
      this.type()
      if (controls.pressed('jump') || controls.pressed('interact')) this.advance()
    } else if (this.menu && !this.menuIsNew) {
      if (controls.pressed('pause')) this.closePause()
    }
    this.menuIsNew = false
    if (this.resumeFrames > 0 && !this.speech && !this.menu) this.resumeFrames--
  }

  /** Turns the stick's offset into left, right and down. Sliding the thumb round switches at once. */
  private updateStick(held: Action[], pointers: Phaser.Input.Pointer[], locked: boolean, crouching: boolean) {
    const s = this.stick, RADIUS = 44
    const pointer = s.id >= 0 && !locked ? pointers.find(p => p.id === s.id) : undefined
    if (!pointer) s.id = -1
    if (pointer) {
      let dx = pointer.x - s.x, dy = pointer.y - s.y
      const len = Math.hypot(dx, dy)
      // Dragging past the ring pulls the ring along, so the thumb never runs out of room.
      if (len > RADIUS) {
        s.x += (dx / len) * (len - RADIUS); s.y += (dy / len) * (len - RADIUS)
        dx = pointer.x - s.x; dy = pointer.y - s.y
      }
      s.dx = dx; s.dy = dy
      if (dx < -12) held.push('left')
      else if (dx > 12) held.push('right')
      // Down needs a clear pull, and dominates a mostly vertical drag.
      if (dy > 20 && dy > Math.abs(dx) * 0.6) held.push('down')
    } else { s.dx = s.dy = 0 }
    const active = s.id >= 0
    const cx = active ? s.x : this.home.x, cy = active ? s.y : this.home.y
    const glow = active ? 1 : 0.55
    this.stickBase.setPosition(cx, cy).setAlpha(glow)
    this.stickKnob.setPosition(cx + s.dx, cy + s.dy).setAlpha(active ? 1 : 0.6)
      .setFillStyle(crouching && active ? 0xffe9a8 : 0xe0a93c, 0.9)
    const spots = [[-31, 0], [31, 0], [0, 31]]
    this.stickArrows.forEach((a, i) => a.setPosition(cx + spots[i][0], cy + spots[i][1]).setAlpha(glow * 0.7))
  }

  private touches(pad: Pad, pointer: Phaser.Input.Pointer) {
    const { x, y, scaleX, visible } = pad.image
    return visible && Phaser.Math.Distance.Between(pointer.x, pointer.y, x, y) < 36 * scaleX
  }

  /** The name card shown as a level begins. */
  title(id: LevelId) {
    this.card?.destroy()
    const w = this.scale.width
    const band = this.add.rectangle(0, 0, w, 66, 0x1f120c, 0.82)
    const name = label(this, 0, -11, t(`${id}Title` as 'tutorialTitle'), 22, '#ffe9a8')
    const sub = label(this, 0, 17, t(`${id}Sub` as 'tutorialSub'), 11)
    const card = this.add.container(w / 2, 188, [band, name, sub]).setAlpha(0)
    this.card = card
    this.tweens.add({ targets: card, alpha: 1, duration: 450, hold: 1700, yoyo: true, onComplete: () => card.destroy() })
  }

  toast(text: string) {
    this.message.setText(text)
    this.messageTime = 2.6
  }

  dialogue(speaker: string, text: string[], done?: () => void) {
    this.speech = { speaker, lines: text, index: 0, age: 0, done }
    this.drawSpeech()
    const box = this.box!
    box.setAlpha(0).setY(96)
    this.tweens.add({ targets: box, alpha: 1, y: 108, duration: 220, ease: 'Cubic.easeOut' })
  }

  private drawSpeech() {
    const s = this.speech!
    const w = Math.min(520, this.scale.width - 140)
    this.box?.destroy()
    const panel = this.add.rectangle(0, 0, w, 84, 0x2a1710, 0.88).setStrokeStyle(2, 0xe0a93c)
    const name = label(this, -w / 2 + 12, -30, s.speaker, 12, '#ffd75a').setOrigin(0, 0.5)
    const body = label(this, 0, s.speaker ? 2 : -6, s.lines[s.index], 13).setWordWrapWidth(w - 28)
    const next = label(this, w / 2 - 10, 30, t('next'), 9, '#c9a87a').setOrigin(1, 0.5)
    this.box = this.add.container(this.scale.width / 2, 108, [panel, name, body, next])
    this.body = body
    this.type()
  }

  /** Reveals the current line. Hidden characters keep their space so the text never reflows. */
  private type() {
    const s = this.speech!
    const full = s.lines[s.index], shown = Math.floor(s.age * 55)
    const wrapped = this.body!.getWrappedText(full)
    if (shown >= full.length) return void this.body!.setText(full).setAlpha(1)
    let left = shown
    this.body!.setText(wrapped.map(line => {
      const part = line.slice(0, Math.max(0, left))
      left -= line.length + 1
      return part.padEnd(line.length, '\u00a0')
    }))
  }

  private advance() {
    const s = this.speech
    if (!s || s.age < 0.35) return
    if (s.age * 55 < s.lines[s.index].length) { s.age = s.lines[s.index].length / 55; return this.type() }
    s.index++
    s.age = 0
    if (s.index < s.lines.length) return this.drawSpeech()
    this.speech = null
    this.box?.destroy()
    this.box = undefined
    // Ignore the closing press so it does not also make the character jump.
    this.resumeFrames = 3
    s.done?.()
  }

  openPause() {
    if (this.menu) return
    const w = this.scale.width
    controls.set('touch', [])
    this.level.save()
    this.scene.pause('level')
    const parts: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, w, 360, 0x120a08, 0.82).setOrigin(0).setInteractive(),
      label(this, w / 2, 62, t('paused'), 24, '#ffe9a8'),
    ]
    const row = (i: number, text: () => string, tap: () => void) => {
      const b = button(this, w / 2, 108 + i * 37, text(), () => {
        tap()
        ;(b.getData('caption') as Phaser.GameObjects.Text)?.setText(text())
      })
      parts.push(b)
    }
    row(0, () => t('resume'), () => this.closePause())
    row(1, () => t('toLantern'), () => { this.closePause(); this.level.returnToLantern() })
    row(2, () => t(settings.music ? 'musicOn' : 'musicOff'), () => { settings.music = !settings.music; saveSettings(); audio.apply() })
    row(3, () => t(settings.sound ? 'soundOn' : 'soundOff'), () => { settings.sound = !settings.sound; saveSettings() })
    row(4, () => t(settings.largeButtons ? 'buttonsLarge' : 'buttonsNormal'), () => {
      settings.largeButtons = !settings.largeButtons; saveSettings(); this.layout()
    })
    row(5, () => t('quit'), () => { this.level.save(); this.scene.stop('level'); this.scene.start('title') })
    this.menu = this.add.container(0, 0, parts)
    this.menuIsNew = true
  }

  closePause() {
    if (!this.menu) return
    const menu = this.menu
    this.menu = undefined
    // Destroy after the current input event has finished with its buttons.
    menu.setVisible(false)
    this.time.delayedCall(0, () => menu.destroy())
    this.resumeFrames = 3
    this.scene.resume('level')
  }
}
