// A "reel" is one cinematic: an ordered set of captioned shots, the function that
// stages each shot, and its music. StoryScene plays whichever reel it is handed.
import Phaser from 'phaser'
import { drawRoad, ROAD_SHOTS } from './interludeShots'
import { drawShot, SHOTS } from './storyShots'
import { Key } from './text'

export type ReelId = 'opening' | 'road'

export interface Reel {
  /** One caption key per shot, in order. */
  shots: readonly Key[]
  /** Stages shot `index` from scratch. */
  draw: (scene: Phaser.Scene, index: number) => void
  music: 'music' | 'storyMusic'
  /** The opening marks itself seen so it never replays on launch; interludes do not. */
  marksSeen?: boolean
}

export const REELS: Record<ReelId, Reel> = {
  opening: { shots: SHOTS, draw: drawShot, music: 'storyMusic', marksSeen: true },
  road: { shots: ROAD_SHOTS, draw: drawRoad, music: 'storyMusic' },
}
