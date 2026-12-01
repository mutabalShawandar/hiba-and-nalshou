import Phaser from 'phaser'
import type { Actor } from './actor'
import { audio } from './audio'
import { LevelDef, TILE } from './level'

const px = (tiles: number) => tiles * TILE
const THICK = 12
const SHAKE = 0.6
const GONE = 2.6

/** A one-way platform that moves or crumbles. It has no physics body: riders are placed on it each step. */
export class Platform {
  readonly rect: Phaser.Geom.Rectangle
  readonly view: Phaser.GameObjects.Container
  solid = true
  /** Seconds since a crumbling platform was first stepped on; negative while untouched. */
  broken = -1

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, look: string, readonly crumbles: boolean,
    private path?: { dx: number; dy: number; period: number; phase: number }) {
    this.rect = new Phaser.Geom.Rectangle(px(x), px(y), px(w), THICK)
    const art = scene.add.tileSprite(0, 0, px(w), THICK, `tile-${look}`).setOrigin(0)
    const edge = scene.add.rectangle(0, 0, px(w), 3, crumbles ? 0xc98a52 : 0xe0a93c).setOrigin(0)
    const frame = scene.add.rectangle(0, 0, px(w), THICK).setOrigin(0).setStrokeStyle(1, 0x24140c)
    const parts: Phaser.GameObjects.GameObject[] = [art, edge, frame]
    if (crumbles) {
      for (let i = 14; i < px(w) - 6; i += 19) {
        parts.push(scene.add.line(0, 0, i, 2, i + 5, THICK - 1, 0x24140c).setOrigin(0))
      }
    }
    this.view = scene.add.container(this.rect.x, this.rect.y, parts).setDepth(2)
    this.home = { x: this.rect.x, y: this.rect.y }
  }

  private home: { x: number; y: number }

  /** Moves the platform to its place at `time` and carries anyone standing on it. */
  step(time: number, dt: number, riders: Actor[], leader: Actor) {
    const oldX = this.rect.x, oldY = this.rect.y
    if (this.path) {
      const { dx, dy, period, phase } = this.path
      // Eased, with a short rest at each end so there is a clear moment to step on or off.
      const wave = 0.5 - 0.5 * Math.cos((time / period + phase) * Math.PI * 2)
      const k = Phaser.Math.Clamp(wave * 1.3 - 0.15, 0, 1)
      this.rect.x = this.home.x + px(dx) * k
      this.rect.y = this.home.y + px(dy) * k
    }
    if (this.broken >= 0) {
      this.broken += dt
      if (this.solid && this.broken > SHAKE) {
        this.solid = false
        audio.crack()
      }
      if (this.broken > SHAKE + GONE) this.restore()
    }
    if (this.solid) {
      for (const actor of riders) {
        const b = actor.body
        if (!b.enable || actor.hanging || b.velocity.y < 0) continue
        if (b.right <= oldX + 1 || b.x >= oldX + this.rect.width - 1) continue
        const bottom = b.position.y + b.height, before = b.prev.y + b.height
        if (before > oldY + 5 || bottom < this.rect.y - 3) continue
        b.position.x += this.rect.x - oldX
        b.position.y = this.rect.y - b.height
        b.velocity.y = 0
        b.blocked.down = true
        if (this.crumbles && this.broken < 0 && actor === leader) {
          this.broken = 0
          audio.land(0.2)
        }
      }
    }
    const falling = this.crumbles && !this.solid
    const shake = this.broken >= 0 && this.solid ? Math.sin(this.broken * 70) * 1.6 : 0
    const drop = falling ? (this.broken - SHAKE) ** 2 * 420 : 0
    this.view.setPosition(Math.round(this.rect.x + shake), Math.round(this.rect.y + drop))
    this.view.setAlpha(falling ? Math.max(0, 1 - (this.broken - SHAKE) * 1.6) : 1)
  }

  restore() {
    this.broken = -1
    this.solid = true
  }
}

interface Barrel { image: Phaser.GameObjects.Image; end: number; speed: number }
interface Swift { sprite: Phaser.GameObjects.Sprite; end: number; speed: number; y: number; age: number; scared: boolean }

/** Rolling barrels and swooping swifts. Only the character being played can be hit. */
export class Hazards {
  barrels: Barrel[] = []
  swifts: Swift[] = []
  private timers = new Map<object, number>()
  private calm = 0
  private rumble = 0

