import Phaser from 'phaser'
import { Actor, idleIntent, Intent, Who, World } from '../game/actor'
import { audio } from '../game/audio'
import { Follower } from '../game/follower'
import { controls } from '../game/input'
import { GROUND, Ledge, level, TILE } from '../game/level'
import { loadProgress, newProgress, Progress, saveProgress } from '../game/save'
import { lines, t } from '../game/text'
import type { HudScene } from './HudScene'

interface Item { id: string; kind: Who; sprite: Phaser.GameObjects.Image; taken: boolean; hidden: boolean }

const px = (tiles: number) => tiles * TILE
const rect = (o: Phaser.GameObjects.GameObject) => {
  const b = (o as unknown as { body: Phaser.Physics.Arcade.StaticBody }).body
  return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height)
}

export class LevelScene extends Phaser.Scene implements World {
  actors!: Record<Who, Actor>
  active: Who = 'hiba'
  waiting = false
  progress!: Progress
  private follower!: Follower
  private walls: Phaser.Geom.Rectangle[] = []
  private gate!: Phaser.GameObjects.Container
  private gateZone!: Phaser.GameObjects.Zone
  private crate!: Phaser.Types.Physics.Arcade.ImageWithDynamicBody
  private items: Item[] = []
  private lanterns: Phaser.GameObjects.Image[] = []
  private pigeons: Phaser.GameObjects.Image[] = []
  private pigeonLedge!: Phaser.GameObjects.Container
  private hidden!: Phaser.GameObjects.Container
  private focusTime = 0
  private digging = 0
  private mound!: Phaser.GameObjects.Ellipse
  private backgrounds: { sprite: Phaser.GameObjects.TileSprite; factor: number }[] = []
  private souq!: Phaser.GameObjects.TileSprite
  private swapHeld = 0
  private warned = 0
  private ending = false

  constructor() { super('level') }

  private get hud() { return this.scene.get('hud') as HudScene }
  get leader() { return this.actors[this.active] }
  get partner() { return this.actors[this.active === 'hiba' ? 'nalshou' : 'hiba'] }

