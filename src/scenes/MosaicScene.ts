import Phaser from 'phaser'
import { audio } from '../game/audio'
import { level } from '../game/level'
import { saveProgress } from '../game/save'
import { button, label, t } from '../game/text'
import type { LevelScene } from './LevelScene'

const SIZE = 80
const SKIP_AFTER = 45

/** Chapter 1 mini game: put the nine pieces of the box lid back in place. */
export class MosaicScene extends Phaser.Scene {
  /** order[slot] is the piece currently in that slot. */
  order: number[] = []
  private tiles: Phaser.GameObjects.Image[] = []
  private marks!: Phaser.GameObjects.Graphics
  private picked: number | null = null
  private solved = false

  constructor() { super('mosaic') }

  create() {
    const { width } = this.scale
    this.tiles = []
    this.picked = null
    this.solved = false
    // A shuffle with no piece already home.
    do this.order = Phaser.Utils.Array.Shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8])
    while (this.order.some((piece, slot) => piece === slot))

    this.add.rectangle(0, 0, width, 360, 0x1f120c, 0.96).setOrigin(0)
    label(this, width / 2, 28, t('mosaicTitle'), 20, '#ffe9a8')
    const help = label(this, width / 2, 52, t('mosaicHelp'), 12)
    const left = width / 2 - SIZE * 1.5, top = 76
    for (let slot = 0; slot < 9; slot++) {
      const tile = this.add.image(left + (slot % 3) * SIZE, top + Math.floor(slot / 3) * SIZE, 'mosaic', this.order[slot])
        .setOrigin(0).setInteractive({ useHandCursor: true })
      tile.on('pointerup', () => this.pick(slot, help))
      this.tiles.push(tile)
    }
    this.marks = this.add.graphics()
    this.add.image(left - 90, 140, 'mosaic', '__BASE').setDisplaySize(96, 96)
    this.time.delayedCall(SKIP_AFTER * 1000, () => {
      if (!this.solved) button(this, left + SIZE * 3 + 70, 300, t('skip'), () => this.finish(help), 100)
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
      tile.setFrame(this.order[slot])
      const home = this.order[slot] === slot
      const selected = this.picked === slot
      this.marks.lineStyle(selected ? 4 : 2, selected ? 0x8ff5ff : home && !this.solved ? 0x7ee07e : 0x1f120c)
      if (!this.solved) this.marks.strokeRect(tile.x + 1, tile.y + 1, SIZE - 2, SIZE - 2)
    })
  }

  private finish(help: Phaser.GameObjects.Text) {
    if (this.solved) return
    this.solved = true
    this.order = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    this.draw()
    help.setText(t('mosaicDone'))
    audio.success('medium')
    this.time.delayedCall(1800, () => this.complete())
  }

  private complete() {
    const { width } = this.scale
    const progress = (this.scene.get('level') as LevelScene).progress
    progress.completed = true
    saveProgress(progress)
    audio.success('full')
    this.add.rectangle(0, 0, width, 360, 0x1f120c).setOrigin(0).setInteractive()
    label(this, width / 2, 52, t('complete'), 28, '#ffe9a8')
    this.add.image(width / 2, 130, 'keepsake-box').setScale(3)
    label(this, width / 2, 192, t('keepsake'), 13)
    const got = (ids: { id: string }[]) => ids.filter(i => progress.collected.includes(i.id)).length
    label(this, width / 2, 220, `${t('postcards')} ${got(level.postcards)}/3     ${t('tags')} ${got(level.tags)}/3`, 13)
    const leave = (replay: boolean) => {
      this.scene.stop('level')
      this.scene.stop('hud')
      if (replay) { this.scene.start('level'); this.scene.launch('hud') }
      else this.scene.start('title')
    }
    button(this, width / 2 - 90, 290, t('playAgain'), () => leave(true), 160)
    button(this, width / 2 + 90, 290, t('toTitle'), () => leave(false), 160)
  }
}
