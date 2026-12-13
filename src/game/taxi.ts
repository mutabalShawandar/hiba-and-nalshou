import Phaser from 'phaser'
import type { Actor } from './actor'
import { TILE } from './level'
import { lines, t } from './text'

type Phase = 'idle' | 'enter' | 'rev' | 'charge' | 'skid' | 'stunned' | 'overshoot' | 'reposition' | 'sorry' | 'gone'
const px = (tile: number) => tile * TILE
/** Charge speeds for each of the three rounds, and how long the engine revs first. */
const ROUNDS = [{ speed: 330, rev: 1.2 }, { speed: 390, rev: 0.95 }, { speed: 450, rev: 0.75 }]
const CAR_HEIGHT = 46
export const TAXI_HITS = ROUNDS.length

export interface TaxiHooks {
  hiba: Actor
  dog: Actor
  leader: () => Actor
  floor: (x: number) => number
  say: (speaker: string, text: string[], done?: () => void) => void
  toast: (text: string) => void
  puff: (x: number, y: number, colour?: number, spread?: number) => void
  shake: () => void
  /** The player was run over: back to the lantern. */
  fail: () => void
  done: () => void
}

/**
 * The night taxi, a three-round boss fight on the last stretch of road. The reckless driver revs, then
 * charges along the road. Jump over it to dodge, or stand as Nalshou and bark as it comes: the bark
 * makes it skid and spin out. Three skids and the driver gives up.
 */
export class Taxi {
  phase: Phase = 'idle'
  /** Successful barks so far. */
  hits = 0
  car!: Phaser.GameObjects.Image
  private lights!: Phaser.GameObjects.Image
  private speed = 0
  dir: 1 | -1 = 1
  private timer = 0
  private dust = 0
  private told = false

  constructor(private scene: Phaser.Scene, private def: { trigger: number; left: number; right: number }, private h: TaxiHooks) {}

  get active() { return this.phase !== 'idle' && this.phase !== 'gone' }
  get left() { return px(this.def.left) }
  get right() { return px(this.def.right) }
  private get round() { return ROUNDS[Math.min(this.hits, ROUNDS.length - 1)] }
  /** How far ahead of the bumper the leader is, along the direction of travel. */
  private gap() { return (this.h.leader().x - this.car.x) * this.dir }
  /** Whether Nalshou's bark can stop the charge. */
  get stoppable() { return this.phase === 'charge' && this.gap() > 10 && this.gap() < 380 }

  start() {
    if (this.phase !== 'idle') return
    const leader = this.h.leader()
    // The taxi roars in from whichever end of the road is farther away.
    const fromRight = leader.x < (this.left + this.right) / 2
    this.dir = fromRight ? -1 : 1
    const x = leader.x + (fromRight ? 760 : -760)
    this.car = this.scene.add.image(x, this.h.floor(x), 'pt-taxi').setOrigin(0.5, 1).setDepth(3).setFlipX(this.dir > 0)
    this.lights = this.scene.add.image(x, this.h.floor(x) - 16, 'glow').setBlendMode(Phaser.BlendModes.ADD)
      .setScale(2.4, 1.4).setTint(0xfff3b0).setAlpha(0.85).setDepth(7)
    this.phase = 'enter'
    this.speed = 260
    this.h.toast(t('taxiShout'))
  }

  /** Nalshou barks: if the taxi is charging at him, it brakes hard. */
  bark() {
    if (!this.stoppable) return false
    this.phase = 'skid'
    this.timer = 0
    this.hits++
    this.h.shake()
    this.h.toast(t('taxiHit', { count: String(this.hits), total: String(TAXI_HITS) }))
    return true
  }

  reset() {
    this.car?.destroy()
    this.lights?.destroy()
    this.phase = this.phase === 'gone' ? 'gone' : 'idle'
    this.speed = 0
    this.hits = 0
    this.told = false
  }

  /** Marks a finished fight when the level is loaded again. */
  finished() { this.phase = 'gone' }

  private face(dir: 1 | -1) { this.dir = dir; this.car.setFlipX(dir > 0) }