  create() {
    this.progress = loadProgress() ?? newProgress()
    if (this.progress.completed) this.progress = newProgress()
    this.walls = []
    this.items = []
    this.lanterns = []
    this.pigeons = []
    this.backgrounds = []
    this.active = 'hiba'
    this.waiting = false
    this.focusTime = this.digging = this.swapHeld = this.warned = 0
    this.ending = false

    this.physics.world.setBounds(0, -200, px(level.width), 760, true, true, false, false)
    this.createBackgrounds()
    const solid = this.physics.add.staticGroup()
    const oneWay = this.physics.add.staticGroup()

    for (const b of level.blocks) {
      const x = px(b.x), y = px(b.y), w = px(b.w)
      const h = b.h ? px(b.h) : 384 - y
      this.add.tileSprite(x, y, w, Math.min(64, h), `tile-${b.top}`).setOrigin(0)
      if (h > 64) this.add.tileSprite(x, y + 64, w, h - 64, `tile-${b.fill}`).setOrigin(0)
      this.add.rectangle(x, y, w, h).setOrigin(0).setStrokeStyle(1, 0x3a2318)
      const zone = this.add.zone(x + w / 2, y + h / 2, w, h)
      solid.add(zone)
      this.walls.push(new Phaser.Geom.Rectangle(x, y, w, h))
    }

    for (const [name, x] of level.scenery) {
      this.add.image(px(x), this.floorAt(x), name).setOrigin(0.5, 1)
    }
    this.add.image(px(83.5), px(3), 'lattice-balcony').setOrigin(0.5, 0).setDepth(-1)
    this.add.image(px(level.door), px(GROUND), 'arched-door').setOrigin(0.5, 1)

    const ledge = (l: Ledge) => {
      const art = this.add.tileSprite(0, 0, px(l.w), l.look === 'awning' ? 22 : 12, `tile-${l.look}`).setOrigin(0)
      const edge = this.add.rectangle(0, 0, px(l.w), 3, 0x3a2318).setOrigin(0)
      const view = this.add.container(px(l.x), px(l.y), [art, edge])
      const zone = this.add.zone(px(l.x + l.w / 2), px(l.y) + 6, px(l.w), 12)
      oneWay.add(zone)
      const body = zone.body as Phaser.Physics.Arcade.StaticBody
      body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false
      view.setData('zone', zone)
      return view
    }
    level.ledges.forEach(ledge)
    this.pigeonLedge = ledge(level.pigeons.awning)
    this.hidden = ledge(level.hiddenLedge)
    this.setLedge(this.hidden, false, 0)

    // Pigeons sit on the awning until Nalshou barks.
    this.setLedge(this.pigeonLedge, this.progress.pigeonsGone, this.progress.pigeonsGone ? 1 : 0.55)
    if (!this.progress.pigeonsGone) {
      const a = level.pigeons.awning
      for (let i = 0; i < 5; i++) {
        const bird = this.add.image(px(a.x) + 10 + i * 19, px(a.y) + 1, 'pigeon').setOrigin(0.5, 1).setFlipX(i % 2 === 0)
        this.tweens.add({ targets: bird, y: bird.y - 3, duration: 320 + i * 70, yoyo: true, repeat: -1 })
        this.pigeons.push(bird)
      }
    }

    this.createGate(solid)
    this.createItems()

    level.lanterns.forEach((x, i) => {
      const lit = i <= this.progress.checkpoint
      this.lanterns.push(this.add.image(px(x), this.floorAt(x), lit ? 'lantern-on' : 'lantern-off').setOrigin(0.5, 1))
    })
    for (const x of [level.karim.start, level.karim.souq, level.karim.end]) {
      const karim = this.add.sprite(px(x), this.floorAt(x), 'umm-karim').setOrigin(0.5, 1).play('umm-karim-idle')
      karim.setFlipX(true).setData('x', px(x))
    }

    const crateX = this.progress.crateX ?? px(level.crate.x)
    this.crate = this.physics.add.image(crateX, px(GROUND), 'crate') as Phaser.Types.Physics.Arcade.ImageWithDynamicBody
    this.crate.setOrigin(0.5, 1)
    this.crate.body.setSize(36, 34, false).setOffset((this.crate.width - 36) / 2, this.crate.height - 34)
    this.crate.body.setAllowGravity(false).setImmovable(true)

    const cp = this.progress.checkpoint
    const startX = px(cp >= 0 ? level.lanterns[cp] : level.start.x)
    const startY = this.floorAt(startX / TILE)
    const make = (who: Who, x: number) => new Actor(this, who, x, startY, this, () => {
      if (who === this.active) audio.jump()
    }).setDepth(5)
    this.actors = { hiba: make('hiba', startX), nalshou: make('nalshou', startX - 32) }
    this.actors.hiba.setDepth(6)
    for (const actor of Object.values(this.actors)) {
      this.physics.add.collider(actor, solid)
      this.physics.add.collider(actor, oneWay)
      this.physics.add.collider(actor, this.crate)
    }

    this.follower = new Follower(this, {
      stayPut: leader => leader.x > px(level.tunnel.from) && leader.x < px(level.tunnel.to) && leader.low,
      mayCatchUp: (f, l) => this.separatedBy(f, l) === false,
      caughtUp: f => this.puff(f.x, f.y - 16),
    })

    const camera = this.cameras.main
    camera.setBounds(0, 0, px(level.width), 360)
    camera.startFollow(this.leader, true, 0.12, 1)
    camera.roundPixels = true

    audio.startMusic()
    this.scale.on('resize', this.fit, this)
    this.events.once('shutdown', () => this.scale.off('resize', this.fit, this))
    this.fit()

    if (cp < 0 && !this.progress.seen.includes('intro')) {
      this.time.delayedCall(300, () => this.say('intro', t('karim'), lines('intro')))
    }
  }

