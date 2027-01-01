import { viewer } from './render35.mjs'
import { buildStation } from './station36.mjs'
import { symptoms, bayNames } from './mission37.mjs'
import { rooms } from './home35.mjs'
const $ = (k) => document.getElementById(k),
  say = (k, t) => ($(k).textContent = t)
let s,
  scene,
  key,
  dirty = false,
  busy = false,
  redraw = true,
  online = false,
  previous
const v = viewer($('stage'), $('backend'), () => (redraw = true), buildStation)
const time = (n) =>
  'D' +
  (1 + Math.floor(n / 86400)) +
  ' ' +
  [Math.floor(n / 3600) % 24, Math.floor(n / 60) % 60].map((x) => String(x).padStart(2, '0')).join(':')
const status = {
  ready: '待授权',
  run: '作业中',
  paused: '已暂停',
  rebuild: '核验断点',
  recover: '重启保护',
  done: '计划完成',
  stop: '急停锁定',
  help: '等待协助',
}
const messages = {
  ready: '请核对排程。授权包括本次计划内的取送、自动回桩和空载脱困。',
  run: '后台运行中。转动视角可查看细节，遇到危险按 Esc 急停。',
  paused: '模拟时钟冻结，点击继续作业。',
  recover: '模拟输出已隔离。重新授权后将重建上次断点，核对交付与夹持状态。',
  rebuild: '正在重建虚拟世界，核对通过后续接。可随时急停。',
  done: '所有往返任务完成。可导出记录或生成新计划。',
  help: '已停止作业。确认求助仅标记已读，不会解锁。',
  stop: '本次计划已锁停，禁止自动续行。',
}
for (const [k, label] of Object.entries(symptoms))
  $('fault').add(new Option(k === 'mix' ? '综合演练 · 移桩与脱困' : label, k))
