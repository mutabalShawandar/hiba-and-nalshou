import Phaser from 'phaser'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { GRAVITY } from './game/actor'
import { audio } from './game/audio'
import { controls } from './game/input'
import { installTuning } from './game/tuning'
import { BootScene } from './scenes/BootScene'
import { TitleScene } from './scenes/TitleScene'
import { LevelScene } from './scenes/LevelScene'
import { HudScene } from './scenes/HudScene'
import { MosaicScene } from './scenes/MosaicScene'
import { StoryScene } from './scenes/StoryScene'
import { TombScene } from './scenes/TombScene'

// Height is always 360; wider screens show more scenery.
const widthFor = () => {
  const box = document.getElementById('game')!
  return Math.round(Phaser.Math.Clamp(360 * (box.clientWidth / Math.max(1, box.clientHeight)), 640, 840))
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1a1210',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: widthFor(), height: 360 },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: GRAVITY } } },
  scene: [BootScene, TitleScene, StoryScene, LevelScene, HudScene, MosaicScene, TombScene],
})

installTuning()
audio.attach(game)
game.events.on(Phaser.Core.Events.PRE_STEP, () => controls.step())

window.addEventListener('resize', () => {
  const width = widthFor()
  if (width !== game.scale.width) game.scale.setGameSize(width, 360)
})

const pauseIfPlaying = () => {
  if (game.scene.isActive('level')) (game.scene.getScene('hud') as HudScene).openPause()
}
// Interruptions pause the game and save progress.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { controls.clear(); pauseIfPlaying() }
})

if (Capacitor.isNativePlatform()) {
  void App.addListener('backButton', () => {
    if (game.scene.isActive('title')) void App.exitApp()
    else controls.tap('pause')
  })
}

if (import.meta.env.DEV) {
  void import('./dev/playtest').then(m => m.install(game))
}
