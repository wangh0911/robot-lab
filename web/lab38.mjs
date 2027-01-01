import { viewer } from './render35.mjs'
import { buildStation } from './station36.mjs'
import { examples as previousExamples } from './plan38.mjs'
import { furnish } from './home38.mjs'
import { rooms } from './home35.mjs'
const $ = (k) => document.getElementById(k),
  say = (k, t) => ($(k).textContent = t)
const extra = document.body.dataset.edition === '39' ? await import('./lab39.mjs') : null
const examples = extra?.examples || previousExamples
let s,
  scene,
  key,
  dirty = false,
  busy = false,
  redraw = true,
  online = false,
  previous
const v = viewer($('stage'), $('backend'), () => (redraw = true), buildStation, furnish)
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
  ready: '请核对步骤，再授权本次任务及必要的返航保护。',
  run: '后台运行中。转动视角可查看细节，遇到危险按 Esc 急停。',
  paused: '模拟时钟冻结，点击继续作业。',
  recover: '模拟输出已隔离。重新授权后将重建上次断点，核对交付与夹持状态。',
  rebuild: '正在重建虚拟世界，核对通过后续接。可随时急停。',
  done: '已完成计划。可导出记录或生成新计划。',
  help: '已停止作业。确认求助仅标记已读，不会解锁。',
  stop: '本次计划已锁停，禁止自动续行。',
}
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
  extra?.lock(s, online && !busy)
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
  $('cloud').disabled ||= !s.vision.ready
  $('forget').disabled = busy || !online || !['ready', 'done'].includes(s.mode)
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
    extra?.reset(s)
    $('text').value = s.text
    $('cloud').checked = s.useVision
    for (const [k, v] of Object.entries(s.preferences))
      $(k)[$(k).type === 'checkbox' ? 'checked' : 'value'] = v
    const { x, y, a } = s.config.energy.mount
    $('x').value = x
    $('y').value = y
    $('angle').value = +((a * 180) / Math.PI).toFixed(3)
    blank()
    highlight()
  }
  if (s.frame && scene && (redraw || mode === 'run' || s.frame.time !== draw.last || mode !== draw.mode)) {
    v.draw(scene, s.frame)
    redraw = false
    draw.last = s.frame.time
    draw.mode = mode
  }
  say('link', '●　本机在线')
  say(
    'flag',
    status[mode] +
      '　/　' +
      (alarm?.text ||
        (mode === 'rebuild'
          ? Math.round((100 * s.replay) / Math.max(1, s.steps)) + '%'
          : mode === 'recover'
            ? '等待重新授权'
            : info?.state || s.service.steps[0]?.title || '家庭服务')),
  )
  say('message', dirty ? '参数已编辑，请先生成新计划。' : messages[mode])
  const r = s.service,
    m = r.map,
    o = r.owner
  say('progress', s.delivered + ' / ' + s.total)
  say('rounds', status[mode])
  say('soc', p.soc.toFixed(1) + '%')
  say('thermal', (p.on ? '充电中 · ' : '') + p.temp.toFixed(1) + ' °C')
  say('coverage', m ? m.coverage.toFixed(1) + '%' : '—')
  say('scans', (m?.scans || 0) + ' 次扫描' + (mode === 'ready' && m ? ' · 上次地图' : ''))
  say('travel', s.metrics.distance.toFixed(2) + ' m')
  say('items', s.metrics.items + ' 件已交付')
  say(
    'model',
    s.vision.ready
      ? s.vision.model + ' · 勾选并授权后上传目标描述与最多 12 张模拟图像，可能计费。'
      : '当前离线 · 配置模型密钥并重启后可选用。',
  )
  say('number', s.total + ' 步')
  list(
    'queue',
    r.steps.map((t, i) => [
      String(i + 1).padStart(2, '0'),
      t.title,
      i < s.delivered ? '✓' : i === r.focus ? status[mode] : '',
      i === r.focus && mode !== 'done',
    ]),
  )
  list(
    'memory',
    Object.entries(s.memory).map(([name, t]) => [t.room, name, xy(t)]),
    '尚无位置记录。首次找到后将保存 30 天。',
  )
  say('hits', '记忆命中 ' + (r.hits || 0) + ' 次 · 失效 ' + (r.invalid || 0) + ' 次')
  say('record', r.dual ? '双臂共抬' : r.guide ? '桩码已核验' : o ? '身份核验' : '本地控制')
  const rows = (r.answers || []).map((t) => ['找到', t.query + ' · ' + t.room, xy(t)])
  extra?.draw(s, rows, list)
  if (o) rows.push(['跟随', o.locks + ' 帧锁定 · ' + o.miss + ' 帧未匹配', o.walk.toFixed(2) + ' m'])
  if (r.guide) rows.push(['充电桩', '引导点 ' + xy(r.guide), (r.charges || 0) + ' 次充电'])
  for (const t of r.cloud || []) rows.push(['视觉', t.q, t.status])
  for (const t of r.finished) rows.push(['完成', t.title, t.time.toFixed(1) + ' s'])
  list('feedback', rows, '开始后显示寻物结果、身份核验、视觉反馈和任务验收。')
  map(m, s.frame?.p, r.guide)
  $('saveMap').disabled = !m
  if (mode === 'run') eye(s.id)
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
  const options = {
    text: $('text').value,
    mount: { x: +$('x').value, y: +$('y').value, angle: +$('angle').value },
  }
  for (const k of ['move', 'guest', 'lost', 'blind', 'cloud']) options[k] = $(k).checked
  for (const k of ['label', 'signature', 'tag']) options[k] = $(k).value.trim()
  if (extra) Object.assign(options, extra.options())
  act('config', { options })
}
$('forget').onclick = () => {
  if (confirm('清除全部户型下次计划使用的物品位置、桩位和地图？本次实验记录仍会保留。')) act('forget')
}
const names = {
  ...(extra ? { explore: '陌生住宅', mission: '寻物再送达' } : {}),
  tidy: '桌面收纳',
  tray: '双臂搬运',
  chain: '连续配送',
  find: '寻茶叶罐',
  open: '开放寻物',
  follow: '跟随主人',
  map: '建图寻桩',
}
for (const [k, label] of Object.entries(names)) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.dataset.key = k
  b.onclick = () => {
    $('text').value = examples[k]
    $('config').oninput()
    highlight()
  }
  $('presets').append(b)
}
function highlight() {
  for (const b of $('presets').children)
    b.classList.toggle('selected', examples[b.dataset.key] === $('text').value)
}
$('text').oninput = highlight
const xy = (p) => p.x.toFixed(2) + ' , ' + p.y.toFixed(2) + ' m'
let next = 0
function blank() {
  const ctx = $('eye').getContext('2d')
  ctx.clearRect(0, 0, 320, 200)
  ctx.fillStyle = '#a8c5bf'
  ctx.textAlign = 'center'
  ctx.font = '14px sans-serif'
  ctx.fillText('等待取景', 160, 104)
  say('sight', '识别时显示最近一帧模拟画面。')
}
async function eye(id) {
  if (Date.now() < next) return
  next = Date.now() + 650
  try {
    const res = await fetch('/api37/eye', { signal: AbortSignal.timeout(2500) })
    if (res.status !== 200) return
    const bytes = new Uint8ClampedArray(await res.arrayBuffer())
    if (id !== s.id) return
    $('eye')
      .getContext('2d')
      .putImageData(new ImageData(bytes, 320, 200), 0, 0)
    say('sight', '640 × 400 模拟相机 · 预览缩小至一半')
  } catch {
    say('sight', '图像采样中断')
  }
}
function map(m, p, q) {
  const c = $('grid').getContext('2d')
  c.fillStyle = '#bccdcb'
  c.fillRect(0, 0, 800, 540)
  if (m) {
    for (let i = 0; i < m.cells.length; i++) {
      if (m.cells[i] === '?') continue
      c.fillStyle = m.cells[i] === '#' ? '#254a4c' : '#ebf5ed'
      c.fillRect((i % 80) * 10, 530 - 10 * Math.floor(i / 80), 10, 10)
    }
    c.fillStyle = '#e48939'
    for (const b of m.low) c.fillRect(100 * b.x, 540 - 100 * b.y, b.w * 100, -b.h * 100)
    c.beginPath()
    for (const b of m.path) c.lineTo(100 * b.x, 540 - 100 * b.y)
    c.lineWidth = 5
    c.strokeStyle = '#42af93'
    c.stroke()
  }
  c.fillStyle = '#3b575a'
  c.font = '23px sans-serif'
  rooms.forEach((name, i) => c.fillText(name, 28 + (i % 2) * 400, Math.floor(i / 2) ? 43 : 315))
  for (const [b, color] of [
    [q, '#d47727'],
    [p, '#1566ae'],
  ]) {
    if (!b) continue
    c.fillStyle = color
    c.beginPath()
    c.arc(100 * b.x, 540 - 100 * b.y, 14, 0, Math.PI * 2)
    c.fill()
  }
}
$('grid').onclick = (e) => {
  if ($('x').disabled) return
  const a = e.target.getBoundingClientRect()
  $('x').value = (((e.clientX - a.left) / a.width) * 8).toFixed(2)
  $('y').value = (((a.bottom - e.clientY) / a.height) * 5.4).toFixed(2)
  document.querySelector('details').open = true
  $('config').oninput()
}
$('saveMap').onclick = () => {
  const a = document.createElement('a')
  a.download = 'map' + (s.generation || 38) + '.json'
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ width: 80, height: 54, resolution: 0.1, origin: [0, 0], ...s.service.map })], {
      type: 'application/json',
    }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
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
extra?.init(() => s, act)
animate()
poll()