function list(k, rows, fallback) {
  const root = $(k)
  root.replaceChildren()
  for (const [t, txt, right, active] of rows) {
    const el = document.createElement('div')
    el.className = 'entry' + (active ? ' current' : '')
    const before = document.createElement('span')
    before.textContent = t
    el.append(before, document.createTextNode(txt))
    if (right) {
      const e = document.createElement('em')
      e.textContent = right
      el.append(e)
    }
    root.append(el)
  }
  if (!rows.length) {
    const p = document.createElement('p')
    p.textContent = fallback
    root.append(p)
  }
}
function lock() {
  $('speed').disabled = busy || !online
  $('phone').disabled = busy || !online
  $('pair').disabled = busy || !online || !s.nets.length || !!s.pair
  $('off').disabled = busy || !online
  const active = ['run', 'paused', 'rebuild', 'recover'].includes(s.mode)
  for (const el of $('config').elements) el.disabled = !online || busy || active
  $('apply').disabled = !online || busy || active || !!(s.alarm && !s.alarm.ack)
  $('start').disabled = dirty || busy || !online || !['ready', 'paused', 'recover'].includes(s.mode)
  $('pause').disabled = busy || !online || s.mode !== 'run'
  $('cut').disabled = busy || !online || !['run', 'paused'].includes(s.mode)
  $('stop').disabled = !active || !online
  say('start', s.mode === 'recover' ? '核验并授权续接' : s.mode === 'paused' ? '▶ 继续作业' : '▶ 授权执行')
  $('ack').disabled = !!s.alarm?.ack || !online
  say('ack', s.alarm?.ack ? '已确认收到' : '确认求助')
}
function draw() {
  const { mode, info, alarm, job, power: p } = s
  const link = s.id + ':' + s.done
  if (key !== link) {
    key = link
    scene = s.config
    redraw = true
  }
  if (previous !== s.id) {
    previous = s.id
    dirty = false
    for (const [id, k] of Object.entries({
      preferred: 'preferred',
      fault: 'fault',
      days: 'days',
      frequency: 'frequency',
      initial: 'soc',
      soh: 'health',
      bay: 'bay',
    }))
      $(id).value = Math.round(s.options[k]) || s.options[k]
  }
  if (s.frame && scene && (redraw || mode === 'run' || s.frame.time !== draw.last || mode !== draw.mode)) {
    v.draw(scene, s.frame)
    redraw = false
    draw.last = s.frame.time
    draw.mode = mode
  }
  say('link', '●　本机在线')
  say('title', job ? job.id + '　客厅 ⇄ ' + rooms[job.to] : '长期自主作业')
  say(
    'flag',
    status[mode] +
      '　/　' +
      (alarm?.text ||
        (mode === 'rebuild'
          ? Math.round((100 * s.replay) / Math.max(1, s.steps)) + '%'
          : mode === 'recover'
            ? '等待重新授权'
            : info?.state || '全屋配送')),
  )
  say('message', dirty ? '参数已编辑，请先生成新计划。' : messages[mode])
  say('clock', time(s.clock))
  say('elapsed', '共 ' + s.options.days + ' 天 · 休眠快进')
  say('progress', s.delivered + ' / ' + s.total)
  say('rounds', '已完成 ' + s.done + ' 组往返')
  say('soc', p.soc.toFixed(1) + '%')
  say('thermal', (p.on ? '补电中 · ' : '') + p.temp.toFixed(1) + ' °C')
  say('efc', '已结算 ' + p.efc.toFixed(3) + ' 个等效循环')
  list('energy', [
    [
      '容量',
      ((5.2 * p.health) / 100).toFixed(3) + ' Ah',
      '模拟内阻 ' + (85 * (100 / p.health) ** 1.4).toFixed(1) + ' mΩ',
    ],
    [
      '能耗',
      '作业 ' + p.usage.toFixed(2) + ' Wh · 休眠 ' + p.sleepWh.toFixed(2) + ' Wh',
      '桩端输入 ' + p.cumulativeInput.toFixed(2) + ' Wh',
    ],
    [
      '策略',
      p.health < 70
        ? '暂停派单，检修电池'
        : p.health < 80
          ? '限速至 80% · 36% 主动返航 · 补至 75%'
          : '32% 主动返航 · 补至 85%',
    ],
  ])
  say('health', p.health.toFixed(2) + '%')
  say('policy', s.policy)
  $('speed').value = String(s.speed)
  $('alarm').hidden = !alarm
  if (alarm) {
    say('reason', alarm.text)
    say(
      'why',
      alarm.job +
        ' · ' +
        time(alarm.at) +
        (alarm.held ? ' · 请先处理夹持物' : ' · 已锁停') +
        ' · ' +
        (alarm.ack ? '已收到回执' : '等待回执'),
    )
  }
  const diag = info?.diag || [],
    probes = info?.probes || []
  say('detected', diag.length + ' 条')
  list(
    'diagnosis',
    diag
      .slice(-6)
      .reverse()
      .map((d) => [d.code, d.text, d.mm ? d.mm.toFixed(1) + ' mm' : '']),
    '监测左右履带速度与机械臂行程偏差。',
  )
  say('known', '记忆 · ' + bayNames[info?.bay || 0])
  list(
    'probes',
    probes.map((d) => [bayNames[d.bay], d.readings.at(-1) || d.skip || '接近中', d.readings.length + ' 帧']),
    '低电时先复查记忆位置，再依次扫描其他候选位。',
  )
  say('number', s.queue.length + ' 组待完成')
  const queue = [...s.queue].sort((a, b) =>
    a.id === job?.id ? -1 : b.id === job?.id ? 1 : a.release - b.release || b.rank - a.rank,
  )
  list(
    'queue',
    queue
      .slice(0, 5)
      .map((q) => [
        time(q.release),
        rooms[q.to] + ' 往返',
        q.id === job?.id ? status[mode] : ['', '普通', '定时', '优先'][q.rank],
        q.id === job?.id,
      ]),
    '本次计划已全部验收。',
  )
  say('boots', '重启 ' + s.reboots + ' 次')
  list(
    'logs',
    s.logs.slice(0, 5).map((t) => [time(t.time), t.text]),
    '进度将保存在本机。服务重启后需重新授权。',
  )
  const nets = s.nets.join()
  if ($('address').dataset.nets !== nets) {
    $('address').dataset.nets = nets
    $('address').replaceChildren(...s.nets.map((ip) => new Option(ip, ip)))
  }
  $('pair').disabled = !s.nets.length || !!s.pair
  $('connected').hidden = !s.pair
  if (s.pair && $('copy').value !== s.pair.url) {
    $('copy').value = $('url').href = s.pair.url
    $('qr').hidden = !s.pair.image
    if (s.pair.image) $('qr').src = s.pair.image
  } else if (!s.pair) {
    $('copy').value = ''
    $('url').removeAttribute('href')
    $('qr').removeAttribute('src')
  }
  lock()
}
let epoch = 0
async function refresh() {
  const token = ++epoch
  try {
    const r = await fetch('/api37/status', { signal: AbortSignal.timeout(6000) })
    if (!r.ok) throw Error('服务异常')
    const data = await r.json()
    if (token !== epoch) return
    s = data
    online = true
    draw()
  } catch (e) {
    if (token !== epoch) return
    online = false
    say('link', '●　连接中断')
    say('message', '本机服务无响应，当前是最后一次采样。请检查后台进程。')
    if (s) lock()
    console.error(e)
  }
}
async function act(cmd, data = {}) {
  if (!s || (busy && cmd !== 'stop')) return
  busy = true
  lock()
  try {
    const r = await fetch('/api37/' + cmd, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: s.id, ...data }),
    })
    const res = await r.json()
    if (!r.ok) throw Error(res.error)
    await refresh()
  } catch (e) {
    if ($('mobile').open) say('response', e.message)
    else window.alert(e.message)
  } finally {
    busy = false
    lock()
  }
}
$('config').oninput = () => {
  dirty = true
  lock()
}
$('config').onsubmit = (e) => {
  e.preventDefault()
  const val = (k) => +$(k).value
  act('config', {
    options: {
      preferred: val('preferred'),
      days: val('days'),
      frequency: val('frequency'),
      fault: $('fault').value,
      soc: val('initial'),
      health: val('soh'),
      bay: val('bay'),
    },
  })
}
for (const k of ['start', 'pause', 'cut', 'stop']) $(k).onclick = () => act(k)
window.onkeydown = (e) => {
  if (e.key === 'Escape' && !$('mobile').open && !$('stop').disabled) act('stop')
}
$('speed').onchange = (e) => act('speed', { value: +e.target.value })
$('ack').onclick = () => act('ack', { alarm: s.alarm.id })
$('cams').onclick = (e) => {
  if (e.target.tagName !== 'BUTTON') return
  for (const b of $('cams').children) b.classList.toggle('on', b === e.target)
  v.view(e.target.textContent)
}
$('phone').onclick = () => {
  say('response', s?.nets.length ? '' : '未发现可用的家庭局域网 IPv4 地址')
  $('mobile').showModal()
}
$('close').onclick = () => $('mobile').close()
$('pair').onclick = () => act('pair', { address: $('address').value })
$('off').onclick = () => act('unpair')
$('copy').onclick = () => $('copy').select()
async function poll() {
  if (!busy) await refresh()
  setTimeout(poll, s?.mode === 'run' ? 65 : 420)
}
function animate() {
  if (redraw && scene && s?.frame) {
    v.draw(scene, s.frame)
    redraw = false
  }
  requestAnimationFrame(animate)
}
animate()
poll()
