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
  private noise?: AudioBuffer

  attach(game: Phaser.Game) {
    this.game = game
    game.events.on(Phaser.Core.Events.STEP, (_: number, delta: number) => this.update(delta / 1000))
  }

  /** Loops a track, replacing a different one; the same track carries on uninterrupted. */
  startMusic(key: 'music' | 'storyMusic' = 'music') {
    if (this.music && this.music.key !== key) this.stopMusic()
    if (!this.music) {
      this.music = this.game.sound.add(key, { loop: true, volume: 0 }) as Voice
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

  // ---------- synthesised effects and evening ambience ----------

  /** A burst of filtered noise or a tone, made on the spot so it needs no sound file. */
  private synth(kind: 'noise' | OscillatorType, frequency: number, seconds: number, volume: number, to = frequency, delay = 0) {
    const context = (this.game.sound as Phaser.Sound.WebAudioSoundManager).context
    if (!settings.sound || !context || context.state !== 'running') return
    const at = context.currentTime + delay
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.03, seconds / 4))
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    gain.connect(context.destination)
    if (kind === 'noise') {
      if (!this.noise) {
        this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
        const data = this.noise.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      const source = context.createBufferSource(), filter = context.createBiquadFilter()
      source.buffer = this.noise
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(frequency, at)
      filter.frequency.exponentialRampToValueAtTime(to, at + seconds)
      source.connect(filter).connect(gain)
      source.start(at)
      source.stop(at + seconds)
    } else {
      const source = context.createOscillator()
      source.type = kind
      source.frequency.setValueAtTime(frequency, at)
      source.frequency.exponentialRampToValueAtTime(to, at + seconds)
      source.connect(gain)
      source.start(at)
      source.stop(at + seconds)
    }
  }

  land(volume = 0.12) { this.synth('noise', 320, 0.12, volume, 140) }
  splash() { this.synth('noise', 1400, 0.55, 0.3, 280) }
  crack() { this.synth('square', 180, 0.09, 0.08, 70); this.synth('noise', 900, 0.2, 0.18, 300, 0.05) }
  rumble(volume: number) { this.synth('noise', 120, 0.5, volume, 90) }
  chirp(volume: number) { this.synth('sine', 2900, 0.09, volume, 2500); this.synth('sine', 3100, 0.09, volume, 2600, 0.14) }
  thump() { this.synth('triangle', 150, 0.22, 0.3, 55) }
  cricket(volume: number) { for (let i = 0; i < 4; i++) this.synth('sine', 4300, 0.035, volume, 4200, i * 0.055) }
  water(volume: number) { this.synth('noise', 600 + Math.random() * 500, 0.9, volume, 400) }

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
