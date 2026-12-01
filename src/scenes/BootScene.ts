import Phaser from 'phaser'
import { preloadAll, prepareAll } from '../game/assets'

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
    this.scene.start('title')
  }
}
