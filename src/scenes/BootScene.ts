import Phaser from 'phaser'
import { preloadAll, prepareAll } from '../game/assets'
import { needsStory } from '../game/save'

export class BootScene extends Phaser.Scene {
  constructor() { super('boot') }

  preload() {
    const { width } = this.scale
    const bar = this.add.rectangle(width / 2 - 100, 180, 1, 10, 0xe0a93c).setOrigin(0, 0.5)
    this.load.on('progress', (p: number) => bar.setSize(200 * p, 10))
    preloadAll(this)
  }

  create() {
    prepareAll(this)
    // Development shortcuts such as ?autoplay start from the title.
    const shortcut = import.meta.env.DEV && /[?&](autoplay|mosaic|story)/.test(location.search)
    // The very first launch opens with the story, which leads into the tutorial.
    if (needsStory() && !shortcut) this.scene.start('story', { next: 'tutorial' })
    else this.scene.start('title')
  }
}