  // ---------- construction ----------

  private createBackgrounds() {
    const add = (key: string, y: number, factor: number) => {
      const sprite = this.add.tileSprite(0, y, 860, 360, key).setOrigin(0).setScrollFactor(0).setDepth(-10)
      this.backgrounds.push({ sprite, factor })
      return sprite
    }
    add('bg-sky', 0, 0.1)
    add('bg-city', -30, 0.25)
    add('bg-courtyard', 62, 0.5)
    this.souq = add('bg-souq', 0, 0.5).setAlpha(0)
  }

  private fit() {
    this.backgrounds.forEach(b => b.sprite.setSize(this.scale.width, 360))
    this.cameras.main.setSize(this.scale.width, 360)
  }

  private createGate(solid: Phaser.Physics.Arcade.StaticGroup) {
    const x = px(level.gate.x), floor = px(GROUND)
    const wall = this.add.tileSprite(0, -floor, TILE, floor - 96, 'tile-wood-lattice').setOrigin(0.5, 0)
    const door = this.add.image(0, 0, 'arched-door').setOrigin(0.5, 1)
    this.gate = this.add.container(x, floor, [wall, door])
    this.gateZone = this.add.zone(x, (floor - 200) / 2, TILE, floor + 200)
    solid.add(this.gateZone)
    const plate = this.add.rectangle(px(level.plate.x), floor - 2, 26, 4, 0x6fe0d0).setStrokeStyle(1, 0x12433c)
    this.tweens.add({ targets: plate, alpha: 0.45, duration: 600, yoyo: true, repeat: -1 })
    if (this.progress.gateOpen) this.openGate(false)
  }

  private createItems() {
    const add = (id: string, kind: Who, x: number, y: number, hidden: boolean) => {
      const taken = this.progress.collected.includes(id)
      const sprite = this.add.image(px(x), px(y), kind === 'hiba' ? 'postcard-piece' : 'paw-tag').setDepth(4)
      sprite.setVisible(!taken && !hidden)
      this.tweens.add({ targets: sprite, y: sprite.y - 5, duration: 700, yoyo: true, repeat: -1 })
      this.items.push({ id, kind, sprite, taken, hidden })
    }
    level.postcards.forEach(c => add(c.id, 'hiba', c.x, c.y, c.hidden))
    level.tags.forEach(c => add(c.id, 'nalshou', c.x, c.y, c.id === 'tag-2' && !this.progress.dug))
    this.mound = this.add.ellipse(px(level.digSpot.x), px(GROUND), 34, 12, 0x8a5a34).setStrokeStyle(1, 0x3a2318)
    this.mound.setVisible(!this.progress.dug)
  }

  // ---------- world queries ----------

  solids() {
    const list = [...this.walls, rect(this.crate)]
    if (!this.progress.gateOpen) list.push(rect(this.gateZone))
    for (const view of [this.pigeonLedge, this.hidden]) {
      const zone = view.getData('zone') as Phaser.GameObjects.Zone
      if ((zone.body as Phaser.Physics.Arcade.StaticBody).enable) list.push(rect(zone))
    }
    for (const l of level.ledges) list.push(new Phaser.Geom.Rectangle(px(l.x), px(l.y), px(l.w), 12))
    return list
  }

  grabbable() { return this.walls }

  private floorAt(tileX: number) {
    const tops = level.blocks.filter(b => !b.h && tileX >= b.x && tileX < b.x + b.w).map(b => px(b.y))
    return tops.length ? Math.min(...tops) : px(GROUND)
  }

  /** True while an unsolved puzzle lies between the two characters. */
  private separatedBy(follower: Actor, leader: Actor) {
    const between = (tile: number) => (follower.x - px(tile)) * (leader.x - px(tile)) < 0
    if (!this.progress.gateOpen && between(level.gate.x)) return true
    if (follower.who === 'nalshou' && this.crate.x < px(level.crate.wall) - 40 && between(level.crate.wall)) return true
    if (!this.progress.pigeonsGone && between((level.pigeons.from + level.pigeons.to) / 2)) return true
    return false
  }

