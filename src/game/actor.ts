import Phaser from 'phaser'

export type Who = 'hiba' | 'nalshou'

export interface Intent { move: -1 | 0 | 1; down: boolean; downPressed: boolean; jump: boolean; jumpHeld: boolean }
export const idleIntent = (): Intent => ({ move: 0, down: false, downPressed: false, jump: false, jumpHeld: false })

export const GRAVITY = 1000
/** Feel values that can be tuned live. */
export const FEEL = { coyote: 0.1, buffer: 0.12, apexFloat: 0.3, shortHop: true }
/** A press of Down held this long counts as holding, not tapping. */
const HOLD = 0.3

// Movement values from the design document (starting values to tune).
export const STATS = {
  hiba: { run: 150, sprint: 150, low: 75, accel: 1050, jump: 104, width: 18, height: 52, lowHeight: 30, frameW: 64, frameH: 80 },
  nalshou: { run: 190, sprint: 230, low: 100, accel: 780, jump: 70, width: 34, height: 30, lowHeight: 18, frameW: 64, frameH: 48 },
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
  /** Seconds of lost control after a knock from a swift. */
  stunned = 0
  /** Multiplies jump height; set while a friend gives a leg up. */
  boost = 1
  /** Seconds during which a one-off animation (bark, sniff, dig, focus) holds the actor still. */
  busy = 0
  /** While carried along the leader's trail: whether it is on the ground. Null when driven by physics. */
  private carried: boolean | null = null
  private coyote = 0
  private buffer = 0
  private runTime = 0
  private grabWait = 0
  private hangTime = 0
  private cut = false
  /** Crouching stays on after a tap of Down, so moving and crawling need only one thumb. */
  private crouchLatch = false
  private downTime = 0
  private wasDown = false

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
  get grounded() { return this.carried ?? (this.body.blocked.down || this.body.touching.down) }

  /** Hands the actor to the follower (no physics), or gives it back to the player. */
  carry(on: boolean) {
    if (!on && this.carried === null) return
    const wasLow = this.low
    this.place(this.x, this.y)
    if (wasLow) this.shape(true)
    if (!on) return
    this.carried = true
    this.body.enable = false
    this.pushing = false
    this.crouchLatch = false
  }

  face(direction: 1 | -1) {
    this.facing = direction
    this.setFlipX(direction < 0)
  }

  /** Chooses the carried actor's shape and animation. */
  pose(ground: boolean, low: boolean, speed: number, dy: number, still: number) {
    this.carried = ground
    if (low !== this.low) this.shape(low)
    let name: string
    if (!ground) name = dy < 0 ? 'jump' : 'fall'
    else if (low) name = this.who === 'hiba' ? 'crouch' : 'crawl'
    else if (speed) name = 'run'
    // Nalshou sits down when there is a moment to rest.
    else name = this.who === 'nalshou' && still > 1.6 ? 'sit' : 'idle'
    this.play(`${this.who}-${name}`, true)
    // Legs keep time with the ground covered.
    this.anims.timeScale = name === 'run' ? Phaser.Math.Clamp(speed / this.stats.run, 0.55, 1.3) : 1
  }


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
    this.carried = null
    this.anims.timeScale = 1
    this.hanging = null
    this.climbing = false
    this.busy = this.stunned = 0
    this.crouchLatch = false
    this.body.setGravityY(0)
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
    this.coyote = ground ? FEEL.coyote : this.coyote - dt
    this.buffer = intent.jump ? FEEL.buffer : this.buffer - dt

    if (this.stunned > 0) {
      this.stunned -= dt
      return
    }

    if (this.busy > 0) {
      this.busy -= dt
      this.body.setVelocityX(0)
      return
    }

    // A quick tap of Down switches crouching on or off; holding it still works while held.
    if (intent.downPressed) this.crouchLatch = !this.crouchLatch
    if (intent.down) this.downTime += dt
    else {
      if (this.wasDown && this.downTime >= HOLD) this.crouchLatch = false
      this.downTime = 0
    }
    this.wasDown = intent.down
    const wantLow = (this.crouchLatch || intent.down) && ground
    if (wantLow && !this.low) this.shape(true)
    else if (this.low && !wantLow && this.canStand()) this.shape(false)
    // Jumping out of a crouch stands up first, when there is room.
    if (this.low && intent.jump) {
      this.crouchLatch = false
      if (this.canStand()) this.shape(false)
    }

    if (intent.move) this.facing = intent.move
    this.setFlipX(this.facing < 0)

    this.runTime = intent.move && !this.low ? this.runTime + (ground ? dt : 0) : 0
    const top = this.low ? s.low : this.runTime > 0.45 ? s.sprint : s.run
    const target = intent.move * top
    const vx = this.body.velocity.x
    // Turning round is snappier than setting off, so changes of direction feel immediate.
    const turning = intent.move !== 0 && vx * intent.move < 0
    const stopping = intent.move === 0 && ground
    const step = (ground ? s.accel : s.accel * 0.8) * (turning ? 1.35 : stopping ? 1.4 : 1) * dt
    this.body.setVelocityX(Math.abs(target - vx) <= step ? target : vx + Math.sign(target - vx) * step)

    if (this.buffer > 0 && this.coyote > 0 && !this.low) {
      this.body.setVelocityY(-Math.sqrt(2 * GRAVITY * (s.jump + 3) * this.boost))
      this.buffer = this.coyote = 0
      this.cut = false
      this.onJump()
    }
    if (FEEL.shortHop && !intent.jumpHeld && !this.cut && this.body.velocity.y < -140) {
      this.body.setVelocityY(this.body.velocity.y * 0.5)
      this.cut = true
    }
    // A little float at the top of a held jump gives time to aim the landing.
    const apex = !ground && intent.jumpHeld && Math.abs(this.body.velocity.y) < 70
    this.body.setGravityY(apex ? -GRAVITY * FEEL.apexFloat : 0)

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
    b.setGravityY(0)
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
