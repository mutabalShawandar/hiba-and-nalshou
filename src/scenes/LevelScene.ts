import Phaser from 'phaser'
import { Actor, idleIntent, Intent, Who, World } from '../game/actor'
import { Atmosphere } from '../game/atmosphere'
import { Taxi } from '../game/taxi'
import { audio } from '../game/audio'
import { Follower } from '../game/follower'
import { Hazards, Platform } from '../game/hazards'
import { controls } from '../game/input'
import { Crate, Flock, Gate, GROUND, Ledge, LevelDef, LevelId, LEVELS, Pickup, TILE } from '../game/level'
import { loadProgress, newProgress, Progress, saveProgress } from '../game/save'
import { lines, t } from '../game/text'
import type { HudScene } from './HudScene'

interface Item { id: string; kind: Who; sprite: Phaser.GameObjects.Image; taken: boolean; hidden: boolean }
interface GateState {
  def: Gate; view: Phaser.GameObjects.Container; zone: Phaser.GameObjects.Zone
  plates: Phaser.GameObjects.Rectangle[]; open: boolean
}
type CrateImage = Phaser.Types.Physics.Arcade.ImageWithDynamicBody
interface FlockState { def: Flock; view: Phaser.GameObjects.Container; birds: Phaser.GameObjects.Image[] }
interface Dig { x: number; tag: string; mound: Phaser.GameObjects.Ellipse }

