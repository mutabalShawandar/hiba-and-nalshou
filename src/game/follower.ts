import type { Actor } from './actor'
import type { Platform } from './hazards'

/** One remembered moment of the leader's path. */
interface Sample {
  x: number
  y: number
  ground: boolean
  low: boolean
  /** Seconds of movement since the trail began; pauses are left out. */
  time: number
  /** Distance travelled along the trail, in pixels. */
  length: number
  /** The platform stood on, and where it was at that moment. */
  platform: Platform | null
  px: number
  py: number
}

export interface FollowRules {
  platforms(): Platform[]
  /** True while the partner should stay where it is. */
  stayPut(leader: Actor, partner: Actor): boolean
  /** True when an unsolved puzzle forbids the partner this step. */
  blocked(partner: Actor, x: number, low: boolean): boolean
  caughtUp(partner: Actor): void
  /** True when there is ground under this point. */
  floor(x: number, y: number): boolean
}

/** How far behind, along the path, the partner likes to be. */
const GAP = 46
/** Room kept between the two when they come to rest. */
const BESIDE = 36
/** A trail longer than this is skipped rather than walked. */
const TOO_FAR = 640

/**
 * Moves the partner along the leader's own path, a short step behind. It jumps where the
 * leader jumped and rides what the leader rode, so it never has to guess the way.
 */
export class Follower {
  private trail: Sample[] = []
  /** Position of the partner on the trail, as a distance along it. */
  private at = 0
  private clock = 0
  private still = 0
  private speed = 0
  /** Sideways step off the trail, so the two do not rest on top of each other. */
  private aside = 0
  /** Seconds spent unable to take the leader's way. */
  private barred = 0

  constructor(private rules: FollowRules) {}

  /** Starts a fresh straight trail from the partner to the leader. */
  reset(partner: Actor, leader: Actor) {
    partner.carry(true)
    const platform = null
    const base = { ground: true, low: false, platform, px: 0, py: 0 }
    const distance = Math.hypot(leader.x - partner.x, leader.y - partner.y)
    this.trail = [
      { ...base, x: partner.x, y: partner.y, time: 0, length: 0 },
      { ...base, x: leader.x, y: leader.y, time: distance / 160, length: distance },
    ]
    this.at = 0
    this.clock = distance / 160
    this.speed = this.still = this.barred = this.aside = 0
  }

  /** True when both are on firm ground, so control can change hands cleanly. */
  get settled() {
    const [a, b] = this.around(this.at)
    return a.ground && b.ground
  }

  /** The two trade places: the path between them is simply walked the other way. */
  swap(newLeader: Actor, newPartner: Actor) {
    const here = this.sampleAt(this.at)
    const between = [here, ...this.trail.filter(s => s.length > this.at)]
    // Begin the path where the new leader really stands, including any step aside.
    if (this.aside) between.unshift({ ...here, x: newLeader.x, y: newLeader.y, platform: null, time: here.time - 0.2, length: here.length - Math.abs(this.aside) })
    const last = between[between.length - 1]
    this.trail = between.reverse().map(s => ({ ...s, time: last.time - s.time, length: last.length - s.length }))
    this.clock = this.trail[this.trail.length - 1].time
    this.at = 0
    this.speed = this.still = this.barred = this.aside = 0
    newLeader.carry(false)
    newPartner.carry(true)
  }

  /** Remembers where the leader is now. Call every frame. */
  record(leader: Actor, dt: number) {
    const ground = leader.grounded
    const platform = ground ? this.rules.platforms().find(p => p.solid && Math.abs(leader.y - p.rect.y) < 5
      && leader.x > p.rect.x - 14 && leader.x < p.rect.right + 14) ?? null : null
    const last = this.trail[this.trail.length - 1]
    const next = {
      x: leader.x, y: leader.y, ground, low: leader.low, platform,
      px: platform?.rect.x ?? 0, py: platform?.rect.y ?? 0,
    }
    // Standing still on a moving platform is not movement.
    const same = platform && last.platform === platform
    const moved = Math.hypot(
      next.x - last.x - (same ? next.px - last.px : 0), next.y - last.y - (same ? next.py - last.py : 0))
    if (moved < 0.5 && last.ground === ground) { last.low = leader.low; return }
    this.clock += dt

    // Walking back over old ground (or hopping on the spot) cuts the loop out, so the
    // partner does not pace to and fro after the leader.
    if (ground) {
      const back = this.trail.findIndex(s => s.length >= this.at && s.ground && s.platform === platform
        && Math.abs(next.x - (s.x + (next.px - s.px))) < 5 && Math.abs(next.y - (s.y + (next.py - s.py))) < 5
        && this.clock - s.time > 0.12)
      if (back >= 0) {
        this.trail.length = back + 1
        this.clock = this.trail[back].time
        return
      }
    }
    this.trail.push({ ...next, time: this.clock, length: last.length + moved })
  }