  constructor(private scene: Phaser.Scene, private def: LevelDef) {}

  step(dt: number, leader: Actor, floorAt: (tile: number) => number, onBarrel: () => void) {
    this.calm -= dt
    const tile = leader.x / TILE
    for (const r of this.def.rollers) {
      // Barrels come while the leader is in, or just short of, the lane.
      const near = tile > r.to - 3 && tile < r.from + 1
      const wait = (this.timers.get(r) ?? 0.8) - dt
      if (!near) this.timers.set(r, 0.8)
      else if (wait > 0) this.timers.set(r, wait)
      else {
        // Alternate the gaps a little so the rhythm has to be watched.
        this.timers.set(r, r.every * (Math.random() < 0.35 ? 0.75 : 1))
        // Never spawn on top of the player.
        if (px(r.from) - leader.x > 110) {
          const image = this.scene.add.image(px(r.from), floorAt(r.from - 0.5) - 15, 'barrel').setDepth(4)
          this.barrels.push({ image, end: px(r.to), speed: r.speed })
        }
      }
    }
    for (const s of this.def.swoops) {
      const near = tile > s.to - 5 && tile < s.from
      const wait = (this.timers.get(s) ?? 0.5) - dt
      if (!near || this.calm > 0) this.timers.set(s, 0.5)
      else if (wait > 0) this.timers.set(s, wait)
      else {
        this.timers.set(s, s.every)
        if (px(s.from) - leader.x > 100) {
          const sprite = this.scene.add.sprite(px(s.from), px(s.y), 'swift').setDepth(7).setScale(1.5).play('swift-fly')
          this.swifts.push({ sprite, end: px(s.to), speed: s.speed, y: px(s.y), age: 0, scared: false })
          audio.chirp(0.07)
        }
      }
    }

    const body = leader.body
    this.rumble -= dt
    this.barrels = this.barrels.filter(b => {
      b.image.x -= b.speed * dt
      b.image.rotation -= (b.speed * dt) / 15
      const distance = Math.abs(b.image.x - leader.x)
      if (distance < 260 && this.rumble <= 0) { this.rumble = 0.4; audio.rumble(0.22 * (1 - distance / 260)) }
      const hit = Phaser.Geom.Intersects.CircleToRectangle(
        new Phaser.Geom.Circle(b.image.x, b.image.y, 11), new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height))
      if (hit && body.enable) { onBarrel(); return false }
      if (b.image.x > b.end) return true
      this.scene.tweens.add({ targets: b.image, alpha: 0, duration: 250, onComplete: () => b.image.destroy() })
      return false
    })

    this.swifts = this.swifts.filter(s => {
      s.age += dt
      if (s.scared) { s.sprite.y -= 220 * dt; s.sprite.x -= 80 * dt }
      else {
        s.sprite.x -= s.speed * dt
        // A dipping flight path: sometimes jump over it, sometimes wait underneath.
        s.sprite.y = s.y + Math.sin(s.age * 3.4) * 26
        if (body.enable && leader.stunned <= 0 && Math.abs(s.sprite.x - body.center.x) < body.halfWidth + 10
          && s.sprite.y > body.y - 6 && s.sprite.y < body.bottom + 4) {
          leader.hanging = null
          body.setAllowGravity(true)
          body.setVelocity(-190, -170)
          leader.stunned = 0.35
          s.scared = true
          audio.thump()
          this.scene.cameras.main.shake(120, 0.006)
        }
      }
      if (s.sprite.x > s.end && s.sprite.y > -20) return true
      s.sprite.destroy()
      return false
    })
  }

  /** A bark sends nearby swifts away and keeps them off for a while. */
  scare(x: number) {
    const near = this.swifts.filter(s => Math.abs(s.sprite.x - x) < 260)
    const swoopNear = this.def.swoops.some(s => x > px(s.to - 5) && x < px(s.from))
    if (!near.length && !swoopNear) return false
    near.forEach(s => s.scared = true)
    this.calm = 5
    return true
  }

  clear() {
    this.barrels.forEach(b => b.image.destroy())
    this.swifts.forEach(s => s.sprite.destroy())
    this.barrels = []
    this.swifts = []
    this.timers.clear()
    this.calm = 0
  }
}