  // ---------- update ----------

  update(_: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000
    if (this.ending) return
    const frozen = this.hud.blocking

    if (!frozen && controls.pressed('pause')) return this.hud.openPause()
    if (!frozen) this.handleSwap(dt)

    const leader = this.leader, partner = this.partner
    const intent: Intent = frozen || this.digging > 0 ? idleIntent() : {
      move: controls.held('left') === controls.held('right') ? 0 : controls.held('left') ? -1 : 1,
      down: controls.held('down'), jump: controls.pressed('jump'), jumpHeld: controls.held('jump'),
    }
    leader.drive(intent, dt)
    partner.drive(frozen || this.waiting ? idleIntent() : this.follower.think(partner, leader, dt), dt)
    this.moveCrate(intent)
    leader.animate()
    partner.animate()

    if (!frozen) {
      if (controls.pressed('ability') && leader.grounded && leader.busy <= 0 && !leader.low) this.ability()
      if (controls.pressed('interact')) this.interact()
    }
    this.updateTimers(dt)
    this.checkWorld()
    this.scrollBackgrounds(dt)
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
      if (this.swapHeld < 0.55) this.swap()
      this.swapHeld = 0
    }
  }

  swap() {
    if (this.leader.climbing || this.digging > 0) return
    this.leader.body.setVelocityX(0)
    this.active = this.active === 'hiba' ? 'nalshou' : 'hiba'
    this.cameras.main.startFollow(this.leader, true, 0.12, 1)
    this.puff(this.leader.x, this.leader.y - this.leader.body.height - 6)
  }

  private moveCrate(intent: Intent) {
    const hiba = this.actors.hiba, crate = this.crate
    let speed = 0
    if (this.active === 'hiba' && intent.move && hiba.grounded && !hiba.low && Math.abs(hiba.y - crate.y) < 6) {
      const side = hiba.x < crate.x ? 1 : -1
      const gap = Math.abs(hiba.x - crate.x) - (hiba.body.width + crate.body.width) / 2
      const pushing = intent.move === side
      const pulling = !pushing && controls.held('interact')
      if (gap < 4 && (pushing || pulling)) {
        const next = crate.x + intent.move * 2
        if (next >= px(level.crate.min) && next <= px(level.crate.wall) - 18) {
          speed = intent.move * 60
          hiba.body.setVelocityX(speed)
          hiba.pushing = true
          if (pulling) { hiba.facing = side; hiba.setFlipX(side < 0) }
        }
      }
    }
    crate.body.setVelocityX(speed)
    crate.x = Phaser.Math.Clamp(crate.x, px(level.crate.min), px(level.crate.wall) - 18)
  }

  private ability() {
    const who = this.leader
    if (who.who === 'nalshou') {
      const birdsNear = !this.progress.pigeonsGone
        && Math.abs(who.x - px(level.pigeons.awning.x + 1.5)) < 240
      if (birdsNear) { who.perform('bark', 0.45); audio.bark(); this.clearPigeons(); return }
      const tag = this.items.filter(i => i.kind === 'nalshou' && !i.taken && Math.abs(i.sprite.x - who.x) < 520)
        .sort((a, b) => Math.abs(a.sprite.x - who.x) - Math.abs(b.sprite.x - who.x))[0]
      if (!tag) { who.perform('bark', 0.45); audio.bark(); return }
      who.perform('sniff', 1)
      audio.sniff()
      this.trail(who.x, who.y - 14, tag.sprite.x, tag.sprite.y)
    } else {
      who.perform('focus', 0.6)
      this.focusTime = 8
      this.setLedge(this.hidden, true, 1)
      this.items.filter(i => i.hidden && !i.taken && i.kind === 'hiba').forEach(i => i.sprite.setVisible(true))
      for (const i of this.items.filter(i => i.kind === 'hiba' && !i.taken)) {
        if (Math.abs(i.sprite.x - who.x) < 400) this.ring(i.sprite.x, i.sprite.y)
      }
    }
  }

  private interact() {
    const who = this.leader
    if (who.who === 'nalshou' && this.canDig()) {
      this.digging = 1.2
      who.perform('dig', 1.2)
    } else if (this.nearKarim(level.karim.end)) {
      this.finish()
    }
  }

  private canDig() {
    return !this.progress.dug && this.leader.who === 'nalshou' && this.leader.grounded
      && Math.abs(this.leader.x - px(level.digSpot.x)) < 56
  }

  private nearKarim(tile: number) { return Math.abs(this.leader.x - px(tile)) < 44 }

  /** Whether the context button has something to do. */
  get canInteract() {
    const hiba = this.actors?.hiba
    if (!hiba) return false
    const crate = this.active === 'hiba' && Math.abs(hiba.x - this.crate.x) < 34 && Math.abs(hiba.y - this.crate.y) < 6
    return crate || this.canDig() || this.nearKarim(level.karim.end)
  }

  private updateTimers(dt: number) {
    this.warned -= dt
    if (this.digging > 0) {
      this.digging -= dt
      if (this.digging <= 0) {
        this.progress.dug = true
        this.mound.setVisible(false)
        const tag = this.items.find(i => i.id === 'tag-2')!
        tag.hidden = false
        tag.sprite.setVisible(!tag.taken)
        this.hud.toast(t('dugUp'))
        audio.success('medium')
        this.save()
      }
    }
    if (this.focusTime > 0) {
      this.focusTime -= dt
      this.hidden.setAlpha(this.focusTime < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(this.focusTime * 8)) : 1)
      if (this.focusTime <= 0) {
        this.setLedge(this.hidden, false, 0)
        this.items.filter(i => i.hidden && i.kind === 'hiba').forEach(i => i.sprite.setVisible(false))
      }
    }
  }

  private checkWorld() {
    const leader = this.leader

    if (leader.y > 440) return this.respawn()
    const partner = this.partner
    if (partner.y > 440) {
      // A fallen partner never costs the player progress: it rejoins once the leader is on firm ground.
      if (leader.grounded) {
        partner.place(leader.x, leader.y)
        this.waiting = false
        this.puff(leader.x, leader.y - 16)
      } else {
        partner.setY(441)
        partner.body.reset(partner.x, 441)
      }
    }

    if (!this.progress.gateOpen) {
      const dog = this.actors.nalshou
      if (Math.abs(dog.x - px(level.plate.x)) < 20 && dog.y > px(GROUND) - 4) {
        this.openGate(true)
        this.hud.toast(t('gateOpen'))
        audio.success('medium')
        this.save()
      }
    }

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
      this.tweens.add({ targets: item.sprite, y: item.sprite.y - 30, alpha: 0, duration: 450 })
      audio.success('small')
      this.save()
    }

    level.lanterns.forEach((x, i) => {
      if (i <= this.progress.checkpoint || Math.abs(leader.x - px(x)) > 20 || !leader.grounded) return
      this.progress.checkpoint = i
      this.lanterns.forEach((l, j) => j <= i && l.setTexture('lantern-on'))
      this.hud.toast(t('checkpoint'))
      audio.success('small')
      this.save()
    })

    if (this.hud.blocking) return
    for (const hint of level.hints) {
      if (!this.progress.seen.includes(hint.id) && Math.abs(leader.x - px(hint.x)) < 24) {
        this.say(hint.id, '', lines(hint.id))
        return
      }
    }
    if (!this.progress.seen.includes('hintSouq') && this.nearKarim(level.karim.souq)) {
      this.say('hintSouq', t('karim'), lines('hintSouq'))
    }
    if (this.nearKarim(level.karim.end) && leader.grounded && this.warned <= 0) this.finish()
  }

  private scrollBackgrounds(dt: number) {
    const scroll = this.cameras.main.scrollX
    this.backgrounds.forEach(b => { b.sprite.tilePositionX = Math.round(scroll * b.factor) })
    const x = this.leader.x / TILE
    const target = x > level.souq.from && x < level.souq.to ? 1 : 0
    this.souq.setAlpha(Phaser.Math.Clamp(this.souq.alpha + Math.sign(target - this.souq.alpha) * dt * 2, 0, 1))
  }

  // ---------- events ----------

  private say(id: string, speaker: string, text: string[], done?: () => void) {
    if (id && !this.progress.seen.includes(id)) this.progress.seen.push(id)
    this.leader.body.setVelocityX(0)
    this.hud.dialogue(speaker, text, done)
  }

  private openGate(animate: boolean) {
    this.progress.gateOpen = true
    ;(this.gateZone.body as Phaser.Physics.Arcade.StaticBody).enable = false
    if (animate) this.tweens.add({ targets: this.gate, y: this.gate.y - 300, alpha: 0.2, duration: 900 })
    else this.gate.setPosition(this.gate.x, this.gate.y - 300).setAlpha(0.2)
  }

  private clearPigeons() {
    this.progress.pigeonsGone = true
    this.pigeons.forEach((bird, i) => {
      this.tweens.killTweensOf(bird)
      this.tweens.add({
        targets: bird, x: bird.x + (i - 2) * 70, y: -40, duration: 900 + i * 80, delay: 150,
        onComplete: () => bird.destroy(),
      })
    })
    this.setLedge(this.pigeonLedge, true, 1)
    this.hud.toast(t('pigeonsGone'))
    audio.success('medium')
    this.save()
  }

  private setLedge(view: Phaser.GameObjects.Container, solid: boolean, alpha: number) {
    const zone = view.getData('zone') as Phaser.GameObjects.Zone
    ;(zone.body as Phaser.Physics.Arcade.StaticBody).enable = solid
    view.setAlpha(alpha)
  }

  private puff(x: number, y: number) {
    for (let i = 0; i < 6; i++) {
      const dot = this.add.circle(x, y, 3, 0xfff2d2).setDepth(8)
      const angle = (i / 6) * Math.PI * 2
      this.tweens.add({
        targets: dot, x: x + Math.cos(angle) * 20, y: y + Math.sin(angle) * 20, alpha: 0, duration: 350,
        onComplete: () => dot.destroy(),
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

  respawn() {
    const cp = this.progress.checkpoint
    const x = px(cp >= 0 ? level.lanterns[cp] : level.start.x)
    const y = this.floorAt(x / TILE)
    this.digging = 0
    this.waiting = false
    this.leader.place(x, y)
    this.partner.place(x - 24, y)
    this.cameras.main.flash(250, 26, 18, 16)
  }

  /** Pause-menu recovery: also puts an unsolved crate back where it started. */
  returnToLantern() {
    if (this.crate.x < px(level.crate.wall) - 40) this.crate.x = px(level.crate.x)
    this.respawn()
  }

  save() {
    this.progress.crateX = Math.round(this.crate.x)
    saveProgress(this.progress)
  }

  private finish() {
    const partner = this.partner
    if (Math.abs(partner.x - this.leader.x) > 220) {
      if (this.warned <= 0) { this.hud.toast(t('needPartner', { name: t(partner.who) })); this.warned = 4 }
      return
    }
    this.warned = 4
    this.say('', t('karim'), lines('ending'), () => {
      this.ending = true
      this.scene.pause('hud')
      this.scene.setVisible(false, 'hud')
      this.scene.launch('mosaic')
      this.scene.pause()
    })
  }

  snapshot() {
    const view = (a: Actor) => ({
      x: Math.round(a.x), y: Math.round(a.y), grounded: a.grounded, low: a.low, hanging: !!a.hanging,
    })
    return {
      active: this.active, waiting: this.waiting, hiba: view(this.actors.hiba), nalshou: view(this.actors.nalshou),
      crateX: Math.round(this.crate.x), progress: this.progress,
    }
  }
}
