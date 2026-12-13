// Development only: exposes game state and, with ?autoplay or ?autoplay=damascus, plays a level through the game's input actions.
import Phaser from 'phaser'
import type { Who } from '../game/actor'
import { Action, controls } from '../game/input'
import { LevelId, LEVELS, TILE } from '../game/level'
import { markStorySeen, newProgress, saveProgress } from '../game/save'
import type { HudScene } from '../scenes/HudScene'
import type { LevelScene } from '../scenes/LevelScene'
import type { MosaicScene } from '../scenes/MosaicScene'
import type { StoryScene } from '../scenes/StoryScene'

type Step = (level: LevelScene, held: Set<Action>, time: number) => boolean

const px = (t: number) => t * TILE
let log: string[] = []

/** Walk to a tile, jumping when the take-off tiles in `jumps` are crossed. */
function go(to: number, jumps: number[] = [], extra: Action[] = []): Step {
  const pending = [...jumps]
  let dir = 0, holdUntil = 0
  return (level, held, time) => {
    const a = level.leader
    dir ||= Math.sign(px(to) - a.x) || 1
    if ((px(to) - a.x) * dir <= 0 && (a.grounded || a.low)) return true
    if ((px(to) - a.x) * dir > 0) held.add(dir > 0 ? 'right' : 'left')
    extra.forEach(e => held.add(e))
    if (pending.length && (a.x - px(pending[0])) * dir >= 0 && a.grounded) {
      pending.shift()
      holdUntil = time + 0.6
    }
    if (time < holdUntil) held.add('jump')
    if (a.hanging && Math.floor(time * 4) % 2 === 0) held.add('jump')
    return false
  }
}
const press = (action: Action, seconds = 0.1): Step => {
  let end = 0
  return (_, held, time) => {
    end ||= time + seconds
    held.add(action)
    return time >= end
  }
}
const wait = (seconds: number): Step => {
  let end = 0
  return (_, __, time) => { end ||= time + seconds; return time >= end }
}
const swapTo = (who: Who): Step => {
  let phase = 0
  return (level, held) => {
    if (level.active === who) return true
    if (phase++ % 20 < 4) held.add('swap')
    return false
  }
}

/** Waits until the level reaches a state, such as a raft arriving. */
const until = (ready: (level: LevelScene) => boolean): Step => level => ready(level)
const raft = (index: number, level: LevelScene) => ({ x: level.platforms[index].rect.x / TILE, y: level.platforms[index].rect.y })
/** Like go, but also jumps over any barrel rolling close ahead. */
function dodge(to: number): Step {
  const walk = go(to)
  let holdUntil = 0
  return (level, held, time) => {
    const a = level.leader
    if (a.grounded && level.hazards.barrels.some(b => b.image.x > a.x && b.image.x - a.x < 62)) holdUntil = time + 0.5
    if (time < holdUntil) held.add('jump')
    return walk(level, held, time)
  }
}

/** Fails the run unless the collectible has been picked up. */
const has = (id: string): Step => level => level.progress.collected.includes(id)

const route = (): [string, Step][] => [
  ['courtyard steps', go(15)], ['first postcard', go(22, [15.2, 18.8, 21.6])],
  ['lantern 1', go(29)], ['gap 1', go(44, [39.2])], ['swap for tag 1', swapTo('nalshou')],
  ['walk to tag 1', go(46)], ['has tag 1', has('tag-1')], ['swap back', swapTo('hiba')], ['gap 2', go(55, [49.2])],
  ['swap to Nalshou', swapTo('nalshou')], ['crawl to latch', go(61, [], ['down'])],
  ['crawl out', go(64.8, [], ['down'])], ['to crate', go(69.5)],
  ['swap to Hiba', swapTo('hiba')], ['reach crate', go(71.5)], ['push crate', go(76.3)],
  ['step back', go(74)], ['onto crate and wall', go(80.5, [75.4, 76.9])],
  ['swap to Nalshou 2', swapTo('nalshou')], ['Nalshou back off', go(73.5)], ['Nalshou up', go(81, [75.2, 77])],
  ['swap to Hiba 2', swapTo('hiba')], ['balcony postcard', go(83.4, [82.3])], ['off balcony', go(88)],
  ['drop down', go(95)], ['swap to Nalshou 3', swapTo('nalshou')], ['approach pigeons', go(96.5)],
  ['bark', press('ability')], ['pigeons leave', wait(1.2)], ['cross awning', go(108, [97.5, 102.4])],
  ['reach mound', go(112)], ['settle', wait(0.4)], ['dig', press('interact')], ['digging', wait(1.6)], ['collect tag 2', go(113.5)], ['back to tag 2', go(111)], ['has tag 2', has('tag-2')],
  ['souq lantern', go(121)], ['high route and sprint jump', go(143.6, [124.6, 129.2, 136.4])],
  ['settle after jump', wait(0.5)], ['has tag 3', has('tag-3')], ['down to focus', go(148)], ['swap to Hiba 3', swapTo('hiba')],
  ['bring Hiba', go(147.6)], ['focus', press('ability')], ['focus shows', wait(0.8)],
  ['hidden platform', go(150.4, [148.6])], ['hidden postcard', go(151.8, [150.5])],
  ['has every postcard', level => ['card-1', 'card-2', 'card-3'].every(id => level.progress.collected.includes(id))],
  ['to Umm Karim', go(173)],
]

