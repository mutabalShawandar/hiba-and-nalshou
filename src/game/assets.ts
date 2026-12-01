import Phaser from 'phaser'
import manifest from '../../assets/damascus/manifest.json'

const images = import.meta.glob(
  '../../assets/damascus/{characters,tiles,props,backgrounds,minigame,ui}/*.png',
  { eager: true, query: '?url', import: 'default' },
) as Record<string, string>
const evening = import.meta.glob(
  '../../assets/damascus/evening/*.png', { eager: true, query: '?url', import: 'default' },
) as Record<string, string>
const audio = import.meta.glob(
  '../../assets/audio/*.{wav,mp3}', { eager: true, query: '?url', import: 'default' },
) as Record<string, string>

function url(table: Record<string, string>, path: string): string {
  const found = table[path]
  if (!found) throw new Error(`missing asset ${path}`)
  return found
}
const art = (file: string) => url(images, `../../assets/damascus/${file}`)

const art2 = (file: string) => url(evening, `../../assets/damascus/evening/${file}`)

export const SOUND_FILES = {
  music: 'damascus-music-loop.wav', sniff: 'dog-sniff.mp3', chime: 'victory-chime.mp3',
  storyMusic: 'story-under-the-stars.mp3',
  jump1: 'jump-1.wav', jump2: 'jump-2.wav', jump3: 'jump-3.wav',
  bark1: 'nalshou-bark-1.wav', bark2: 'nalshou-bark-2.wav', bark3: 'nalshou-bark-3.wav', bark4: 'nalshou-bark-4.wav',
}

export function preloadAll(scene: Phaser.Scene) {
  for (const [name, c] of Object.entries(manifest.characters)) {
    scene.load.spritesheet(name, art(c.file), { frameWidth: c.frameWidth, frameHeight: c.frameHeight })
  }
  for (const [name, p] of Object.entries(manifest.props)) scene.load.image(name, art(p.file))
  for (const [name, b] of Object.entries(manifest.backgrounds)) scene.load.image(`bg-${name}`, art(b.file))
  for (const name of ['sky', 'city', 'courtyard', 'souq']) scene.load.image(`ev-${name}`, art2(`${name}.png`))
  scene.load.image('barrel', art2('barrel.png'))
  scene.load.image('glow', art2('glow.png'))
  scene.load.spritesheet('swift', art2('swift.png'), { frameWidth: 22, frameHeight: 12 })
  scene.load.image('terrain', art(manifest.tileset.file))
  scene.load.image('mosaic', art(manifest.minigame.mosaic.file))
  scene.load.image('controls', art(manifest.uiSheet))
  for (const [key, file] of Object.entries(SOUND_FILES)) {
    scene.load.audio(key, url(audio, `../../assets/audio/${file}`))
  }
}

export function prepareAll(scene: Phaser.Scene) {
  for (const [name, c] of Object.entries(manifest.characters)) {
    for (const [animation, a] of Object.entries(c.animations)) {
      scene.anims.create({
        key: `${name}-${animation}`, frameRate: a.fps, repeat: a.loop ? -1 : 0,
        frames: scene.anims.generateFrameNumbers(name, { frames: a.frames }),
      })
    }
  }
  const terrain = scene.textures.get('terrain').getSourceImage() as HTMLImageElement
  for (const [name, r] of Object.entries(manifest.tiles)) {
    const canvas = scene.textures.createCanvas(`tile-${name}`, r.width, r.height)!
    canvas.context.drawImage(terrain, r.x, r.y, r.width, r.height, 0, 0, r.width, r.height)
    canvas.refresh()
  }
  const sheet = scene.textures.get('controls')
  for (const [name, r] of Object.entries(manifest.ui)) sheet.add(name, 0, r.x, r.y, r.width, r.height)
  const mosaic = scene.textures.get('mosaic')
  for (const grid of manifest.minigame.mosaic.grids) {
    const size = manifest.minigame.mosaic.size / grid
    for (let i = 0; i < grid * grid; i++) mosaic.add(`${grid}-${i}`, 0, (i % grid) * size, Math.floor(i / grid) * size, size, size)
  }
  scene.anims.create({ key: 'swift-fly', frames: scene.anims.generateFrameNumbers('swift', { frames: [0, 1] }), frameRate: 8, repeat: -1 })
}