  update(dt: number) {
    if (!this.active) return
    const leader = this.h.leader()
    const car = this.car

    if (this.phase === 'enter') {
      car.x += this.dir * this.speed * dt
      if (Math.abs(leader.x - car.x) < 330) this.rev()
    } else if (this.phase === 'rev') {
      // The engine roars and the headlights flare while it waits for a clear run.
      this.timer -= dt
      car.x += Math.sin(this.timer * 60) * 0.5
      this.face(leader.x > car.x ? 1 : -1)
      if (this.timer <= 0) { this.phase = 'charge'; this.speed = 80 }
    } else if (this.phase === 'charge') {
      this.speed = Math.min(this.round.speed, this.speed + 420 * dt)
      car.x += this.dir * this.speed * dt
      const dx = (leader.x - car.x) * this.dir
      // A hit needs feet below the roof: jumping over the taxi is a dodge.
      if (dx < 46 && dx > -34 && leader.y > car.y - CAR_HEIGHT) {
        this.h.fail()
        return
      }
      // Once it is past the leader, it overshoots, brakes and turns round.
      if (dx < -120) { this.phase = 'overshoot'; this.timer = 0 }
    } else if (this.phase === 'overshoot') {
      this.speed = Math.max(0, this.speed - 560 * dt)
      car.x += this.dir * this.speed * dt
      this.exhaust(dt, 0.07)
      if (this.speed <= 0) { this.phase = 'reposition'; this.timer = 0 }
    } else if (this.phase === 'skid') {
      this.timer += dt
      this.speed = Math.max(0, this.speed - 640 * dt)
      car.x += this.dir * this.speed * dt
      car.setAngle(-8 * this.dir * Math.sin(Math.min(1, this.timer * 2) * Math.PI))
      this.exhaust(dt, 0.05)
      if (this.speed <= 0) {
        car.setAngle(0)
        this.h.puff(car.x, car.y - 40, 0xe8e8e8, 26)
        if (this.hits >= TAXI_HITS) {
          this.phase = 'sorry'
          this.h.say(t('driver'), lines('taxiSorry'), () => this.leave())
        } else { this.phase = 'stunned'; this.timer = 1.2 }
      }
    } else if (this.phase === 'stunned') {
      // Dazed: steam rises while the driver gathers himself.
      this.timer -= dt
      this.exhaust(dt, 0.18, 0xe8e8e8)
      if (this.timer <= 0) { this.phase = 'reposition'; this.timer = 0 }
    } else if (this.phase === 'reposition') {
      // Drive to a spot well clear of the leader, on the side with more road.
      this.timer += dt
      const side = leader.x - this.left > this.right - leader.x ? -1 : 1
      const target = Phaser.Math.Clamp(leader.x + side * 340, this.left - 200, this.right + 200)
      const gap = target - car.x
      this.face(Math.sign(gap) > 0 ? 1 : -1)
      car.x += Math.sign(gap) * Math.min(Math.abs(gap), 300 * dt)
      this.exhaust(dt, 0.12)
      if (Math.abs(gap) < 6 || this.timer > 3.5) this.rev()
    }

    car.y = this.h.floor(car.x)
    this.lights?.setPosition(car.x + this.dir * 64, car.y - 16)
    this.lights?.setAlpha(this.phase === 'rev' ? 1 : 0.8 + Math.sin(this.scene.time.now / 80) * 0.1)
    if (this.phase === 'rev') this.lights?.setScale(2.8 + Math.sin(this.timer * 24) * 0.4, 1.6)
    else this.lights?.setScale(2.4, 1.4)
  }

  private rev() {
    this.phase = 'rev'
    this.timer = this.round.rev
    this.face(this.h.leader().x > this.car.x ? 1 : -1)
    this.h.shake()
    if (!this.told) {
      this.told = true
      this.h.toast(t('taxiAdvice'))
    }
  }

  private exhaust(dt: number, every: number, colour = 0xd8c4a0) {
    this.dust -= dt
    if (this.dust <= 0) { this.dust = every; this.h.puff(this.car.x - this.dir * 44, this.car.y - 4, colour, 14) }
  }

  private leave() {
    // The driver backs away, embarrassed, and the road is quiet again.
    this.phase = 'gone'
    this.scene.tweens.add({
      targets: [this.car, this.lights], x: `-=${this.dir * 900}`, alpha: 0, duration: 2600, ease: 'Sine.easeIn',
      onComplete: () => { this.car.destroy(); this.lights.destroy() },
    })
    this.h.hiba.busy = 0
    this.h.done()
  }
}