  /** Moves the partner. `waiting` holds it in place once it is on firm ground. */
  move(partner: Actor, leader: Actor, dt: number, waiting: boolean) {
    const end = this.trail[this.trail.length - 1]
    const [from, to] = this.around(this.at)
    const airborne = !from.ground || !to.ground
    const behind = end.length - this.at
    const hold = !airborne && (waiting || this.rules.stayPut(leader, partner))

    // It rejoins directly when hopelessly far behind, or when the leader's way is one it cannot take
    // (a crawl space) although no puzzle lies between them any more.
    const lost = behind > TOO_FAR || (this.barred > 0.8 && behind > 120)
    if (!hold && !waiting && lost && leader.grounded && !leader.low && !this.rules.blocked(partner, leader.x, false)) {
      this.reset(partner, leader)
      partner.setPosition(leader.x, leader.y)
      this.at = this.trail[1].length
      this.rules.caughtUp(partner)
      return
    }

    let next = this.at
    if (airborne && behind > 0) {
      // Jumps and falls replay with the leader's own timing, slightly faster when far behind.
      const rate = behind > GAP * 3 ? 1.35 : 1
      next = this.lengthAtTime(this.sampleAt(this.at).time + dt * rate)
      this.speed = (next - this.at) / dt
    } else {
      // On the ground the pace eases towards the wanted gap: no stop-start shuffling.
      const wanted = hold ? 0 : Math.max(0, Math.min(330, (behind - GAP) * 7))
      this.speed += (wanted - this.speed) * Math.min(1, dt * 14)
      if (hold || this.speed < 6) this.speed = 0
      next = Math.min(end.length, this.at + this.speed * dt)
    }

    if (next > this.at) {
      const target = this.sampleAt(next)
      if (this.rules.blocked(partner, target.x, target.low)) {
        next = this.at
        this.speed = 0
        this.barred += dt
      } else this.barred = 0
    }
    this.at = next
    // Forget the path already walked.
    while (this.trail.length > 2 && this.trail[1].length <= this.at) this.trail.shift()

    this.place(partner, leader, dt)
  }

  private place(partner: Actor, leader: Actor, dt: number) {
    const s = this.sampleAt(this.at)
    const [a, b] = this.around(this.at)
    // Platforms have moved since the leader was there: shift the path with them,
    // blending from the take-off platform to the landing one while in the air.
    let from = a, to = b
    if (!a.ground || !b.ground) {
      const index = this.trail.indexOf(a)
      from = this.trail.slice(0, index + 1).reverse().find(p => p.ground) ?? a
      to = this.trail.slice(index + 1).find(p => p.ground) ?? b
    }
    const span = to.length - from.length
    const k = span > 0 ? Math.min(1, Math.max(0, (this.at - from.length) / span)) : 1
    const shift = (p: Sample) => p.platform ? { x: p.platform.rect.x - p.px, y: p.platform.rect.y - p.py } : { x: 0, y: 0 }
    const start = shift(from), finish = shift(to)
    const x = s.x + start.x + (finish.x - start.x) * k
    const y = s.y + start.y + (finish.y - start.y) * k

    const ground = a.ground && b.ground
    // At rest and crowded (typically just after a jump), take a step to the side of the leader.
    let wanted = 0
    if (ground && this.speed <= 14 && !s.low && Math.abs(y - leader.y) < 6) {
      if (Math.abs(x + this.aside - leader.x) < BESIDE - 8 || this.aside) {
        const spot = leader.x - leader.facing * BESIDE
        if (Math.abs(x - leader.x) < BESIDE - 8 && this.rules.floor(spot, y)) wanted = spot - x
      }
    }
    const stepping = Math.max(-110 * dt, Math.min(110 * dt, wanted - this.aside))
    this.aside += stepping
    const shown = x + this.aside

    const dx = shown - partner.x, dy = y - partner.y
    partner.setPosition(shown, y)
    const walking = this.speed > 14 || Math.abs(stepping) > 0.5
    this.still = walking || !ground ? 0 : this.still + dt
    if (walking || !ground) {
      if (Math.abs(dx) > 0.2) partner.face(dx > 0 ? 1 : -1)
    } else if (this.still > 0.35 && Math.abs(leader.x - shown) > 12) {
      partner.face(leader.x > shown ? 1 : -1)
    }
    partner.pose(ground, s.low, walking ? Math.max(this.speed, Math.abs(stepping) / dt) : 0, dy, this.still)
  }

  /** The samples either side of a distance along the trail. */
  private around(length: number): [Sample, Sample] {
    let i = 0
    while (i < this.trail.length - 2 && this.trail[i + 1].length <= length) i++
    const a = this.trail[i], b = this.trail[i + 1] ?? a
    return length >= b.length ? [b, b] : [a, b]
  }

  private sampleAt(length: number): Sample {
    const [a, b] = this.around(length)
    const k = b.length > a.length ? Math.max(0, (length - a.length) / (b.length - a.length)) : 0
    const mix = (from: number, to: number) => from + (to - from) * k
    return {
      ...(k < 0.5 ? a : b), x: mix(a.x, b.x), y: mix(a.y, b.y), time: mix(a.time, b.time), length,
    }
  }

  private lengthAtTime(time: number) {
    const i = this.trail.findIndex(s => s.time >= time)
    if (i < 0) return this.trail[this.trail.length - 1].length
    if (i === 0) return this.at
    const a = this.trail[i - 1], b = this.trail[i]
    const k = b.time > a.time ? (time - a.time) / (b.time - a.time) : 1
    return Math.max(this.at, a.length + (b.length - a.length) * k)
  }
}
