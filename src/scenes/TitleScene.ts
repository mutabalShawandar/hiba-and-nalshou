import Phaser from 'phaser'
import { audio } from '../game/audio'
import { controls } from '../game/input'
import { loadProgress, newProgress, saveProgress } from '../game/save'
import { button, label, t } from '../game/text'

export class TitleScene extends Phaser.Scene {
  constructor() { super('title') }

  create() {
    const { width } = this.scale
    audio.stopMusic()
    controls.clear()
    this.add.image(width / 2, 0, 'bg-sky').setOrigin(0.5, 0)
    this.add.image(width / 2, -20, 'bg-city').setOrigin(0.5, 0)
    this.add.tileSprite(0, 304, width, 56, 'tile-rooftop-ledge').setOrigin(0)
    this.add.sprite(width / 2 - 190, 305, 'hiba').setOrigin(0.5, 1).setScale(2).play('hiba-idle')
    this.add.sprite(width / 2 + 190, 305, 'nalshou').setOrigin(0.5, 1).setScale(2).setFlipX(true).play('nalshou-idle')

    label(this, width / 2, 56, t('title'), 38, '#ffe9a8')
    label(this, width / 2, 92, t('subtitle'), 15)

    const saved = loadProgress()
    const canContinue = !!saved && !saved.completed && (saved.checkpoint >= 0 || saved.collected.length > 0)
    const play = () => { this.scene.start('level'); this.scene.launch('hud') }
    let confirmed = !canContinue
    if (canContinue) button(this, width / 2, 150, t('continue'), play)
    const fresh = button(this, width / 2, canContinue ? 190 : 170, t('newJourney'), () => {
      if (!confirmed) {
        confirmed = true
        ;(fresh.getData('caption') as Phaser.GameObjects.Text).setText(t('confirmNew'))
        return
      }
      saveProgress(newProgress())
      play()
    }, 260)
    if (!this.sys.game.device.input.touch) label(this, width / 2, 340, t('titleHelp'), 10)
  }

  update() {
    // Enter starts or resumes from the keyboard.
    if (controls.pressed('interact')) {
      if (!loadProgress() || loadProgress()?.completed) saveProgress(newProgress())
      this.scene.start('level')
      this.scene.launch('hud')
    }
  }
}
