import Phaser from 'phaser'
import type { Actor } from './actor'
import { TILE } from './level'
import { lines, t } from './text'

type Phase = 'idle' | 'chase' | 'rev' | 'lunge' | 'skid' | 'sorry' | 'gone'
const px = (tile: number) => tile * TILE

export interface TaxiHooks {
  hiba: Actor
  dog: Actor
  leader: () => Actor
  floor: (x: number) => number
  swapToDog: () => void
  hold: (on: boolean) => void
  say: (speaker: string, text: string[], done?: () => void) => void
  toast: (text: string) => void
  puff: (x: number, y: number, colour?: number, spread?: number) => void
  shake: () => void
  /** The player failed: back to the lantern. */
  fail: () => void
  done: () => void
}

/**
 * The night taxi. Its driver is reckless: he chases the pair along the road, Hiba stumbles, and only
 * Nalshou's bark makes him brake in time.
 */
export class Taxi {
  phase: Phase = 'idle'
  private car!: Phaser.GameObjects.Image
  private lights!: Phaser.GameObjects.Image
  private speed = 0
  private timer = 0
  private dust = 0

  constructor(private scene: Phaser.Scene, private def: { trigger: number; trip: number; from: number }, private h: TaxiHooks) {}

  get active() { return this.phase !== 'idle' && this.phase !== 'gone' }
  /** Whether Nalshou's bark can still stop it. */
  get stoppable() { return this.phase === 'rev' || this.phase === 'lunge' }

  start() {
    if (this.phase !== 'idle') return
    this.phase = 'chase'
    this.speed = 150
    const x = px(this.def.from)
    this.car = this.scene.add.image(x, this.h.floor(x), 'pt-taxi').setOrigin(0.5, 1).setFlipX(true).setDepth(3)
    this.lights = this.scene.add.image(x + 64, this.h.floor(x) - 16, 'glow').setBlendMode(Phaser.BlendModes.ADD)
      .setScale(2.4, 1.4).setTint(0xfff3b0).setAlpha(0.85).setDepth(7)
    this.h.toast(t('taxiShout'))
  }

  /** Nalshou barks: if the taxi is bearing down, it brakes. */
  bark() {
    if (!this.stoppable) return false
    this.phase = 'skid'
    this.timer = 0
    this.h.shake()
    return true
  }

  reset() {
    this.car?.destroy()
    this.lights?.destroy()
    this.phase = this.phase === 'gone' ? 'gone' : 'idle'
    this.speed = 0
    this.h.hiba.clearTint()
  }

  /** Marks a finished chase when the level is loaded again. */
  finished() { this.phase = 'gone' }

  update(dt: number) {
    if (!this.active) return
    const hiba = this.h.hiba
    const car = this.car

    if (this.phase === 'chase') {
      this.speed = Math.min(250, this.speed + 38 * dt)
      car.x += this.speed * dt
      if (hiba.x - car.x < 300 || hiba.x > px(this.def.trip)) this.trip()
    } else if (this.phase === 'rev') {
      // The engine roars while it waits for the road to clear.
      this.timer -= dt
      car.x += Math.sin(this.timer * 60) * 0.5
      if (this.timer <= 0) { this.phase = 'lunge'; this.speed = 40 }
    } else if (this.phase === 'lunge') {
      this.speed += 440 * dt
      car.x += this.speed * dt
      if (car.x > hiba.x - 70) {
        this.phase = 'idle'
        this.h.fail()
        return
      }
    } else if (this.phase === 'skid') {
      this.timer += dt
      this.speed = Math.max(0, this.speed - 520 * dt)
      car.x += this.speed * dt
      car.setAngle(-6 * Math.sin(Math.min(1, this.timer * 2) * Math.PI))
      if (this.dust > 0) this.dust -= dt
      else { this.dust = 0.07; this.h.puff(car.x - 30, car.y - 4, 0xd8c4a0, 14) }
      if (this.speed <= 0) {
        this.phase = 'sorry'
        car.setAngle(0)
        this.h.puff(car.x + 34, car.y - 30, 0xe8e8e8, 22)
        hiba.clearTint()
        this.h.hold(false)
        this.h.say(t('driver'), lines('taxiSorry'), () => this.leave())
      }
    } else if (this.phase === 'sorry') {
      car.x = car.x
    }
    this.lights?.setPosition(car.x + 64, car.y - 16)
    this.lights?.setAlpha(0.8 + Math.sin(this.scene.time.now / 80) * 0.1)
    car.y = this.h.floor(car.x)
    if (this.phase === 'chase' || this.phase === 'lunge') {
      this.dust -= dt
      if (this.dust <= 0) { this.dust = 0.09; this.h.puff(car.x - 44, car.y - 4, 0xd8c4a0, 14) }
    }
  }

  private trip() {
    this.phase = 'rev'
    this.timer = 1.1
    const hiba = this.h.hiba
    if (this.h.leader() === hiba) this.h.swapToDog()
    this.h.hold(true)
    hiba.body.setVelocityX(0)
    hiba.setTint(0xffb8b0)
    hiba.perform('crouch', 30)
    this.h.puff(hiba.x, hiba.y - 10, 0xffd75a, 26)
    this.h.shake()
    this.h.toast(t('taxiTrip'))
  }

  private leave() {
    // The driver backs away, embarrassed, and the road is quiet again.
    this.phase = 'gone'
    this.scene.tweens.add({
      targets: [this.car, this.lights], x: '-=900', alpha: 0, duration: 2600, ease: 'Sine.easeIn',
      onComplete: () => { this.car.destroy(); this.lights.destroy() },
    })
    this.h.hiba.busy = 0
    this.h.hiba.play('hiba-idle', true)
    this.h.done()
  }
}
