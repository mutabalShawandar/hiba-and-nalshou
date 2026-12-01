import Phaser from 'phaser'
import { settings } from './save'

type Voice = Phaser.Sound.WebAudioSound | Phaser.Sound.HTML5AudioSound

const MUSIC_VOLUME = 0.4
export type Success = 'small' | 'medium' | 'full'
const SUCCESS = {
  small: { seconds: 1, volume: 0.35 },
  medium: { seconds: 3, volume: 0.55 },
  full: { seconds: 11, volume: 0.7 },
}
const FADE = 0.35

/** Music, effects and the shared success chime. Times follow the game clock, so pausing is safe. */
class AudioDirector {
  private game!: Phaser.Game
  private music?: Voice
  private duck = 1
  private clips: { voice: Voice; left: number; volume: number }[] = []
  private sniffStart: number | null = null

  attach(game: Phaser.Game) {
    this.game = game
    game.events.on(Phaser.Core.Events.STEP, (_: number, delta: number) => this.update(delta / 1000))
  }

  startMusic() {
    if (!this.music) {
      this.music = this.game.sound.add('music', { loop: true, volume: 0 }) as Voice
      this.music.play()
    }
    this.duck = 1
    this.apply()
  }

  stopMusic() { this.music?.destroy(); this.music = undefined }

  apply() { this.music?.setVolume(settings.music ? MUSIC_VOLUME * this.duck : 0) }

  jump() { this.effect(`jump${Phaser.Math.Between(1, 3)}`, 0.35) }
  bark() { this.effect(`bark${Phaser.Math.Between(1, 4)}`, 0.8) }

  sniff() {
    if (!settings.sound) return
    this.sniffStart ??= this.firstSound('sniff')
    this.clip('sniff', 0.8, 1.3, this.sniffStart)
  }

  success(kind: Success) {
    // A new success sound replaces one that is still playing.
    this.clips.filter(c => c.voice.key === 'chime').forEach(c => c.voice.destroy())
    this.clips = this.clips.filter(c => c.voice.key !== 'chime')
    this.duck = kind === 'full' ? 0.25 : 1
    this.apply()
    if (settings.sound) this.clip('chime', SUCCESS[kind].volume, SUCCESS[kind].seconds, 0)
  }

  private effect(key: string, volume: number) {
    if (settings.sound) this.game.sound.play(key, { volume })
  }

  private clip(key: string, volume: number, seconds: number, seek: number) {
    const voice = this.game.sound.add(key) as Voice
    voice.play({ volume, seek })
    this.clips.push({ voice, left: seconds, volume })
  }

  private update(dt: number) {
    for (const c of this.clips) {
      c.left -= dt
      if (c.left < FADE) c.voice.setVolume(Math.max(0, c.volume * (c.left / FADE)))
    }
    this.clips = this.clips.filter(c => {
      if (c.left > 0) return true
      c.voice.destroy()
      return false
    })
  }

  /** Skips quiet lead-in so a short excerpt starts on the actual sniffing. */
  private firstSound(key: string): number {
    const buffer = this.game.cache.audio.get(key) as AudioBuffer | undefined
    if (!buffer?.getChannelData) return 0
    const data = buffer.getChannelData(0)
    const size = Math.floor(buffer.sampleRate / 50)
    const loudness: number[] = []
    for (let i = 0; i + size <= data.length; i += size) {
      let sum = 0
      for (let j = i; j < i + size; j++) sum += data[j] * data[j]
      loudness.push(Math.sqrt(sum / size))
    }
    const threshold = Math.max(...loudness) * 0.25
    const index = loudness.findIndex(v => v >= threshold)
    return Math.max(0, (index - 2) / 50)
  }
}

export const audio = new AudioDirector()