const damascusRoute = (): [string, Step][] => [
  ['first roofs', go(24, [17.6])], ['up step', go(34, [27.6])], ['third roof', go(42, [35.7])],
  ['plank 1', go(48, [44.6])], ['plank 2', go(51.8, [48.6])], ['postcard 1 and plank 3', go(57, [52])],
  ['off planks', go(63, [57.6])], ['has card 1', has('card-1')],
  ['barrel lane', dodge(81)], ['swap Nalshou', swapTo('nalshou')], ['to awning', dodge(79.8)],
  ['onto awning', go(83.5, [80])], ['has tag 1', has('tag-1')], ['swap Hiba', swapTo('hiba')],
  ['to ramp', dodge(93)], ['ramp', go(99, [94.8])], ['river edge', go(100.8)],
  ['raft arrives', until(l => raft(0, l).x < 103.15)], ['board raft', go(104.3)], ['ride', until(l => raft(0, l).x > 107.7)],
  ['pier and postcard 2', go(114.4, [104])], ['reach for card', press('jump', 0.6)], ['land', wait(0.8)], ['has card 2', has('card-2')],
  ['pier edge', go(115.4)], ['raft 2 arrives', until(l => raft(1, l).x < 118.2)], ['board raft 2', go(119.4, [115.4])],
  ['ride 2', until(l => raft(1, l).x > 123.7)], ['ashore', go(131, [119])],
  ['halfway', go(134)], ['swap Nalshou 2', swapTo('nalshou')], ['to hold plate', go(137.1)], ['settle', wait(0.5)],
  ['swap Hiba 2', swapTo('hiba')], ['through gate', go(148)], ['latched', until(l => l.progress.gates.includes('watergate'))],
  ['to crate', go(154.6)], ['push crate', go(160.4)], ['step back', go(158)], ['onto roof', go(165, [159.4, 160.9])],
  ['swap Nalshou 3', swapTo('nalshou')], ['back off', go(157)], ['Nalshou up', go(165, [159.2, 161])],
  ['to mound', go(168)], ['settle 2', wait(0.4)], ['dig', press('interact')], ['digging', wait(1.6)], ['pick up tag', go(167.8)], ['has tag 2', has('tag-2')],
  ['dark edge', go(171.4)], ['bark', press('ability')], ['pigeons leave', wait(1.2)],
  ['swap Hiba 3', swapTo('hiba')], ['Hiba to edge', go(171.4)], ['focus', press('ability')], ['focus shows', wait(0.8)],
  ['awning', go(175.6, [171.5])], ['hidden 1', go(180.6, [176.5])], ['hidden 2', go(185.6, [181.5])],
  ['across', go(192.5, [186.5])], ['swap Nalshou 4', swapTo('nalshou')], ['lift edge', go(196.8)],
  ['lift low', until(l => raft(2, l).y > 270)], ['board lift', go(200.5, [197.6])], ['lift high', until(l => raft(2, l).y < 163)],
  ['high roof', go(206, [200.5])], ['to plank', go(210.8)], ['bark at swifts', press('ability')], ['swifts go', wait(0.5)],
  ['swap Hiba 4', swapTo('hiba')], ['Hiba to edge 2', go(210.8)], ['focus 2', press('ability')], ['focus 2 shows', wait(0.8)],
  ['crumbling gap', go(215, [211.6])], ['over', go(220, [215])], ['has card 3', has('card-3')],
  ['swap Nalshou 5', swapTo('nalshou')], ['roof edge', go(225.4)], ['mover near', until(l => raft(3, l).x < 227.15)],
  ['board mover', go(228.5, [225.5])], ['ride 3', until(l => raft(3, l).x > 232.7)], ['has tag 3', has('tag-3')],
  ['last roof', go(240, [234])], ['drop', go(248.5)], ['last barrels', dodge(264)],
]

