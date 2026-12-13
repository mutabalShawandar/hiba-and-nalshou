import Phaser from 'phaser'
import { audio } from '../game/audio'
import type { LevelId } from '../game/level'
import { saveProgress } from '../game/save'
import { button, label, t } from '../game/text'
import type { LevelScene } from './LevelScene'


/** The Damascus mini game: put the pieces of the box lid back in place. */
export class MosaicScene extends Phaser.Scene {
  /** order[slot] is the piece currently in that slot. */
  order: number[] = []
  private tiles: Phaser.GameObjects.Image[] = []
  private marks!: Phaser.GameObjects.Graphics
  private picked: number | null = null
  private solved = false
  private grid = 3

  constructor() { super('mosaic') }

  create() {
    const { width } = this.scale
    const level = this.scene.get('level') as LevelScene
    const grid = this.grid = level.def.mosaic
    const SIZE = 240 / grid
    const sheet = level.def.desert ? 'mosaic-petra' : 'mosaic'
    const count = grid * grid
    this.cameras.main.fadeIn(400, 31, 18, 12)
    this.tiles = []
    this.picked = null
    this.solved = false
    // A shuffle with no piece already home.
    do this.order = Phaser.Utils.Array.Shuffle(Array.from({ length: count }, (_, i) => i))
    while (this.order.some((piece, slot) => piece === slot))

    this.add.rectangle(0, 0, width, 360, 0x1f120c, 0.96).setOrigin(0)
    label(this, width / 2, 28, t(grid === 3 ? 'mosaicPractice' : level.def.desert ? 'mosaicTitlePetra' : 'mosaicTitle'), 20, '#ffe9a8')
    const help = label(this, width / 2, 52, t('mosaicHelp'), 12)
    const left = width / 2 - SIZE * 1.5, top = 76
    for (let slot = 0; slot < count; slot++) {
      const tile = this.add.image(left + (slot % grid) * SIZE, top + Math.floor(slot / grid) * SIZE, sheet, `${grid}-${this.order[slot]}`)
        .setOrigin(0).setInteractive({ useHandCursor: true })
      tile.on('pointerup', () => this.pick(slot, help))
      this.tiles.push(tile)
    }
    this.marks = this.add.graphics()
    this.add.image(left - 90, 140, sheet, '__BASE').setDisplaySize(96, 96)
    this.time.delayedCall((grid === 3 ? 45 : 90) * 1000, () => {
      if (!this.solved) button(this, left + 240 + 70, 300, t('skip'), () => this.finish(help), 100)
    })
    this.draw()
  }

  private pick(slot: number, help: Phaser.GameObjects.Text) {
    if (this.solved) return
    if (this.picked === null) this.picked = slot
    else {
      const a = this.picked
      ;[this.order[a], this.order[slot]] = [this.order[slot], this.order[a]]
      this.picked = null
    }
    this.draw()
    if (this.order.every((piece, i) => piece === i)) this.finish(help)
  }

  private draw() {
    this.marks.clear()
    this.tiles.forEach((tile, slot) => {
      tile.setFrame(`${this.grid}-${this.order[slot]}`)
      const home = this.order[slot] === slot
      const selected = this.picked === slot
      this.marks.lineStyle(selected ? 4 : 2, selected ? 0x8ff5ff : home && !this.solved ? 0x7ee07e : 0x1f120c)
      if (!this.solved) this.marks.strokeRect(tile.x + 1, tile.y + 1, 240 / this.grid - 2, 240 / this.grid - 2)
    })
  }

  private finish(help: Phaser.GameObjects.Text) {
    if (this.solved) return
    this.solved = true
    this.order = this.order.map((_, i) => i)
    this.draw()
    help.setText(t('mosaicDone'))
    audio.success('medium')
    this.time.delayedCall(1800, () => this.complete())
  }

  private complete() {
    const { width } = this.scale
    const level = this.scene.get('level') as LevelScene
    const { def, progress } = level
    const tutorial = def.id === 'tutorial'
    progress.completed = true
    saveProgress(def.id, progress)
    audio.success('full')
    this.add.rectangle(0, 0, width, 360, 0x1f120c).setOrigin(0).setInteractive()
    label(this, width / 2, 52, t(tutorial ? 'tutorialDone' : def.desert ? 'completePetra' : 'complete'), 28, '#ffe9a8')
    if (tutorial) {
      label(this, width / 2, 128, t('tutorialLearned'), 13).setWordWrapWidth(460)
      label(this, width / 2, 192, t('tutorialNext'), 13, '#8ff5ff').setWordWrapWidth(460)
    } else {
      this.add.image(width / 2, 130, def.desert ? 'dallah' : 'keepsake-box').setScale(def.desert ? 1.5 : 3)
      label(this, width / 2, 192, t(def.desert ? 'keepsakePetra' : 'keepsake'), 13)
    }
    const got = (ids: { id: string }[]) => `${ids.filter(i => progress.collected.includes(i.id)).length}/${ids.length}`
    label(this, width / 2, 232, `${t('postcards')} ${got(def.postcards)}     ${t('tags')} ${got(def.tags)}`, 13)
    const leave = (next: LevelId | null) => {
      this.scene.stop('level')
      this.scene.stop('hud')
      if (!next) return void this.scene.start('title')
      // The journey from Damascus to Petra plays as a travel cinematic first.
      if (def.id === 'damascus' && next === 'petra') return void this.scene.start('story', { reel: 'road', next })
      this.scene.start('level', { id: next }); this.scene.launch('hud')
    }
    const follow: LevelId | null = tutorial ? 'damascus' : def.id === 'damascus' ? 'petra' : null
    button(this, width / 2 - 110, 290, t(tutorial ? 'startChapter' : follow ? 'startPetra' : 'playAgain'), () => leave(follow ?? def.id), 200)
    button(this, width / 2 + 110, 290, t('toTitle'), () => leave(null), 200)
  }
}
