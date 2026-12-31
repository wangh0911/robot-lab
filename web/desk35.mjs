import { Family as Base, orders } from './family35.mjs'
import { scenario as baseScenario, presets as basePresets, rooms, room, validate } from './home35.mjs'
import { viewer } from './render35.mjs'
import { editor, $, map, say, exportFile, readFile } from './editor35.mjs'
import { localVoice } from './home-controls.mjs'
import { api, jpeg } from './open32.mjs'
const charging = document.body.dataset.lab === '36' ? await import('./desk36.mjs') : null
const Family = charging?.Mission36 ?? Base,
  scenario = charging?.lab ?? baseScenario,
  presets = charging?.modes ?? basePresets
const version = charging ? 36 : 35,
  ns = 'xiaoli' + version,
  memoryKey = ns + '.memorized',
  sceneKey = ns + '.room'
let h,
  cfg,
  rev = 0,
  changed = true,
  history = null,
  playing = false,
  pos = 0,
  previous = 0,
  lastView = 0,
  saved,
  dirty = false,
  external = false,
  ready = false,
  done = false
const request = () => (changed = true)
const view = viewer($('stage'), $('backend'), request, charging?.buildStation)
const tip = (t) => say('tip', t)
for (const [id, name] of Object.entries(presets)) $('preset').add(new Option(name, id))
function storage(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    tip('浏览器空间不足，请导出 JSON 保存')
  }
}
function lock() {
  const busy = h.active,
    replay = history != null
  for (const id of [
    'edit',
    'preset',
    'seed',
    'n',
    'shuffle',
    'arm',
    'query',
    'apply',
    'useMemory',
    'online',
    'key',
    'workspace',
    'set',
    'unset',
    'clear',
    'readReplay',
  ])
    $(id).disabled = busy
  $('run').disabled = busy || !!h.result || replay || external
  $('consent').disabled = $('run').disabled
  $('pause').disabled = !busy || replay
  say('pause', h.paused ? '继续' : '暂停')
  $('play').disabled = h.tape.length < 2
  $('live').disabled = !replay || external
  $('seek').disabled = h.tape.length < 2
  $('replayFile').disabled = h.tape.length < 2
  $('n').disabled = busy || cfg.id !== 'soak'
  charging?.lock(h, external, replay)
  say('play', playing ? '暂停回放' : replay ? '播放' : '回放')
}
function planText() {
  const entries = cfg.orders
  say(
    'plan',
    cfg.id === 'soak' && entries.length > 1
      ? entries.length + ' 趟 · 左右臂轮换 · 客厅 ⇄ 书房'
      : entries
          .map(
            (o, i) =>
              i +
              1 +
              '　' +
              (cfg.tray ? '共抬托盘' : o.query + (o.arm === '双臂' ? ' + 青色方盒' : '')) +
              ' → ' +
              rooms[o.to] +
              ' · ' +
              o.arm,
          )
          .join('　 /　'),
  )
  say('headline', presets[cfg.mode36 ?? cfg.id] || '自定义家庭')
  $('query').value =
    entries.length <= 6 ? entries.map((o) => '把' + o.query + '送到' + rooms[o.to]).join('，') : ''
  $('arm').value = entries[0].arm
  $('seed').value = cfg.seed
  $('preset').value = cfg.mode36 ?? cfg.id
  charging?.fields(cfg)
}
function init(c) {
  const fresh = new Family(c)
  if (h) {
    voice.cancel()
    h.dispose()
  }
  cfg = fresh.cfg
  h = fresh
  rev++
  done = false
  history = null
  playing = false
  dirty = false
  external = false
  lastView = 0
  previous = 0
  $('online').checked = $('consent').checked = false
  $('seek').max = '0'
  $('seek').value = '0'
  planText()
  tip('授权仅对本次计划有效。Esc 随时急停。')
  lock()
  request()
}
charging?.controls(() => h, init, seek)
function preset() {
  const s = Math.max(1, Math.min(999999, Math.trunc(+$('seed').value) || version))
  const n = Math.max(1, Math.min(200, Math.trunc(+$('n').value) || 8))
  $('n').value = n
  init(scenario($('preset').value, s, n))
}
$('shuffle').onclick = () => {
  if (['random', 'clutter'].includes($('preset').value))
    $('seed').value = 1 + Math.floor(Math.random() * 999998)
  preset()
}
$('preset').onchange = () => {
  if (charging && $('preset').value === 'marathon') $('n').value = 128
  preset()
}
$('seed').onchange = preset
$('n').onchange = preset
$('reset').onclick = () => {
  if (h.active) h.stop()
  init(cfg)
}
function changePlan(q) {
  try {
    const c = structuredClone(cfg)
    c.orders = orders(q).map((o) => ({ ...o, arm: $('arm').value }))
    init(c)
    tip('计划已更新，请确认目标和交付房间。')
  } catch (e) {
    tip(e.message)
  }
}
$('query').oninput = $('arm').onchange = () => {
  dirty = true
  $('consent').checked = false
  tip('请先更新计划')
}
$('apply').onclick = () => changePlan($('query').value)
function run() {
  if (h.active || h.result || external || history != null) return
  if (dirty) return tip('指令已修改，请先更新计划')
  if (!$('consent').checked) return tip('请勾选本次任务的移物和返回范围')
  if ($('online').checked) {
    if (!ready) return tip('未检测到可用视觉配置，请连接后重试')
    if (cfg.orders.length > 6) return tip('联网模式最多 6 件，连续测试请关闭联网')
    h.remote = (f, q, signal) => api('', { image: jpeg(f), query: q }, signal)
  }
  if ($('useMemory').checked) Object.assign(h.memory, storage(memoryKey) || {})
  if (h.start()) {
    tip('任务进行中 · Esc 急停')
    lock()
    request()
  }
}
$('run').onclick = run
function stop() {
  if (!h) return
  if (h.active || (!h.result && !external)) {
    h.stop('急停锁定 · 重置后重新授权')
    h.saveFrame()
  }
  playing = false
  history = null
  if (external) history = 0
  $('consent').checked = false
  lock()
  request()
  tip('已停止，回放不会下发动作。')
}
$('stop').onclick = stop
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('editor').open) stop()
})
const voice = localVoice(
  () => ({ busy: h.active, epoch: rev }),
  (q) => {
    if (/停止|急停|停车/.test(q)) return stop()
    if (/^小[砾丽力]授权(执行任务|执行|配送)$/.test(q)) return run()
    if (charging?.returnCommand(q)) return $('home36').click()
    if (!h.active) changePlan(q)
  },
  '小砾，授权执行任务',
  charging?.returnCommand,
)
$('mic').onclick = voice.mic
$('pause').onclick = () => {
  h.paused = !h.paused
  lock()
  request()
}
$('cams').onclick = (e) => {
  if (e.target.tagName === 'BUTTON') {
    for (const b of $('cams').children) b.classList.toggle('on', b === e.target)
    view.view(e.target.textContent)
  }
}
function seek(k) {
  if (h.active) h.paused = true
  history = pos = Math.max(0, Math.min(h.tape.length - 1, k))
  playing = false
  lock()
  request()
}
$('play').onclick = () => {
  const before = playing
  if (history == null || history === h.tape.length - 1) seek(0)
  playing = !before
  lock()
  request()
}
$('seek').oninput = (e) => seek(+e.target.value)
$('live').onclick = () => {
  history = null
  playing = false
  lock()
  request()
}
$('clear').onclick = () => {
  localStorage.removeItem(memoryKey)
  h.memory = {}
  request()
}
function info() {
  return {
    schema: ns + '/1',
    config: cfg,
    ...charging?.report(h),
    events: h.events,
    ledger: h.ledger,
    state: h.state,
    stats: h.drive35.summary(),
    memory: h.memory,
  }
}
$('report').onclick = () => exportFile('report' + version + '.json', info())
$('replayFile').onclick = () => exportFile('replay' + version + '.json', { ...info(), tape: h.tape })
$('readReplay').onclick = () =>
  readFile('.json', async (file) => {
    const data = JSON.parse(await file.text()),
      c = validate(data.config)
    if (
      data.schema !== ns + '/1' ||
      !Array.isArray(data.tape) ||
      !data.tape.length ||
      data.tape.length > 180000 ||
      !Array.isArray(data.events) ||
      !Array.isArray(data.ledger)
    )
      throw Error('无效回放')
    for (const f of data.tape) {
      if (
        ![
          f.time,
          f.p.x,
          f.p.y,
          f.p.a,
          f.pose.x,
          f.odo.y,
          f.pan,
          f.tilt,
          f.stats.meanMm,
          f.stats.encoderMm,
          f.stats.distance,
          f.force,
          ...f.roll,
          ...f.arms.flatMap((a) => [a.angle, a.gap, a.slide]),
          ...f.items.flat(),
        ].every(Number.isFinite) ||
        f.items.length !== c.items.length ||
        f.arms.length !== 2 ||
        f.leg.length > 160 ||
        f.actors.length > 18 ||
        f.leg.some(
          (t) => !Number.isFinite(t.x) || !Number.isFinite(t.y) || Math.abs(t.x) > 10 || Math.abs(t.y) > 10,
        )
      )
        throw Error('回放帧不符合场景')
    }
    charging?.checkTape(data)
    init(c)
    charging?.restore(h, data)
    h.tape = data.tape
    h.events = data.events
    h.ledger = data.ledger
    external = true
    seek(0)
    tip('已载入只读回放，未启动控制器。')
  })
