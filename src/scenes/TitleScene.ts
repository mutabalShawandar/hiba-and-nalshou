import Phaser from 'phaser'
import { audio } from '../game/audio'
import { controls } from '../game/input'
import { LevelId } from '../game/level'
import { inProgress, loadProgress, markStorySeen, newProgress, saveProgress } from '../game/save'
import { button, label, t } from '../game/text'

export class TitleScene extends Phaser.Scene {
  /** The level Enter starts: the one in progress, otherwise the next one to play. */
  private suggested: LevelId = 'tutorial'
  private leaving = false

  constructor() { super('title') }

  create() {
    const { width } = this.scale
    audio.stopMusic()
    controls.clear()
    this.leaving = false
    this.cameras.main.fadeIn(500, 18, 10, 14)
    this.add.image(0, 0, 'ev-sky').setOrigin(0, 0)
    this.add.image(width / 2, -20, 'ev-city').setOrigin(0.5, 0)
    this.add.tileSprite(0, 304, width, 56, 'tile-rooftop-ledge').setOrigin(0).setTint(0xb8aedc)
    for (const x of [-258, 258]) {
      this.add.image(width / 2 + x, 285, 'glow').setScale(1.8).setBlendMode(Phaser.BlendModes.ADD)
      this.add.image(width / 2 + x, 305, 'lantern-on').setOrigin(0.5, 1)
    }
    this.add.sprite(width / 2 - 190, 305, 'hiba').setOrigin(0.5, 1).setScale(2).play('hiba-idle')
    this.add.sprite(width / 2 + 190, 305, 'nalshou').setOrigin(0.5, 1).setScale(2).setFlipX(true).play('nalshou-idle')

    label(this, width / 2, 52, t('title'), 38, '#ffe9a8')
    label(this, width / 2, 88, t('subtitle'), 13)

    const tutorial = loadProgress('tutorial'), chapter = loadProgress('damascus'), second = loadProgress('petra')
    const tutorialDone = !!tutorial?.completed, started = inProgress(chapter)
    const petraStarted = inProgress(second)
    this.suggested = petraStarted || chapter?.completed ? 'petra' : started || tutorialDone ? 'damascus' : 'tutorial'

    const tutorialText = t(tutorialDone ? 'replayTutorial' : inProgress(tutorial) ? 'continueTutorial' : 'startTutorial')
    const chapterText = t(started ? 'continueChapter' : chapter?.completed ? 'replayChapter' : tutorialDone ? 'startChapter' : 'skipToChapter')
    // The suggested level is listed first.
    const petraText = t(petraStarted ? 'continuePetra' : second?.completed ? 'replayPetra' : 'startPetra')
    const order: [LevelId, string][] = [['tutorial', tutorialText], ['damascus', chapterText]]
    if (chapter?.completed || petraStarted) order.push(['petra', petraText])
    const first = order.findIndex(([id]) => id === this.suggested)
    order.unshift(...order.splice(first, 1))
    order.forEach(([id, text], i) => {
      const b = button(this, width / 2, 130 + i * 40, text, () => this.play(id), 250)
      if (i === 0) (b.list[0] as Phaser.GameObjects.Rectangle).setStrokeStyle(3, 0xffe9a8)
    })

    if (tutorial || chapter) {
      let confirmed = false
      const erase = button(this, width / 2, 262, t('newJourney'), () => {
        if (!confirmed) {
          confirmed = true
          ;(erase.getData('caption') as Phaser.GameObjects.Text).setText(t('confirmNew'))
          return
        }
        saveProgress('tutorial', newProgress())
        saveProgress('damascus', newProgress())
        saveProgress('petra', newProgress())
        markStorySeen(false)
        // A new journey opens with the story again.
        this.leave(() => this.scene.start('story', { next: 'tutorial' }))
      }, 250)
    }
    if (!this.sys.game.device.input.touch) label(this, width / 2, 344, t('titleHelp'), 10)
  }

  private play(id: LevelId) {
    this.leave(() => {
      this.scene.start('level', { id })
      this.scene.launch('hud')
    })
  }

  private leave(then: () => void) {
    if (this.leaving) return
    this.leaving = true
    this.cameras.main.fadeOut(350, 18, 10, 14)
    this.cameras.main.once('camerafadeoutcomplete', then)
  }

  update() {
    // Enter starts or resumes from the keyboard.
    if (controls.pressed('interact')) this.play(this.suggested)
  }
}