const px = (tiles: number) => tiles * TILE
const rect = (o: Phaser.GameObjects.GameObject) => {
  const b = (o as unknown as { body: Phaser.Physics.Arcade.StaticBody }).body
  return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height)
}
const enabled = (view: Phaser.GameObjects.Container) =>
  ((view.getData('zone') as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody).enable

export class LevelScene extends Phaser.Scene implements World {
  def!: LevelDef
  actors!: Record<Who, Actor>
  active: Who = 'hiba'
  waiting = false
  progress!: Progress
  platforms: Platform[] = []
  hazards!: Hazards
  /** Seconds of play, which drives the moving platforms. */
  clock = 0
  private atmosphere!: Atmosphere
  private follower!: Follower
  private walls: Phaser.Geom.Rectangle[] = []
  private gates: GateState[] = []
  private crates: CrateImage[] = []
  private items: Item[] = []
  private hauled: boolean[] = []
  private taxi?: Taxi
  private lanterns: { image: Phaser.GameObjects.Image; light?: Phaser.GameObjects.Image }[] = []
  private flocks: FlockState[] = []
  private hiddenViews: Phaser.GameObjects.Container[] = []
  private digSpots: Dig[] = []
  private focusTime = 0
  private digging: Dig | null = null
  private digTime = 0
  private swapHeld = 0
  /** Seconds a requested swap waits for both to be on firm ground. */
  private swapQueued = 0
  private warned = 0
  private ending = false
  private falling = false
  private look = 0
  private airborne = 0
  private dust = 0
  private shadows: Phaser.GameObjects.Ellipse[] = []
  private entering = false
  private hoisting = false

  constructor() { super('level') }

  private get hud() { return this.scene.get('hud') as HudScene }
  get leader() { return this.actors[this.active] }
  get partner() { return this.actors[this.active === 'hiba' ? 'nalshou' : 'hiba'] }

  create(data: { id?: LevelId }) {
    this.def = LEVELS[data.id ?? 'tutorial']
    this.progress = loadProgress(this.def.id) ?? newProgress()
    if (this.progress.completed) this.progress = newProgress()
    this.walls = []
    this.gates = []
    this.crates = []
    this.items = []
    this.lanterns = []
    this.flocks = []
    this.hiddenViews = []
    this.digSpots = []
    this.platforms = []
    this.active = 'hiba'
    this.waiting = false
    this.swapQueued = 0
    this.clock = this.focusTime = this.digTime = this.swapHeld = this.warned = this.look = this.airborne = this.dust = 0
    this.digging = null
    this.ending = this.falling = this.entering = this.hoisting = false

    const def = this.def
    this.physics.world.setBounds(0, -200, px(def.width), 760, true, true, false, false)
    this.atmosphere = new Atmosphere(this, def)
    this.hazards = new Hazards(this, def)
    const solid = this.physics.add.staticGroup()
    const oneWay = this.physics.add.staticGroup()

    for (const b of def.blocks) {
      const x = px(b.x), y = px(b.y), w = px(b.w)
      const h = b.h ? px(b.h) : 384 - y
      const top = this.add.tileSprite(x, y, w, Math.min(64, h), `tile-${b.top}`).setOrigin(0)
      this.atmosphere.shade(top, 0xa49ccc)
      const fill = h > 64 ? this.add.tileSprite(x, y + 64, w, h - 64, `tile-${b.fill}`).setOrigin(0) : undefined
      if (fill) this.atmosphere.shade(fill, 0x6c6498)
      this.add.rectangle(x, y, w, h).setOrigin(0).setStrokeStyle(1, 0x3a2318)
      const zone = this.add.zone(x + w / 2, y + h / 2, w, h)
      solid.add(zone)
      this.walls.push(new Phaser.Geom.Rectangle(x, y, w, h))
    }

    for (const [name, x] of def.scenery) {
      const base = this.floorAt(x)
      const w = (this.textures.get(name).getSourceImage() as HTMLImageElement).width
      // A soft contact shadow (drawn first, so it sits under the prop) plants it on the sand.
      this.add.ellipse(px(x), base - 1, w * 0.82, Math.max(6, w * 0.16), 0x1a0a0c, 0.28)
      const img = this.add.image(px(x), base, name).setOrigin(0.5, 1)
      this.atmosphere.shade(img, 0xaaa0cc)
      // The camel breathes and shifts its weight so it is not a frozen statue.
      if (name === 'pt-camel') this.animateProp(img)
    }
    for (const b of def.balconies) {
      this.atmosphere.shade(this.add.image(px(b.x), px(b.y), 'lattice-balcony').setOrigin(0.5, 0).setDepth(-1))
      this.atmosphere.glow(px(b.x), px(b.y) + 46, 0.9)
    }
    this.atmosphere.shade(this.add.image(px(def.door), px(GROUND), def.desert ? 'treasury' : 'arched-door').setOrigin(0.5, 1))
    this.atmosphere.glow(px(def.door), px(GROUND) - 40, 1.6)

    const ledge = (l: Ledge) => {
      const art = this.add.tileSprite(0, 0, px(l.w), l.look === 'awning' ? 22 : 12, `tile-${l.look}`).setOrigin(0)
      this.atmosphere.shade(art, 0xc0b4dc)
      const edge = this.add.rectangle(0, 0, px(l.w), 3, 0x3a2318).setOrigin(0)
      const view = this.add.container(px(l.x), px(l.y), [art, edge])
      const zone = this.add.zone(px(l.x + l.w / 2), px(l.y) + 6, px(l.w), 12)
      oneWay.add(zone)
      const body = zone.body as Phaser.Physics.Arcade.StaticBody
      body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false
      view.setData('zone', zone)
      return view
    }
    def.ledges.forEach(ledge)
    this.hiddenViews = def.hiddenLedges.map(ledge)
    this.hiddenViews.forEach(v => this.setLedge(v, false, 0))

    // Pigeons sit on an awning until Nalshou barks.
    for (const flock of def.flocks) {
      const gone = this.progress.flocks.includes(flock.id)
      const view = ledge(flock.awning)
      this.setLedge(view, gone, gone ? 1 : 0.55)
      const birds: Phaser.GameObjects.Image[] = []
      if (!gone) {
        const a = flock.awning
        for (let i = 0; i < 5; i++) {
          const bird = this.add.image(px(a.x) + 10 + i * 19, px(a.y) + 1, 'pigeon').setOrigin(0.5, 1).setFlipX(i % 2 === 0)
          this.tweens.add({ targets: bird, y: bird.y - 3, duration: 320 + i * 70, yoyo: true, repeat: -1 })
          birds.push(bird)
        }
      }
      this.flocks.push({ def: flock, view, birds })
    }

    for (const m of def.movers) this.platforms.push(new Platform(this, m.x, m.y, m.w, def.desert ? 'sand-planks' : 'wood-planks', false, m))
    for (const c of def.crumblers) this.platforms.push(new Platform(this, c.x, c.y, c.w, def.desert ? 'sand-fill' : 'wood-lattice', true))
    this.platforms.forEach(p => p.step(0, 0, [], undefined as unknown as Actor))

    def.gates.forEach(g => this.createGate(g, solid))
    this.createItems()

    this.hauled = []
    this.taxi = undefined
    for (const b of def.boosts ?? []) {
      // A rope left coiled over the wall top: Hiba climbs up alone, then hauls Nalshou up by it.
      const rope = this.add.graphics().setDepth(0)
      rope.lineStyle(3, 0xd9a441, 1).lineBetween(px(b.haul) + 14, px(b.top) - 2, px(b.haul) + 14, px(b.top) + 70)
      rope.fillStyle(0x5a3b1c, 1).fillRect(px(b.haul) + 10, px(b.top) - 4, 8, 4)
    }

    def.lanterns.forEach((x, i) => {
      const lit = i <= this.progress.checkpoint
      const y = this.floorAt(x)
      const image = this.add.image(px(x), y, lit ? 'lantern-on' : 'lantern-off').setOrigin(0.5, 1)
      const light = this.atmosphere.glow(px(x), y - 20, 1.3)?.setVisible(lit)
      this.lanterns.push({ image, light })
    })
    for (const k of def.karim) {
      const karim = this.add.sprite(px(k.x), this.floorAt(k.x), def.guideSprite ?? 'umm-karim').setOrigin(0.5, 1).play(`${def.guideSprite ?? 'umm-karim'}-idle`)
      karim.setFlipX(true)
      this.atmosphere.shade(karim, 0xd0c4e8)
    }

    this.crates = def.crates.map((c, i) => {
      const crate = this.physics.add.image(this.progress.crates[i] ?? px(c.x), this.floorAt(c.x), def.desert ? 'crate-petra' : 'crate') as CrateImage
      crate.setOrigin(0.5, 1)
      crate.body.setSize(36, 34, false).setOffset((crate.width - 36) / 2, crate.height - 34)
      crate.body.setAllowGravity(false).setImmovable(true)
      this.atmosphere.shade(crate, 0xc0b4dc)
      return crate
    })

    const cp = this.progress.checkpoint
    const startTile = cp >= 0 ? def.lanterns[cp] : def.start
    const startX = px(startTile), startY = this.floorAt(startTile)
    const make = (who: Who, x: number) => new Actor(this, who, x, startY, this, () => {
      if (who === this.active) { audio.jump(); this.puff(this.leader.x, this.leader.y - 2, 0xd8c4a0, 10) }
    }).setDepth(5)
    this.actors = { hiba: make('hiba', startX), nalshou: make('nalshou', startX - 32) }
    this.actors.hiba.setDepth(6)
    // Soft contact shadows keep both characters planted on the ground.
    this.shadows = [this.actors.hiba, this.actors.nalshou].map((a, i) =>
      this.add.ellipse(a.x, a.y, i === 0 ? 30 : 36, 7, 0x1a0a0c, 0.35).setDepth(4))
    for (const actor of Object.values(this.actors)) {
      this.physics.add.collider(actor, solid)
      this.physics.add.collider(actor, oneWay)
      this.crates.forEach(c => this.physics.add.collider(actor, c))
      // Characters stay brighter than the scenery so they always read at night.
      this.atmosphere.shade(actor, 0xdcd2f4)
    }

    this.follower = new Follower({
      platforms: () => this.platforms,
      stayPut: (leader, partner) => this.holdingPlate(partner, leader),
      blocked: (partner, x, low) => this.blocked(partner, x, low),
      caughtUp: partner => this.puff(partner.x, partner.y - 16),
      floor: (x, y) => {
        const probe = new Phaser.Geom.Rectangle(x - 8, y + 1, 16, 6)
        return this.solids().some(r => Phaser.Geom.Intersects.RectangleToRectangle(probe, r))
      },
    })
    this.follower.reset(this.partner, this.leader)
    if (def.taxi) {
      this.taxi = new Taxi(this, def.taxi, {
        hiba: this.actors.hiba, dog: this.actors.nalshou, leader: () => this.leader,
        floor: x => this.floorAt(x / TILE),
        say: (speaker, text, done) => this.say('taxi-done', speaker, text, done),
        toast: text => this.hud.toast(text),
        puff: (x, y, colour, spread) => this.puff(x, y, colour, spread),
        shake: () => this.cameras.main.shake(220, 0.007),
        fail: () => { this.taxi?.reset(); this.hurt('taxi') },
        done: () => { this.hud.toast(t('taxiHeroic')); this.save() },
      })
      if (this.progress.seen.includes('taxi-done')) this.taxi.finished()
    }

    const step = (delta: number) => this.worldStep(delta)
    const world = this.physics.world
    world.on('worldstep', step)

    const camera = this.cameras.main
    camera.setBounds(0, 0, px(def.width), 360)
    camera.roundPixels = true
    camera.scrollX = Phaser.Math.Clamp(startX - this.scale.width / 2, 0, px(def.width) - this.scale.width)
    camera.fadeIn(600, 18, 10, 14)

    audio.startMusic()
    this.scale.on('resize', this.fit, this)
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.fit, this)
      world.off('worldstep', step)
    })
    this.fit()
    this.atmosphere.update(0, startX)

    if (cp < 0 && !this.progress.seen.includes(def.intro)) {
      this.time.delayedCall(def.id === 'tutorial' ? 700 : 2600, () => this.say(def.intro, t(def.guide), lines(def.intro)))
    }
    this.time.delayedCall(0, () => this.hud.title(def.id))
  }

  // ---------- construction ----------

  private fit() {
    this.atmosphere.resize(this.scale.width)
    this.cameras.main.setSize(this.scale.width, 360)
  }

  private createGate(def: Gate, solid: Phaser.Physics.Arcade.StaticGroup) {
    const x = px(def.x), floor = this.floorAt(def.x)
    const wall = this.add.tileSprite(0, -floor, TILE, floor - 96, this.def.desert ? 'tile-sand-fill' : 'tile-wood-lattice').setOrigin(0.5, 0)
    const door = this.add.image(0, 0, 'arched-door').setOrigin(0.5, 1)
    const view = this.add.container(x, floor, [wall, door])
    this.atmosphere.shade(wall)
    this.atmosphere.shade(door)
    const zone = this.add.zone(x, (floor - 200) / 2, TILE, floor + 200)
    solid.add(zone)
    const plates = [def.hold, def.latch].filter(p => p !== undefined).map(tile => {
      const plate = this.add.rectangle(px(tile), floor - 2, 44, 4, 0x6fe0d0).setStrokeStyle(1, 0x12433c)
      this.tweens.add({ targets: plate, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 })
      this.atmosphere.glow(px(tile), floor - 6, 0.5)?.setTint(0x66ffe8)
      return plate
    })
    const state: GateState = { def, view, zone, plates, open: false }
    this.gates.push(state)
    if (this.progress.gates.includes(def.id)) this.setGate(state, true, false)
  }

  private createItems() {
    const add = (c: Pickup, kind: Who) => {
      const taken = this.progress.collected.includes(c.id)
      const buried = this.def.digs.some(d => d.tag === c.id) && !this.progress.dug.includes(c.id)
      const hidden = !!c.hidden || buried
      const sprite = this.add.image(px(c.x), px(c.y), kind === 'hiba' ? 'postcard-piece' : 'paw-tag').setDepth(4)
      sprite.setVisible(!taken && !hidden)
      this.tweens.add({ targets: sprite, y: sprite.y - 5, duration: 700, yoyo: true, repeat: -1 })
      this.items.push({ id: c.id, kind, sprite, taken, hidden })
    }
    this.def.postcards.forEach(c => add(c, 'hiba'))
    this.def.tags.forEach(c => add(c, 'nalshou'))
    for (const d of this.def.digs) {
      const mound = this.add.ellipse(px(d.x), this.floorAt(d.x), 34, 12, 0x8a5a34).setStrokeStyle(1, 0x3a2318)
      mound.setVisible(!this.progress.dug.includes(d.tag))
      this.digSpots.push({ ...d, mound })
    }
  }

  // ---------- world queries ----------

  solids() {
    const list = [...this.walls, ...this.crates.map(rect)]
    for (const g of this.gates) if (!g.open) list.push(rect(g.zone))
    for (const view of [...this.hiddenViews, ...this.flocks.map(f => f.view)]) {
      if (enabled(view)) list.push(rect(view.getData('zone') as Phaser.GameObjects.Zone))
    }
    for (const l of this.def.ledges) list.push(new Phaser.Geom.Rectangle(px(l.x), px(l.y), px(l.w), 12))
    for (const p of this.platforms) if (p.solid) list.push(p.rect)
    return list
  }

  grabbable() { return this.walls }

  private floorAt(tileX: number) {
    const tops = this.def.blocks.filter(b => !b.h && tileX >= b.x && tileX < b.x + b.w).map(b => px(b.y))
    return tops.length ? Math.min(...tops) : px(GROUND)
  }

  /** A slow idle for a static prop: it breathes and gently rocks on its feet. */
  private animateProp(img: Phaser.GameObjects.Image) {
    img.setOrigin(0.5, 1)
    this.tweens.add({ targets: img, scaleY: 1.045, scaleX: 0.985, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
    this.tweens.add({ targets: img, angle: -1.6, duration: 2700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 500 })
  }

  private unsolved(crate: CrateImage, def: Crate) { return crate.x < px(def.wall) - 40 }

  /** True when moving the partner to `x` would skip an unsolved puzzle. */
  private blocked(partner: Actor, x: number, low: boolean) {
    const crosses = (tile: number) => (partner.x - px(tile)) * (x - px(tile)) < 0
    if (this.gates.some(g => !g.open && crosses(g.def.x))) return true
    // Nalshou cannot climb a boost wall on his own, from either side.
    if (partner.who === 'nalshou' && (this.def.boosts ?? []).some((b, i) => !this.hauled[i] && partner.y > px(b.top) + 40
      && (partner.x - (px(b.wall) - 16)) * (x - (px(b.wall) - 16)) < 0)) return true
    if (partner.who === 'nalshou' && this.def.crates.some((c, i) => this.unsolved(this.crates[i], c) && crosses(c.wall))) return true
    if (this.def.flocks.some(f => !this.progress.flocks.includes(f.id) && crosses((f.from + f.to) / 2))) return true
    // Only someone small enough fits where the leader crawled.
    if (!low) return false
    const { width, lowHeight } = partner.stats
    const area = new Phaser.Geom.Rectangle(x - width / 2, partner.y - lowHeight, width, lowHeight - 2)
    return this.walls.some(w => Phaser.Geom.Intersects.RectangleToRectangle(area, w))
  }

  private onPlate(actor: Actor, tile: number) {
    return Math.abs(actor.x - px(tile)) < 28 && Math.abs(actor.y - this.floorAt(tile)) < 5
  }

  /** A partner standing on a hold plate stays there while the leader goes on towards the gate. */
  private holdingPlate(follower: Actor, leader: Actor) {
    return this.gates.some(({ def }) => def.hold !== undefined && !this.progress.gates.includes(def.id)
      && this.onPlate(follower, def.hold) && leader.x > px(def.hold) - 224)
  }

  // ---------- update ----------

  private worldStep(dt: number) {
    if (this.ending || this.falling) return
    this.clock += dt
    const riders = [this.actors.hiba, this.actors.nalshou]
    this.platforms.forEach(p => p.step(this.clock, dt, riders, this.leader))
  }

  update(_: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    if (this.ending) return
    const frozen = this.hud.blocking || this.falling

    if (!frozen && controls.pressed('pause')) return this.hud.openPause()
    if (!frozen) this.handleSwap(dt)

    const leader = this.leader, partner = this.partner
    const intent: Intent = frozen || this.digging ? idleIntent() : {
      move: controls.held('left') === controls.held('right') ? 0 : controls.held('left') ? -1 : 1,
      down: controls.held('down'), downPressed: controls.pressed('down'), jump: controls.pressed('jump'), jumpHeld: controls.held('jump'),
    }
    leader.drive(intent, dt)
    this.moveCrates(intent)
    if (this.taxi && !this.hud.blocking && !this.falling) {
      if (this.taxi.phase === 'idle' && leader.x > px(this.def.taxi!.trigger)) this.taxi.start()
      this.taxi.update(dt)
      // The road is closed until the driver gives up.
      const wall = px(this.def.taxi!.right) + 40
      if (this.taxi.active && leader.x > wall) { leader.x = wall; leader.body.setVelocityX(0) }
    }
    leader.animate()
    if (!this.falling && !this.hoisting) {
      this.follower.record(leader, dt)
      this.follower.move(partner, leader, dt, this.waiting)
    }

    if (!frozen) {
      if (controls.pressed('ability') && leader.grounded && leader.busy <= 0 && !leader.low) this.ability()
      if (controls.pressed('interact')) this.interact()
      this.hazards.step(dt, leader, tile => this.floorAt(tile), () => this.hurt('bumped'))
      this.updateTimers(dt)
      this.checkWorld()
    }
    this.feel(dt)
    ;[this.actors.hiba, this.actors.nalshou].forEach((a, i) => {
      const s = this.shadows[i]
      s.setPosition(a.x, a.y - 1).setAlpha(a.grounded ? 0.32 : 0.1).setVisible(a.visible)
    })
    this.moveCamera(dt)
    this.atmosphere.update(dt, this.cameras.main.scrollX + this.scale.width / 2)
  }

  /** Looks ahead in the direction of travel and eases after the leader. */
  private moveCamera(dt: number) {
    const camera = this.cameras.main, leader = this.leader, width = this.scale.width
    const ahead = leader.facing * (Math.abs(leader.body.velocity.x) > 40 ? 90 : 40)
    this.look = Phaser.Math.Linear(this.look, ahead, 1 - Math.exp(-dt * 1.3))
    const limit = px(this.def.width) - width
    const target = Phaser.Math.Clamp(leader.x + this.look - width / 2, 0, limit)
    camera.scrollX = Phaser.Math.Linear(camera.scrollX, target, 1 - Math.exp(-dt * 3.8))
  }

  /** Dust underfoot and a soft thud on landing. */
  private feel(dt: number) {
    const leader = this.leader
    if (!leader.grounded) { this.airborne += dt; return }
    if (this.airborne > 0.22) {
      audio.land(Math.min(0.2, this.airborne * 0.2))
      this.puff(leader.x, leader.y - 2, 0xd8c4a0, 16)
    }
    this.airborne = 0
    this.dust -= dt
    if (this.dust <= 0 && Math.abs(leader.body.velocity.x) > 130) {
      this.dust = 0.16
      const dot = this.add.rectangle(leader.x - leader.facing * 12, leader.y - 3, 3, 3, 0xd8c4a0, 0.8).setDepth(4)
      this.tweens.add({ targets: dot, y: dot.y - 8, alpha: 0, duration: 320, onComplete: () => dot.destroy() })
    }
  }

  private handleSwap(dt: number) {
    if (controls.held('swap')) {
      const before = this.swapHeld
      this.swapHeld += dt
      if (before < 0.55 && this.swapHeld >= 0.55) {
        this.waiting = !this.waiting
        this.hud.toast(t(this.waiting ? 'waiting' : 'following', { name: t(this.partner.who) }))
      }
    } else if (controls.released('swap')) {
      if (this.swapHeld < 0.55) this.swapQueued = 0.7
      this.swapHeld = 0
    }
    // A swap asked for in mid-air happens as soon as both have landed.
    if (this.swapQueued > 0) {
      this.swapQueued -= dt
      if (this.follower.settled && this.leader.grounded) this.swap()
    }
  }

  swap() {
    if (this.leader.climbing || this.leader.hanging || this.digging) return
    this.swapQueued = 0
    this.leader.body.setVelocityX(0)
    this.active = this.active === 'hiba' ? 'nalshou' : 'hiba'
    this.waiting = false
    this.follower.swap(this.leader, this.partner)
    this.airborne = 0
    this.puff(this.leader.x, this.leader.y - this.leader.body.height - 6)
  }

  private moveCrates(intent: Intent) {
    const hiba = this.actors.hiba
    this.def.crates.forEach((def, i) => {
      const crate = this.crates[i]
      const max = px(def.wall) - 18
      let speed = 0
      if (this.active === 'hiba' && intent.move && hiba.grounded && !hiba.low && Math.abs(hiba.y - crate.y) < 6) {
        const side = hiba.x < crate.x ? 1 : -1
        const gap = Math.abs(hiba.x - crate.x) - (hiba.body.width + crate.body.width) / 2
        const pushing = intent.move === side
        const pulling = !pushing && controls.held('interact')
        if (gap < 4 && (pushing || pulling)) {
          const next = crate.x + intent.move * 2
          if (next >= px(def.min) && next <= max) {
            speed = intent.move * 60
            hiba.body.setVelocityX(speed)
            hiba.pushing = true
            if (pulling) { hiba.facing = side; hiba.setFlipX(side < 0) }
          }
        }
      }
      crate.body.setVelocityX(speed)
      crate.x = Phaser.Math.Clamp(crate.x, px(def.min), max)
    })
  }

  private ability() {
    const who = this.leader
    if (who.who === 'nalshou' && this.taxi?.bark()) { who.perform('bark', 0.6); audio.bark(); this.ring(who.x, who.y - 20); return }
    if (who.who === 'nalshou') {
      const flock = this.flocks.find(f => !this.progress.flocks.includes(f.def.id)
        && Math.abs(who.x - px(f.def.awning.x + 1.5)) < 240)
      if (flock) { who.perform('bark', 0.45); audio.bark(); this.clearFlock(flock); return }
      if (this.hazards.scare(who.x)) { who.perform('bark', 0.3); audio.bark(); this.ring(who.x, who.y - 20); return }
      const tag = this.items.filter(i => i.kind === 'nalshou' && !i.taken && Math.abs(i.sprite.x - who.x) < 520)
        .sort((a, b) => Math.abs(a.sprite.x - who.x) - Math.abs(b.sprite.x - who.x))[0]
      if (!tag) { who.perform('bark', 0.45); audio.bark(); return }
      who.perform('sniff', 1)
      audio.sniff()
      this.trail(who.x, who.y - 14, tag.sprite.x, tag.sprite.y)
    } else {
      who.perform('focus', 0.6)
      this.focusTime = 9
      this.hiddenViews.forEach(v => this.setLedge(v, true, 1))
      for (const i of this.items.filter(i => i.kind === 'hiba' && !i.taken)) {
        if (i.hidden) i.sprite.setVisible(true)
        if (Math.abs(i.sprite.x - who.x) < 400) this.ring(i.sprite.x, i.sprite.y)
      }
      this.hiddenViews.forEach(v => this.ring(v.x + 40, v.y))
    }
  }

  private interact() {
    const dig = this.diggable()
    if (dig) {
      this.digging = dig
      this.digTime = 1.2
      this.leader.perform('dig', 1.2)
    } else if (this.haulable() >= 0) {
      this.haul(this.haulable())
    } else if (this.nearTomb() >= 0) {
      this.enterTomb(this.nearTomb())
    } else if (this.nearKarim(this.def.goal)) {
      this.finish()
    }
  }

  /** The tomb door the leader stands at, if any. */
  private nearTomb() {
    if (!this.leader.grounded || this.taxi?.active) return -1
    return (this.def.tombs ?? []).findIndex(b => Math.abs(this.leader.x - px(b.x)) < 30)
  }

  /** Opens a secret room behind a tomb door. */
  private enterTomb(i: number) {
    if (this.entering) return
    this.entering = true
    const egg = this.def.tombs![i].egg
    controls.clear()
    this.save()
    this.cameras.main.fadeOut(300, 10, 6, 8)
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.pause('hud')
      this.scene.setVisible(false, 'hud')
      this.scene.pause()
      this.scene.setVisible(false)
      this.scene.launch('tomb', { egg })
    })
  }

  /** Called by the tomb room when the player walks back out. */
  leaveTomb(egg: number) {
    this.entering = false
    const id = `egg-${egg}`
    const fresh = !this.progress.seen.includes(id)
    if (fresh) this.progress.seen.push(id)
    this.scene.setVisible(true)
    this.scene.setVisible(true, 'hud')
    this.scene.resume('hud')
    this.scene.resume()
    this.cameras.main.fadeIn(300, 10, 6, 8)
    this.warned = 2
    if (fresh) {
      const found = [1, 2, 3].filter(n => this.progress.seen.includes(`egg-${n}`)).length
      this.hud.toast(t('secretFound', { count: String(found) }))
      audio.success('medium')
      this.save()
    }
  }

  /** The wall whose top Hiba stands on while Nalshou waits below, if any. */
  private haulable() {
    const hiba = this.actors.hiba, dog = this.actors.nalshou
    if (this.active !== 'hiba' || !hiba.grounded) return -1
    return (this.def.boosts ?? []).findIndex((b, i) => !this.hauled[i]
      && Math.abs(hiba.x - px(b.haul)) < 50 && Math.abs(hiba.y - px(b.top)) < 8
      && Math.abs(dog.x - px(b.x)) < 150 && dog.y > hiba.y + 40)
  }

  /** Hiba hauls Nalshou up the wall by rope: he dangles, kicks and sways up to the top. */
  private haul(i: number) {
    const b = this.def.boosts![i], dog = this.actors.nalshou, hiba = this.actors.hiba
    this.hauled[i] = true
    this.hoisting = true
    const ropeX = px(b.haul) + 14, topY = px(b.top)
    dog.body.enable = false
    dog.body.setVelocity(0, 0)
    dog.play('nalshou-jump', true)
    dog.setFlipX(false)
    hiba.perform('push', 1.5)
    const rope = this.add.graphics().setDepth(7)
    const sway = { t: 0 }
    const hoist = { y: dog.y, x: dog.x }
    this.tweens.add({ targets: hoist, x: ropeX, duration: 250, ease: 'Sine.easeOut' })
    this.tweens.add({
      targets: hoist, y: topY, duration: 1250, delay: 250, ease: 'Sine.easeInOut',
      onUpdate: () => {
        sway.t += 0.16
        dog.setPosition(hoist.x + Math.sin(sway.t) * 3, hoist.y)
        dog.setAngle(Math.sin(sway.t * 0.9) * 9)
        // Legs kick as he is pulled; a little dust shakes loose from the wall.
        dog.play(Math.floor(sway.t * 2) % 2 ? 'nalshou-jump' : 'nalshou-fall', true)
        rope.clear().lineStyle(3, 0xd9a441, 1).lineBetween(hiba.x + 8, hiba.y - 30, dog.x, dog.y - 26)
        if (Math.random() < 0.2) this.puff(px(b.wall) + 4, dog.y - 20, 0xd8c4a0, 6)
      },
      onComplete: () => {
        rope.destroy()
        dog.setAngle(0)
        dog.place(ropeX, topY)
        dog.perform('happy', 0.9)
        this.puff(dog.x, dog.y - 10)
        this.hoisting = false
        this.hud.toast(t('hauled'))
        audio.success('medium')
      },
    })
  }

  private diggable() {
    if (this.leader.who !== 'nalshou' || !this.leader.grounded) return undefined
    return this.digSpots.find(d => !this.progress.dug.includes(d.tag)
      && Math.abs(this.leader.x - px(d.x)) < 56 && Math.abs(this.leader.y - this.floorAt(d.x)) < 6)
  }

  private nearKarim(tile: number) {
    return Math.abs(this.leader.x - px(tile)) < 44 && Math.abs(this.leader.y - this.floorAt(tile)) < 40
  }

  /** Whether the context button has something to do. */
  get canInteract() {
    const hiba = this.actors?.hiba
    if (!hiba) return false
    const crate = this.active === 'hiba'
      && this.crates.some(c => Math.abs(hiba.x - c.x) < 34 && Math.abs(hiba.y - c.y) < 6)
    return crate || !!this.diggable() || this.haulable() >= 0 || this.nearTomb() >= 0 || this.nearKarim(this.def.goal)
  }

  private updateTimers(dt: number) {
    this.warned -= dt
    if (this.digging) {
      this.digTime -= dt
      if (this.digTime <= 0) {
        this.progress.dug.push(this.digging.tag)
        this.digging.mound.setVisible(false)
        const tag = this.items.find(i => i.id === this.digging!.tag)!
        tag.hidden = false
        tag.sprite.setVisible(!tag.taken)
        this.digging = null
        this.hud.toast(t('dugUp'))
        audio.success('medium')
        this.save()
      }
    }
    if (this.focusTime > 0) {
      this.focusTime -= dt
      const alpha = this.focusTime < 2.5 ? 0.35 + 0.65 * Math.abs(Math.sin(this.focusTime * 8)) : 1
      this.hiddenViews.forEach(v => v.setAlpha(alpha))
      if (this.focusTime <= 0) {
        this.hiddenViews.forEach(v => this.setLedge(v, false, 0))
        this.items.filter(i => i.hidden && i.kind === 'hiba').forEach(i => i.sprite.setVisible(false))
      }
    }
  }

  private checkWorld() {
    const leader = this.leader
    const wet = (a: Actor) => this.def.water.some(w => a.x > px(w.from) && a.x < px(w.to))

    if (leader.y > (wet(leader) ? 372 : 440)) return this.hurt(wet(leader) ? 'splashed' : 'slipped')
    this.updateGates()

    const box = leader.body
    for (const item of this.items) {
      if (item.taken || !item.sprite.visible) continue
      const near = item.sprite.x > box.x - 12 && item.sprite.x < box.right + 12
        && item.sprite.y > box.y - 14 && item.sprite.y < box.bottom + 8
      if (!near) continue
      if (item.kind !== leader.who) {
        if (this.warned <= 0) { this.hud.toast(t(item.kind === 'hiba' ? 'onlyHiba' : 'onlyNalshou')); this.warned = 4 }
        continue
      }
      item.taken = true
      this.progress.collected.push(item.id)
      this.tweens.killTweensOf(item.sprite)
      this.tweens.add({ targets: item.sprite, y: item.sprite.y - 30, scale: 1.6, alpha: 0, duration: 500 })
      this.puff(item.sprite.x, item.sprite.y, 0xffd75a, 30)
      audio.success('small')
      this.save()
      const note = this.def.notes?.[item.id]
      if (note && !this.progress.seen.includes(note)) this.say(note, t('teta'), lines(note))
    }

    this.def.lanterns.forEach((x, i) => {
      // Jumping past a lantern counts too, so a checkpoint is hard to miss.
      const height = this.floorAt(x) - leader.y
      if (i <= this.progress.checkpoint || Math.abs(leader.x - px(x)) > 20 || height < -6 || height > 120) return
      this.progress.checkpoint = i
      this.lanterns.forEach((l, j) => {
        if (j > i) return
        l.image.setTexture('lantern-on')
        l.light?.setVisible(true)
      })
      this.puff(px(x), this.floorAt(x) - 22, 0xffd75a, 28)
      this.hud.toast(t('checkpoint'))
      audio.success('small')
      this.save()
    })

    if (this.hud.blocking) return
    for (const hint of this.def.hints) {
      if (!this.progress.seen.includes(hint.id) && Math.abs(leader.x - px(hint.x)) < 24 && leader.grounded) {
        this.say(hint.id, hint.speaker ? t(hint.speaker) : '', lines(hint.id))
        return
      }
    }
    for (const k of this.def.karim) {
      if (k.say && !this.progress.seen.includes(k.say) && this.nearKarim(k.x)) this.say(k.say, t(this.def.guide), lines(k.say))
    }
    if (this.nearKarim(this.def.goal) && leader.grounded && this.warned <= 0) this.finish()
  }

  private updateGates() {
    const actors = [this.actors.hiba, this.actors.nalshou]
    for (const gate of this.gates) {
      const { def } = gate
      if (this.progress.gates.includes(def.id)) continue
      if (actors.some(a => this.onPlate(a, def.latch))) {
        this.progress.gates.push(def.id)
        this.setGate(gate, true, true)
        this.waiting = false
        this.hud.toast(t('gateOpen'))
        audio.success('medium')
        this.save()
        continue
      }
      if (def.hold === undefined) continue
      const held = actors.some(a => this.onPlate(a, def.hold!))
      // Never close on someone standing in the doorway.
      const inside = actors.some(a => Math.abs(a.x - px(def.x)) < TILE / 2 + a.body.width / 2 + 2)
      if (held && !gate.open) { this.setGate(gate, true, true); audio.rumble(0.3); this.hud.toast(t('gateHeld')) }
      else if (!held && gate.open && !inside) { this.setGate(gate, false, true); audio.rumble(0.3) }
    }
  }

  // ---------- events ----------

  private say(id: string, speaker: string, text: string[], done?: () => void) {
    if (id && !this.progress.seen.includes(id)) this.progress.seen.push(id)
    this.leader.body.setVelocityX(0)
    this.hud.dialogue(speaker, text, done)
  }

  private setGate(gate: GateState, open: boolean, animate: boolean) {
    gate.open = open
    ;(gate.zone.body as Phaser.Physics.Arcade.StaticBody).enable = !open
    const y = this.floorAt(gate.def.x) - (open ? 300 : 0), alpha = open ? 0.2 : 1
    this.tweens.killTweensOf(gate.view)
    if (animate) this.tweens.add({ targets: gate.view, y, alpha, duration: open ? 700 : 450, ease: 'Sine.easeInOut' })
    else gate.view.setPosition(gate.view.x, y).setAlpha(alpha)
  }

  private clearFlock(flock: FlockState) {
    this.progress.flocks.push(flock.def.id)
    flock.birds.forEach((bird, i) => {
      this.tweens.killTweensOf(bird)
      this.tweens.add({
        targets: bird, x: bird.x + (i - 2) * 70, y: -40, duration: 900 + i * 80, delay: 150,
        onComplete: () => bird.destroy(),
      })
    })
    this.setLedge(flock.view, true, 1)
    this.hud.toast(t('pigeonsGone'))
    audio.success('medium')
    this.save()
  }

  private setLedge(view: Phaser.GameObjects.Container, solid: boolean, alpha: number) {
    const zone = view.getData('zone') as Phaser.GameObjects.Zone
    ;(zone.body as Phaser.Physics.Arcade.StaticBody).enable = solid
    view.setAlpha(alpha)
  }

  private puff(x: number, y: number, colour = 0xfff2d2, spread = 20) {
    for (let i = 0; i < 6; i++) {
      const dot = this.add.circle(x, y, spread < 15 ? 2 : 3, colour).setDepth(8)
      const angle = (i / 6) * Math.PI * 2
      this.tweens.add({
        targets: dot, x: x + Math.cos(angle) * spread, y: y + Math.sin(angle) * spread * (spread < 20 ? 0.35 : 1),
        alpha: 0, duration: 350, ease: 'Cubic.easeOut', onComplete: () => dot.destroy(),
      })
    }
  }

  private ring(x: number, y: number) {
    const circle = this.add.circle(x, y, 8).setStrokeStyle(2, 0x8ff5ff).setDepth(8)
    this.tweens.add({ targets: circle, scale: 3, alpha: 0, duration: 700, repeat: 2, onComplete: () => circle.destroy() })
  }

  private trail(x: number, y: number, toX: number, toY: number) {
    for (let i = 1; i <= 14; i++) {
      const k = i / 14
      const dot = this.add.circle(
        Phaser.Math.Linear(x, toX, k), Phaser.Math.Linear(y, toY, k) + Math.sin(i * 1.4) * 7, 3, 0xffd75a,
      ).setDepth(8).setAlpha(0)
      this.tweens.add({
        targets: dot, alpha: 1, duration: 200, delay: i * 70, hold: 900, yoyo: true,
        onComplete: () => dot.destroy(),
      })
    }
  }

  /** A mistake: a short fade, then back to the last lantern. */
  private hurt(reason: 'slipped' | 'splashed' | 'bumped' | 'taxi') {
    if (this.falling) return
    this.falling = true
    if (reason === 'splashed') { audio.splash(); this.puff(this.leader.x, 336, 0xd8fbff, 34) }
    else audio.thump()
    if (reason === 'bumped') this.cameras.main.shake(160, 0.008)
    this.physics.pause()
    const camera = this.cameras.main
    camera.fadeOut(280, 18, 10, 14)
    camera.once('camerafadeoutcomplete', () => {
      this.physics.resume()
      this.respawn()
      this.falling = false
      this.hud.toast(t(reason))
    })
  }

  respawn() {
    const cp = this.progress.checkpoint
    const tile = cp >= 0 ? this.def.lanterns[cp] : this.def.start
    const x = px(tile), y = this.floorAt(tile)
    this.digging = null
    this.waiting = false
    this.airborne = 0
    this.hazards.clear()
    this.taxi?.reset()
    this.platforms.forEach(p => p.restore())
    this.leader.place(x, y)
    this.partner.place(x - 32, y)
    this.follower.reset(this.partner, this.leader)
    this.swapQueued = 0
    this.look = 0
    this.cameras.main.scrollX = Phaser.Math.Clamp(x - this.scale.width / 2, 0, px(this.def.width) - this.scale.width)
    this.cameras.main.fadeIn(350, 18, 10, 14)
  }

  /** Pause-menu recovery: also puts unsolved crates back where they started. */
  returnToLantern() {
    this.def.crates.forEach((c, i) => { if (this.unsolved(this.crates[i], c)) this.crates[i].x = px(c.x) })
    this.falling = false
    this.physics.resume()
    this.respawn()
  }

  save() {
    this.progress.crates = this.crates.map(c => Math.round(c.x))
    saveProgress(this.def.id, this.progress)
  }

  private finish() {
    const partner = this.partner
    // Every postcard piece and paw tag must be found before the chapter can end.
    const missing = [...this.def.postcards, ...this.def.tags].filter(i => !this.progress.collected.includes(i.id))
    if (missing.length) {
      if (this.warned <= 0) { this.hud.toast(t('needCollect', { count: String(missing.length) })); this.warned = 4 }
      return
    }
    if (Math.abs(partner.x - this.leader.x) > 220) {
      if (this.warned <= 0) { this.hud.toast(t('needPartner', { name: t(partner.who), guide: t(this.def.guide) })); this.warned = 4 }
      return
    }
    this.warned = 4
    this.say('', t(this.def.guide), lines(this.def.ending), () => {
      this.ending = true
      this.cameras.main.fadeOut(500, 31, 18, 12)
      this.cameras.main.once('camerafadeoutcomplete', () => {
        this.scene.pause('hud')
        this.scene.setVisible(false, 'hud')
        this.scene.launch('mosaic')
        this.scene.pause()
        this.scene.setVisible(false)
      })
    })
  }

  snapshot() {
    const view = (a: Actor) => ({
      x: Math.round(a.x), y: Math.round(a.y), grounded: a.grounded, low: a.low, hanging: !!a.hanging,
    })
    return {
      level: this.def.id, active: this.active, waiting: this.waiting,
      hiba: view(this.actors.hiba), nalshou: view(this.actors.nalshou),
      crates: this.crates.map(c => Math.round(c.x)), night: +this.atmosphere.night.toFixed(2),
      platforms: this.platforms.map(p => ({ x: Math.round(p.rect.x), y: Math.round(p.rect.y), solid: p.solid })),
      barrels: this.hazards.barrels.map(b => Math.round(b.image.x)), progress: this.progress,
    }
  }
}