const petraRoute = (): [string, Step][] => [
  ['road', go(25, [19.6])], ['step 2', go(33, [27.6])], ['has card 3', has('card-3')], ['step 3', go(41, [35.6])],
  ['down', go(50, [44.6])],
  ['to paw mark', go(56.5)], ['settle together', wait(0.9)], ['leg up', go(60.5, [58.2])], ['settle on top', wait(0.4)],
  ['haul', press('interact')], ['hauled', until(l => l['hauled'][0])], ['crumbling steps', go(86, [69.6, 74.3, 78.9, 83.1])], ['has card 1', has('card-1')],
  ['boulder lane', dodge(114)], ['to the crate wall', go(118, [113.6])],
  ['to crate', go(142.6)], ['push crate', go(148.4)], ['step back', go(146)], ['onto ledge', go(153, [147.4, 148.9])],
  ['swap Nalshou', swapTo('nalshou')], ['back off', go(145)], ['Nalshou up', go(153, [147.2, 148.9])],
  ['to mound', go(155)], ['settle', wait(0.4)], ['dig', press('interact')], ['digging', wait(1.6)], ['pick up tag', go(154.8)], ['has tag 2', has('tag-2')],
  ['swap Hiba', swapTo('hiba')], ['ledge edge', go(159.6)], ['lift arrives', until(l => raft(0, l).x < 161.15)], ['board lift', go(162.3, [159.9])],
  ['ride', until(l => raft(0, l).x > 165.7)], ['pier and postcard 2', go(172.8, [168.6])], ['reach for card', press('jump', 0.6)],
  ['land', wait(0.8)], ['has card 2', has('card-2')], ['pier edge', go(173.4)], ['lift 2 arrives', until(l => raft(1, l).x < 176.2)],
  ['board lift 2', go(177.4, [173.4])], ['ride 2', until(l => raft(1, l).x > 181.7)], ['ashore', go(190, [184.6])],
  ['rock', go(204, [198.6])], ['down', go(214, [207.6])],
  ['enter the tomb', press('interact', 0.1)], ['secret room read', until(l => l.progress.seen.includes('egg-3'))], ['back out', wait(0.8)],
  ['to paw mark 2', go(223.5)], ['settle together 2', wait(0.9)], ['leg up 2', go(227.5, [225.2])], ['settle on top 2', wait(0.4)],
  ['haul 2', press('interact')], ['hauled 2', until(l => l['hauled'][1])], ['into the road', go(241)], ['swap for the fight', swapTo('nalshou')],
  ['bark at every charge', (l, held) => {
    const taxi = l['taxi']
    if (!taxi || ['sorry', 'gone'].includes(taxi.phase)) return true
    if (taxi.stoppable && (l.leader.x - taxi.car.x) * taxi.dir < 260) held.add('ability')
    return false
  }],
  ['taxi gives up', until(l => ['sorry', 'gone'].includes(l['taxi']?.phase ?? ''))], ['driver apologises', wait(4)],
  ['to Hamdan', dodge(270)],
]

