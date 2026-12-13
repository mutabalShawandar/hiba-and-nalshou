import Phaser from 'phaser'
import en from '../i18n/en.json'

export type Key = keyof typeof en

export function t(key: Key, vars: Record<string, string> = {}): string {
  const value = en[key]
  const text = Array.isArray(value) ? value.join(' ') : value
  return text.replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? name)
}

export function lines(key: Key): string[] {
  const value = en[key]
  return Array.isArray(value) ? value : [value]
}

export function label(
  scene: Phaser.Scene, x: number, y: number, text: string, size = 14, color = '#fff2d2',
): Phaser.GameObjects.Text {
  return scene.add.text(Math.round(x), Math.round(y), text, {
    fontFamily: 'monospace', fontSize: `${size}px`, fontStyle: 'bold', color,
    stroke: '#2a1710', strokeThickness: 3, align: 'center',
  }).setOrigin(0.5)
}

export function button(
  scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, width = 220,
): Phaser.GameObjects.Container {
  const box = scene.add.rectangle(0, 0, width, 30, 0x5a3420).setStrokeStyle(2, 0xe0a93c)
  const caption = label(scene, 0, 0, text, 13)
  box.setInteractive({ useHandCursor: true })
    .on('pointerover', () => box.setFillStyle(0x7a4a2c))
    .on('pointerout', () => box.setFillStyle(0x5a3420))
    .on('pointerup', onTap)
  const container = scene.add.container(Math.round(x), Math.round(y), [box, caption])
  container.setData('caption', caption)
  return container
}
