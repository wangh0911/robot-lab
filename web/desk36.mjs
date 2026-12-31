import { $, say } from './editor35.mjs'
import { faults, powerConfig } from './energy36.mjs'
import { station, ID } from './station36.mjs'
export { buildStation } from './station36.mjs'
export { Mission36, modes, lab } from './mission36.mjs'
const keys = ['soc', 'health', 'target', 'ambient', 'offset', 'yaw']
export const returnCommand = (q) => /^小[砾丽力](回桩充电|返回充电桩)$/.test(q)
export function controls(get, init, seek) {
  $('moment36').onclick = () => {
    const tape = get().tape
    const idx = tape.findIndex((f) => f.energy.stage === '识别')
    if (idx < 0) return say('tip', '当前记录中没有对接画面。')
    seek(idx)
  }
  for (const [id, name] of Object.entries(faults)) $('fault36').add(new Option(name, id))
  $('set36').onclick = () => {
    try {
      const c = structuredClone(get().cfg)
      c.energy = powerConfig({
        ...Object.fromEntries(keys.map((k) => [k, $(k).valueAsNumber])),
        fault: $('fault36').value,
      })
      init(c)
      say('tip', '能源参数已更新，请重新授权。')
    } catch (e) {
      say('tip', e.message)
    }
  }
  $('home36').onclick = () =>
    say('tip', get().requestCharge() ? '已记录回桩请求，将在空手且安全时执行。' : '当前无需补电或暂不能回桩')
}
export function fields(cfg) {
  for (const k of keys) $(k).value = cfg.energy[k]
  $('fault36').value = cfg.energy.fault
  $('n').value = cfg.orders.length
}
export function lock(h, external, replay) {
  $('moment36').disabled = h.active || !h.cycles.length
  $('report').disabled = external
  $('replayFile').disabled = external || h.tape.length < 2
  for (const k of [...keys, 'fault36', 'set36']) $(k).disabled = h.active
  $('n').disabled = h.active || !['soak', 'marathon'].includes(h.cfg.mode36 ?? h.cfg.id)
  $('home36').disabled = !h.active || h.onTrip || h.paused || external || replay || h.requested
}
export function report(h) {
  return {
    powerLog: h.powerLog,
    cycles: h.cycles,
    profile: h.profile,
    energy: h.telemetry(),
    residualWh: h.pack.balance,
  }
}
export function checkTape(d) {
  let last = -1
  const bad = () => {
    throw Error('能源记录缺失或无效')
  }
  if (
    !Array.isArray(d.powerLog) ||
    !Array.isArray(d.cycles) ||
    !Array.isArray(d.profile) ||
    d.profile.some((t) => !Array.isArray(t) || ![t[0], t[1]].every(Number.isFinite)) ||
    d.powerLog.some((t) => !Number.isFinite(t.time) || typeof t.text !== 'string')
  )
    bad()
  for (const { time, energy: e } of d.tape) {
    if (
      time < last ||
      !e ||
      ![
        e.soc,
        e.mins,
        e.eta,
        e.range,
        e.temp,
        e.wh,
        e.a,
        e.v,
        e.w,
        e.used,
        e.input,
        e.budget?.threshold,
      ].every(Number.isFinite) ||
      e.soc < 0 ||
      e.soc > 100 ||
      (e.contact &&
        (![e.contact.mm, e.contact.gap, e.contact.yaw].every(Number.isFinite) ||
          e.contact.pair?.length !== 2 ||
          !e.contact.pair[0] ||
          !e.contact.pair[1])) ||
      (e.budget.required !== null && ![e.budget.distance, e.budget.required].every(Number.isFinite)) ||
      (e.on && (!e.contact?.closed || e.mark?.code !== ID || e.a >= 0))
    )
      bad()
    last = time
  }
}
export function restore(h, d) {
  for (const key of ['profile', 'cycles', 'powerLog']) h[key] = d[key]
}
export function camera(m, g) {
  g.strokeRect(m.l - 10, m.y - 48, m.r - m.l + 20, 96)
  say('sensor', '头部 RGB-D')
  say(
    'seen',
    '桩码 ' + m.code + ' · 距离 ' + m.range.toFixed(3) + ' m · 横偏 ' + (m.cross * 1000).toFixed(1) + ' mm',
  )
}
function plot(h, f, color) {
  const g = $('spark').getContext('2d'),
    w = 320,
    height = 90
  g.clearRect(0, 0, w, height)
  g.strokeStyle = '#537472'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, 70)
  g.lineTo(w, 70)
  g.stroke()
  g.beginPath()
  const point = (t, v) => g.lineTo(4 + (t * 312) / Math.max(1, f.time), 86 - v * 0.82)
  point(0, h.cfg.energy.soc)
  for (const [time, soc] of h.profile) {
    if (time > f.time) break
    point(time, soc)
  }
  point(f.time, f.energy.soc)
  g.strokeStyle = color
  g.lineWidth = 4
  g.stroke()
  g.beginPath()
  g.arc(4 + (f.time * 312) / Math.max(1, f.time), 86 - f.energy.soc * 0.82, 4, 0, Math.PI * 2)
  g.fillStyle = color
  g.fill()
}
const phases = ['返航', '识别', '精对准', '验触', '恒流', '续接']
export function display(h, f, replay) {
  const e = f.energy,
    c = e.contact,
    b = e.budget
  const ink = e.stage === '锁停' ? '#ff9886' : e.on ? '#73eac0' : e.soc < 25 ? '#ffc06a' : '#8ee0ea'
  $('gauge').style.setProperty('--pct', e.soc + '%')
  $('gauge').style.setProperty('--ink', ink)
  say('pct', e.soc.toFixed(1) + '%')
  say('phase36', e.stage)
  say('capacity36', e.wh.toFixed(2) + ' Wh')
  say('forecastTitle', e.on ? '距补电完成' : '预计至保护线')
  say('minutes36', (e.on ? e.eta : e.mins).toFixed(1) + ' 分')
  say('range36', e.on ? '目标 ' + h.cfg.energy.target + '%' : '行驶约 ' + Math.round(e.range) + ' m')
  say('watts36', Math.abs(e.w).toFixed(1) + ' W')
  say('volts36', e.v.toFixed(2) + ' V · ' + e.a.toFixed(2) + ' A')
  say('temp36', e.temp.toFixed(1) + ' °C')
  say('reserve36', '返航线 ' + (100 * b.threshold).toFixed(1) + '%')
  say('supply36', e.on ? e.mode + '充电中' : e.stage === '锁停' ? '已隔离锁停' : '供电已断开')
  const bits = $('contact36').children
  ;[c?.pair[0].ok, c?.pair[1].ok, e.mark?.code === ID].forEach((v, i) => bits[i].classList.toggle('ok', !!v))
  bits[2].textContent = e.mark?.code || '视觉编码'
  say(
    'alignment36',
    c
      ? '横偏 ' + c.mm.toFixed(2) + ' mm · 纵偏 ' + c.gap.toFixed(2) + ' mm · 偏航 ' + c.yaw.toFixed(2) + '°'
      : '双触点闭合并停稳后，才允许补电。',
  )
  say(
    'budget36',
    e.atPlug
      ? '静止时加速仿真 · 每步最多 1 秒'
      : b.required == null
        ? '暂无可行返航路线'
        : '至引导点 ' + b.distance.toFixed(2) + ' m · 预计需留 ' + b.required.toFixed(2) + ' Wh',
  )
  const index = ['恒压', '待电', '断开'].includes(e.stage)
    ? 4
    : e.stage === '重试'
      ? 2
      : e.stage === '离桩'
        ? 5
        : phases.indexOf(e.stage)
  Array.from($('steps36').children).forEach(
    (el, i) =>
      (el.className =
        i === index ? 'current' : i < index || (e.trips && ['作业', '完成'].includes(e.stage)) ? 'done' : ''),
  )
  say('count36', '回桩 ' + e.trips + ' 次')
  say('ledger36', '负载 ' + e.used.toFixed(2) + ' Wh　桩端输入 ' + e.input.toFixed(2) + ' Wh')
  $('events36').replaceChildren(
    ...h.powerLog
      .filter((t) => t.time <= f.time + 0.001)
      .slice(-4)
      .reverse()
      .map((t) => {
        const el = document.createElement('div')
        el.textContent = Math.round(t.time) + ' s　' + t.text
        return el
      }),
  )
  plot(h, f, ink)
  drawStation($('map'), h.cfg, e.on)
}
export function drawStation(canvas, cfg, on = false) {
  const box = station(powerConfig(cfg.energy)),
    g = canvas.getContext('2d')
  const scale = canvas.width / 8
  g.save()
  g.setTransform(scale, 0, 0, -scale, 0, canvas.height)
  g.fillStyle = on ? '#21c297' : '#215773'
  g.fillRect(box.x - 0.05, box.y, 0.18, box.h)
  g.fillStyle = '#ffdf79'
  g.fillRect(box.x, box.y + 0.09, 0.045, 0.27)
  g.restore()
}
