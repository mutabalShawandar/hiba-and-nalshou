import Phaser from 'phaser'
import { Actor, idleIntent, Intent, World } from './actor'

export interface FollowRules {
  /** False while a puzzle still separates the two, or while the leader is somewhere private. */
  mayCatchUp(follower: Actor, leader: Actor): boolean
  stayPut(leader: Actor): boolean
  caughtUp(follower: Actor): void
}

/** Walks the partner after the leader and quietly brings it over when it cannot find a way. */
export class Follower {
  private stuck = 0

  constructor(private world: World, private rules: FollowRules) {}

  think(self: Actor, leader: Actor, dt: number): Intent {
    const intent = idleIntent()
    if (this.rules.stayPut(leader)) return intent
    const dx = leader.x - self.x, dy = leader.y - self.y
    const far = Math.abs(dx) > 56 || Math.abs(dy) > 40

    if (far && Math.abs(dx) > 40) {
      const dir = dx > 0 ? 1 : -1
      const wall = dir > 0 ? self.body.blocked.right : self.body.blocked.left
      const ahead = this.floorBelow(self.x + dir * (self.body.width / 2 + 10), self.y)
      if (self.grounded && !ahead) {
        // A gap: jump only if there is somewhere to land.
        const reach = self.who === 'hiba' ? 130 : 165
        const landing = [64, 96, 128, reach].some(d => d <= reach && this.floorBelow(self.x + dir * d, self.y))
        if (landing) { intent.move = dir; intent.jump = true }
      } else {
        intent.move = dir
        if (self.grounded && wall) intent.jump = true
      }
    }
    // Hold through take-off and flight so the partner makes full-height jumps.
    intent.jumpHeld = intent.jump || !self.grounded
    // Keep drifting forward during a jump.
    if (!self.grounded && Math.abs(dx) > 8) intent.move = dx > 0 ? 1 : -1

    const lost = Math.abs(dx) > 240 || Math.abs(dy) > 72 || (far && self.grounded && intent.move === 0)
      || (Math.abs(dx) > 90 && Math.abs(self.body.velocity.x) < 10)
    this.stuck = lost ? this.stuck + dt : 0
    if (this.stuck > 1.4 && leader.grounded && !leader.low && this.rules.mayCatchUp(self, leader)) {
      this.stuck = 0
      self.place(leader.x, leader.y)
      this.rules.caughtUp(self)
    }
    return intent
  }

  private floorBelow(x: number, y: number) {
    const probe = new Phaser.Geom.Rectangle(x - 2, y + 2, 4, 70)
    return this.world.solids().some(r => Phaser.Geom.Intersects.RectangleToRectangle(probe, r))
  }
}