editor(
  () => cfg,
  (c) => {
    init(c)
    save(sceneKey, c)
    tip('场景已在本机保存，下载 JSON 可长期留存。')
  },
  charging?.drawStation,
)
async function status(key) {
  try {
    const data = await api(
      key === undefined ? '' : '/session',
      key === undefined ? null : { key, workspace: $('workspace').value.trim() },
    )
    ready = data.ready
    say(
      'cloudStatus',
      (ready ? '已配置 · ' : '尚未配置 · ') +
        data.host +
        ' / ' +
        data.model +
        '。仅发送仿真视角，可能产生费用。',
    )
  } catch (e) {
    ready = false
    say('cloudStatus', e.message)
  }
}
$('set').onclick = () => {
  const k = $('key').value.trim()
  $('key').value = ''
  status(k)
}
$('unset').onclick = () => {
  $('key').value = ''
  $('online').checked = false
  status('')
}
function show() {
  const replay = history != null,
    stored = h.tape[replay ? history : h.tape.length - 1],
    f = charging && !replay ? { ...stored, time: h.time, energy: h.telemetry() } : stored
  view.draw(cfg, f)
  map($('map'), cfg, f, null, replay ? [] : h.drive35.beams)
  charging?.display(h, f, replay)
  $('seek').max = h.tape.length - 1
  $('seek').value = replay ? history : h.tape.length - 1
  say(
    'flag',
    (replay ? '回放 · ' : h.paused ? '已暂停 · ' : '') + room(f.p) + '　/　' + (replay ? f.state : h.state),
  )
  say('time', f.time.toFixed(1) + ' s')
  say('travel', f.stats.distance.toFixed(1) + ' m')
  say('error', f.stats.meanMm.toFixed(2) + ' mm')
  say('raw', f.stats.encoderMm.toFixed(1) + ' mm')
  say('avoid', f.stats.waits + ' / ' + f.stats.replans)
  say('force', f.force.toFixed(2) + ' N')
  say('score', '交付 ' + f.jobs + '　归位 ' + f.stats.restored)
  say('network', h.remote ? '联网 ' + h.calls + ' / 12' : '本地离线')
  const ev = h.events
    .filter((t) => !replay || t.time <= f.time + 0.001)
    .slice(-5)
    .reverse()
  $('events').replaceChildren(
    ...ev.map((o) => {
      const el = document.createElement('div'),
        s = document.createElement('span')
      s.textContent = Number(o.time).toFixed(1) + ' s'
      el.append(s, document.createTextNode(o.text))
      return el
    }),
  )
  const items = Object.entries(h.memory).map(
    ([key, t]) => key + ' · ' + t.room + ' (' + Number(t.x).toFixed(2) + ', ' + Number(t.y).toFixed(2) + ')',
  )
  say('mem', replay ? '回放模式不写入位置记忆' : items.join(' ／ ') || '尚无记录，发现物品后自动更新。')
  say('localize', '雷达 ' + f.stats.scans + ' 帧　/　视觉标记 ' + f.stats.fixes + ' 帧')
  if (saved !== (replay ? null : h.frame)) {
    saved = replay ? null : h.frame
    const ctx = $('eye').getContext('2d')
    ctx.clearRect(0, 0, 640, 400)
    if (replay) {
      say('seen', '回放只记录姿态和决策，不保存摄像头图像。')
      say('sensor', '只读')
    } else {
      const a = h.frame
      ctx.putImageData(new ImageData(a.rgba, a.w, a.h), 0, 0)
      ctx.lineWidth = 3
      ctx.strokeStyle = '#42fbd4'
      if (charging && h.onTrip && h.mark) charging.camera(h.mark, ctx)
      else {
        for (const g of h.hits) ctx.strokeRect(...g.rect)
        say('sensor', a.aux ? '辅助视角' : '头部 RGB-D')
        say(
          'seen',
          '最近观测 · ' +
            (h.hits.map((g) => g.name).join('、') || '无可靠候选') +
            '　自遮挡 ' +
            ((100 * a.masked) / 256000).toFixed(1) +
            '%',
        )
      }
    }
  }
  lock()
}
function frame(now) {
  const delta = Math.min(150, now - (previous || now))
  previous = now
  const rate = parseFloat($('rate').value)
  if (playing) {
    pos += (delta * 0.001 * rate) / 0.12
    history = Math.min(h.tape.length - 1, Math.floor(pos))
    if (history === h.tape.length - 1) playing = false
    request()
  } else if (h.active && !h.paused) {
    const start = performance.now()
    const limit = h.parkStep ? Math.min(65, Math.ceil(delta * rate * 0.07)) : Math.ceil((delta * rate) / 5)
    for (let i = 0; i < limit && h.active; i++) {
      if (h.pending && !h.resumeCloud) break
      const parked = !!h.parkStep
      h.tick()
      if (parked !== !!h.parkStep) break
      if (i % 16 === 0 && performance.now() - start > 34) break
    }
    if (!h.onTrip && !h.pending && !h.picking && h.cruising && h.time - lastView > 1.5) {
      h.snap()
      lastView = h.time
    }
    request()
  }
  if (h.result && !done) {
    done = true
    $('consent').checked = false
    if (h.result === 'ok') {
      save(memoryKey, h.memory)
      tip('任务完成，可回放、导出或重置。')
    } else tip(h.state)
    request()
  }
  if (changed) {
    changed = false
    show()
  }
  requestAnimationFrame(frame)
}
try {
  const restored = storage(sceneKey)
  init(restored ? validate(restored) : scenario())
} catch {
  init(scenario())
}
status()
requestAnimationFrame(frame)
