import { STATS, FEEL } from './actor'

/** Live tuning: values come from tuning.json (fetched at start) and from the Tune panel through window.__OHMYGAME_TUNING__. */
type Value = number | boolean
const apply: Record<string, (v: Value) => void> = {
  'hiba.runSpeed': v => { STATS.hiba.run = STATS.hiba.sprint = Number(v) },
  'hiba.jumpHeight': v => { STATS.hiba.jump = Number(v) },
  'hiba.acceleration': v => { STATS.hiba.accel = Number(v) },
  'nalshou.runSpeed': v => { STATS.nalshou.run = Number(v) },
  'nalshou.sprintSpeed': v => { STATS.nalshou.sprint = Number(v) },
  'nalshou.jumpHeight': v => { STATS.nalshou.jump = Number(v) },
  'feel.coyoteTime': v => { FEEL.coyote = Number(v) },
  'feel.jumpBuffer': v => { FEEL.buffer = Number(v) },
  'feel.apexFloat': v => { FEEL.apexFloat = Number(v) },
  'feel.shortHop': v => { FEEL.shortHop = !!v },
}

export function installTuning() {
  const w = window as unknown as { __OHMYGAME_TUNING__?: unknown }
  w.__OHMYGAME_TUNING__ = { set(id: string, value: Value) { apply[id]?.(value) } }
  fetch('tuning.json').then(r => r.json()).then((file: { values?: { id: string; value: Value }[] }) => {
    for (const { id, value } of file.values ?? []) apply[id]?.(value)
  }).catch(() => { /* defaults in code apply */ })
}
