// Development only: exposes game state and, with ?autoplay, plays chapter 1 through the game's input actions.
import Phaser from 'phaser'
import type { Who } from '../game/actor'
import { Action, controls } from '../game/input'
import { TILE } from '../game/level'
import { newProgress, saveProgress } from '../game/save'
import type { HudScene } from '../scenes/HudScene'
import type { LevelScene } from '../scenes/LevelScene'
import type { MosaicScene } from '../scenes/MosaicScene'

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
        level: game.scene.isActive('level') || game.scene.isPaused('level') ? level().snapshot() : null,
      }),
      reset: () => { saveProgress(newProgress()); game.scene.stop('hud'); game.scene.stop('mosaic'); game.scene.stop('level'); game.scene.start('title') },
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
  if (!params.has('autoplay')) return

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
    if (status === 'waiting' && game.scene.isActive('title')) {
      saveProgress(newProgress())
      steps = route()
      log = []
      status = 'running'
      const title = game.scene.getScene('title')
      title.scene.start('level')
      title.scene.launch('hud')
      return
    }
    if (status !== 'running') return
    const held = new Set<Action>()
    if (game.scene.isActive('mosaic')) {
      const mosaic = game.scene.getScene('mosaic') as MosaicScene
      stepTime += dt
      if (stepTime > 0.4 && mosaic.order.length) {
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
    if (!game.scene.isActive('level') || !level().actors) return
    const hud = game.scene.getScene('hud') as HudScene
    if (hud.blocking) {
      if (Math.floor((time += dt) * 3) % 2 === 0) held.add('jump')
    } else if (steps.length) {
      time += dt
      stepTime += dt
      if (level().leader.y > 430 && !log.at(-1)?.startsWith('fell')) log.push(`fell during ${steps[0][0]}`)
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
