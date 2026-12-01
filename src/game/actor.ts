import Phaser from 'phaser'

export type Who = 'hiba' | 'nalshou'

export interface Intent { move: -1 | 0 | 1; down: boolean; jump: boolean; jumpHeld: boolean }
export const idleIntent = (): Intent => ({ move: 0, down: false, jump: false, jumpHeld: false })

export const GRAVITY = 1000
const COYOTE = 0.1
const BUFFER = 0.12

// Movement values from the design document (starting values to tune).
export const STATS = {
  hiba: { run: 150, sprint: 150, low: 55, accel: 1400, jump: 104, width: 18, height: 52, lowHeight: 30, frameW: 64, frameH: 80 },
  nalshou: { run: 190, sprint: 230, low: 80, accel: 900, jump: 70, width: 34, height: 30, lowHeight: 18, frameW: 64, frameH: 48 },
}

export interface World {
  /** Solid rectangles that block movement. */
  solids(): Phaser.Geom.Rectangle[]
  /** Solid rectangles whose edge can be grabbed. */
  grabbable(): Phaser.Geom.Rectangle[]
}

export class Actor extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body
  facing: 1 | -1 = 1
  low = false
  hanging: Phaser.Geom.Rectangle | null = null
  climbing = false
  pushing = false
  /** Seconds during which a one-off animation (bark, sniff, dig, focus) holds the actor still. */
  busy = 0
  private coyote = 0
  private buffer = 0
  private runTime = 0
  private grabWait = 0
  private hangTime = 0
  private cut = false

  constructor(scene: Phaser.Scene, readonly who: Who, x: number, y: number, private world: World, private onJump: () => void) {
    super(scene, x, y, who)
    scene.add.existing(this)
    scene.physics.add.existing(this)
    this.setOrigin(0.5, 1)
    this.shape(false)
    this.body.setMaxVelocityY(700)
    this.play(`${who}-idle`)
  }

  get stats() { return STATS[this.who] }
  get grounded() { return this.body.blocked.down || this.body.touching.down }

  private shape(low: boolean) {
    const s = this.stats, height = low ? s.lowHeight : s.height
    this.low = low
    this.body.setSize(s.width, height, false)
    this.body.setOffset((s.frameW - s.width) / 2, s.frameH - height)
  }

  private canStand() {
    const s = this.stats
    const area = new Phaser.Geom.Rectangle(this.x - s.width / 2 + 1, this.y - s.height, s.width - 2, s.height - 2)
    return !this.world.solids().some(r => Phaser.Geom.Intersects.RectangleToRectangle(area, r))
  }

  place(x: number, y: number) {
    this.hanging = null
    this.climbing = false
    this.busy = 0
    this.scene.tweens.killTweensOf(this)
    this.body.setAllowGravity(true)
    this.body.enable = true
    this.shape(false)
    this.body.reset(x, y)
  }

  perform(animation: string, seconds: number) {
    this.busy = seconds
    this.play(`${this.who}-${animation}`, true)
  }

  drive(intent: Intent, dt: number) {
    this.pushing = false
    this.grabWait -= dt
    if (this.climbing) return
    if (this.hanging) return this.hang(intent, dt)

    const s = this.stats
    const ground = this.grounded
    this.coyote = ground ? COYOTE : this.coyote - dt
    this.buffer = intent.jump ? BUFFER : this.buffer - dt

    if (this.busy > 0) {
      this.busy -= dt
      this.body.setVelocityX(0)
      return
    }

    if (intent.down && ground && !this.low) this.shape(true)
    else if (this.low && (!intent.down || !ground) && this.canStand()) this.shape(false)

    if (intent.move) this.facing = intent.move
    this.setFlipX(this.facing < 0)

    this.runTime = intent.move && !this.low ? this.runTime + (ground ? dt : 0) : 0
    const top = this.low ? s.low : this.runTime > 0.45 ? s.sprint : s.run
    const target = intent.move * top
    const step = (ground ? s.accel : s.accel * 0.8) * dt
    const vx = this.body.velocity.x
    this.body.setVelocityX(Math.abs(target - vx) <= step ? target : vx + Math.sign(target - vx) * step)

    if (this.buffer > 0 && this.coyote > 0 && !this.low) {
      this.body.setVelocityY(-Math.sqrt(2 * GRAVITY * (s.jump + 3)))
      this.buffer = this.coyote = 0
      this.cut = false
      this.onJump()
    }
    if (!intent.jumpHeld && !this.cut && this.body.velocity.y < -140) {
      this.body.setVelocityY(this.body.velocity.y * 0.5)
      this.cut = true
    }

    if (this.who === 'hiba' && !ground && intent.move && this.body.velocity.y > -60 && this.grabWait <= 0) {
      this.tryGrab(intent.move)
    }
  }

  private tryGrab(dir: 1 | -1) {
    const b = this.body
    const ledge = this.world.grabbable().find(r => {
      const gap = dir > 0 ? r.left - b.right : b.left - r.right
      if (gap < -3 || gap > 6 || r.top < b.top - 16 || r.top > b.top + 22) return false
      // The space above the ledge must be free.
      const above = new Phaser.Geom.Rectangle(dir > 0 ? r.left + 1 : r.right - 19, r.top - 50, 18, 48)
      return !this.world.solids().some(o => Phaser.Geom.Intersects.RectangleToRectangle(above, o))
    })
    if (!ledge) return
    this.hanging = ledge
    this.hangTime = 0
    this.facing = dir
    this.setFlipX(dir < 0)
    b.setAllowGravity(false)
    b.reset(dir > 0 ? ledge.left - b.width / 2 : ledge.right + b.width / 2, ledge.top - 6 + b.height)
    this.play('hiba-hang', true)
  }

  private hang(intent: Intent, dt: number) {
    const ledge = this.hanging!
    this.hangTime += dt
    this.body.setVelocity(0, 0)
    if (intent.down) {
      this.hanging = null
      this.grabWait = 0.35
      this.body.setAllowGravity(true)
    } else if (this.hangTime > 0.12 && (intent.jump || intent.jumpHeld || intent.move === this.facing)) {
      this.hanging = null
      this.climbing = true
      this.body.enable = false
      this.play('hiba-climb', true)
      this.scene.tweens.chain({
        targets: this,
        tweens: [
          { y: ledge.top, duration: 200 },
          { x: this.facing > 0 ? ledge.left + 12 : ledge.right - 12, duration: 140 },
        ],
        onComplete: () => this.place(this.x, ledge.top),
      })
    }
  }

  animate() {
    if (this.climbing || this.hanging || this.busy > 0) return
    const moving = Math.abs(this.body.velocity.x) > 12
    let name: string
    if (this.pushing) name = 'push'
    else if (!this.grounded) name = this.body.velocity.y < 0 ? 'jump' : 'fall'
    else if (this.low) name = this.who === 'hiba' ? 'crouch' : 'crawl'
    else name = moving ? 'run' : 'idle'
    this.play(`${this.who}-${name}`, true)
  }
}