export function install(game: Phaser.Game) {
  const params = new URLSearchParams(location.search)
  const level = () => game.scene.getScene('level') as LevelScene
  let steps: [string, Step][] = []
  let time = 0, stepTime = 0, status = 'off', swapPick: number | null = null

  Object.assign(window, {
    __OHMYGAME_PLAYTEST__: {
      snapshot: () => ({
        scenes: game.scene.getScenes(true).map(s => s.scene.key),
        autoplay: { status, step: steps[0]?.[0], log },
        story: game.scene.isActive('story') ? (({ shot, line }) => ({ shot, line }))(game.scene.getScene('story') as StoryScene) : null,
        level: game.scene.isActive('level') || game.scene.isPaused('level') ? level().snapshot() : null,
      }),
      reset: () => { saveProgress('tutorial', newProgress()); saveProgress('damascus', newProgress()); saveProgress('petra', newProgress()); markStorySeen(false); game.scene.stop('story'); game.scene.stop('hud'); game.scene.stop('mosaic'); game.scene.stop('level'); game.scene.start('title') },
    },
  })
  // ?mosaic opens the mini game directly for visual checks.
  if (params.has('mosaic')) {
    game.events.on(Phaser.Core.Events.PRE_STEP, function open() {
      if (!game.scene.isActive('title')) return
      game.events.off(Phaser.Core.Events.PRE_STEP, open)
      game.scene.getScene('title').scene.start('mosaic')
    })
  }
  // ?story=<shot> opens a cinematic at one shot for visual checks; &reel=road picks the interlude.
  if (params.has('story')) {
    game.events.on(Phaser.Core.Events.PRE_STEP, function open() {
      if (!game.scene.isActive('title')) return
      game.events.off(Phaser.Core.Events.PRE_STEP, open)
      const reel = (params.get('reel') ?? undefined) as 'opening' | 'road' | undefined
      game.scene.getScene('title').scene.start('story', { reel, shot: Number(params.get('story')) })
    })
  }
  if (!params.has('autoplay')) return

  const asked = params.get('autoplay')
  const id: LevelId = asked === 'damascus' || asked === 'petra' ? asked : 'tutorial'
  status = 'waiting'
  // Background test browsers throttle animation frames, so the bot drives the game on a steady 60 Hz clock.
  const frame = 1000 / 60
  const clock = new MessageChannel()
  let next = performance.now()
  clock.port1.onmessage = () => {
    if (game.isRunning) {
      game.loop.sleep()
      for (let i = 0; i < 8 && performance.now() >= next; i++, next += frame) game.step(next, frame)
      if (performance.now() - next > 500) next = performance.now()
    }
    clock.port2.postMessage(0)
  }
  clock.port2.postMessage(0)
  game.events.on(Phaser.Core.Events.PRE_STEP, () => {
    const dt = 1 / 60
    // The first-launch story is not part of a level run.
    if (status === 'waiting' && game.scene.isActive('story')) {
      markStorySeen(true)
      game.scene.getScene('story').scene.start('title')
      return
    }
    if (status === 'waiting' && game.scene.isActive('title')) {
      saveProgress(id, newProgress())
      steps = id === 'petra' ? petraRoute() : id === 'damascus' ? damascusRoute() : route()
      // &from=<step>&lantern=<n> resumes a run at that step from that checkpoint, with earlier puzzles solved.
      const from = steps.findIndex(s => s[0] === params.get('from'))
      if (from >= 0) {
        const def = LEVELS[id]
        saveProgress(id, {
          ...newProgress(), checkpoint: Number(params.get('lantern')), gates: def.gates.map(g => g.id),
          flocks: def.flocks.map(f => f.id), dug: def.digs.map(d => d.tag), crates: def.crates.map(c => px(c.wall) - 18),
          collected: [...def.postcards, ...def.tags].map(c => c.id), seen: [def.intro, ...def.hints.map(h => h.id)],
        })
        steps = steps.slice(from)
      }
      log = []
      status = 'running'
      const title = game.scene.getScene('title')
      title.scene.start('level', { id })
      title.scene.launch('hud')
      return
    }
    if (status !== 'running') return
    const held = new Set<Action>()
    if (game.scene.isActive('mosaic')) {
      const mosaic = game.scene.getScene('mosaic') as MosaicScene
      stepTime += dt
      if (mosaic.scene.isActive() && stepTime > 0.4 && mosaic.order.length) {
        stepTime = 0
        const wrong = mosaic.order.findIndex((p, i) => p !== i)
        if (wrong >= 0) {
          swapPick = mosaic.order.indexOf(wrong)
          const tiles = mosaic.children.list.filter(o => o instanceof Phaser.GameObjects.Image && o.input) as Phaser.GameObjects.Image[]
          tiles[wrong].emit('pointerup')
          tiles[swapPick].emit('pointerup')
        } else { status = 'done'; log.push('mosaic solved') }
      }
      return
    }
    // Secret rooms close on a tap, so tap on and off.
    if (game.scene.isActive('tomb')) {
      controls.set('bot', Math.floor((time += dt) * 2) % 2 ? ['interact'] : [])
      return
    }
    if (!game.scene.isActive('level') || !level().actors) return
    const hud = game.scene.getScene('hud') as HudScene
    if (hud.blocking) {
      if (Math.floor((time += dt) * 3) % 2 === 0) held.add('jump')
    } else if (steps.length) {
      time += dt
      stepTime += dt
      if (level().snapshot() && level().leader.y > 370 && !log.at(-1)?.startsWith('fell')) log.push(`fell during ${steps[0][0]}`)
      if (steps[0][1](level(), held, time)) {
        log.push(`${steps[0][0]} ok`)
        steps.shift()
        stepTime = 0
      } else if (stepTime > 20) {
        status = 'stuck'
        log.push(`${steps[0][0]} STUCK ${JSON.stringify(level().snapshot())}`)
        controls.set('bot', [])
        return
      }
    }
    controls.set('bot', held)
  })
}
