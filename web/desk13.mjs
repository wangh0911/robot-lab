import { House, rooms, roomOf, mapKey } from './house13.mjs'
import { at, FREE } from './grid-path.mjs'
import { dist } from './sim.mjs'
import { scene13 } from './scene13.mjs'

const $ = (id) => document.getElementById(id)
function write(id, s) {
  if ($(id).textContent !== String(s)) $(id).textContent = s
}
const note = (s) => write('note', s)
const scene = scene13(
  $('house'),
  (s) => write('backend', s),
  new URLSearchParams(location.search).has('cpu'),
)
const ctx = $('map').getContext('2d'),
  grid = document.createElement('canvas')
grid.width = 160
grid.height = 108
const cells = grid.getContext('2d'),
  pixels = cells.createImageData(160, 108)
const colors = [
  [20, 38, 56],
  [59, 87, 109],
  [221, 243, 247],
]
let h,
  sample,
  oldMap,
  version,
  dirty = true,
  selected = '书房',
  ticket = 0,
  recording
function draw() {
  const r = h.r,
    m = r.slam,
    c = ctx
  if (m !== oldMap || version !== m.version) {
    oldMap = m
    version = m.version
    for (let i = 0; i < m.grid.length; i++) {
      const k = ((107 - Math.floor(i / 160)) * 160 + (i % 160)) * 4
      pixels.data.set(colors[m.grid[i]], k)
      pixels.data[k + 3] = 255
    }
    cells.putImageData(pixels, 0, 0)
  }
  c.imageSmoothingEnabled = false
  c.drawImage(grid, 0, 0, 960, 648)
  c.save()
  c.translate(0, 648)
  c.scale(120, -120)
  const circle = (p, d, col, fill = true) => {
    c.beginPath()
    c.arc(p.x, p.y, d, 0, 2 * Math.PI)
    c.lineWidth = 0.028
    if (fill) {
      c.fillStyle = col
      c.fill()
    } else {
      c.strokeStyle = col
      c.stroke()
    }
  }
  if (!m.lost) {
    c.beginPath()
    c.strokeStyle = '#8fdedb99'
    c.lineWidth = 0.024
    for (let i = 0; i < h.samples.length; i += 6) c.lineTo(h.samples[i][3], h.samples[i][4])
    c.stroke()
    if (h.destination) {
      c.beginPath()
      c.moveTo(r.p.x, r.p.y)
      c.strokeStyle = '#4ee6bb'
      c.lineWidth = 0.055
      for (const p of r.path.slice(1)) c.lineTo(p.x, p.y)
      c.stroke()
      circle(r.goal, 0.18, '#4ee6bb', false)
    }
    const q = h.tracker.seen
    if (q) {
      circle(q, 0.21, '#ffab65')
      c.beginPath()
      c.moveTo(q.x, q.y)
      c.lineTo(q.x + q.vx, q.y + q.vy)
      c.strokeStyle = '#ffab65'
      c.stroke()
    }
    circle(r.p, 0.26, '#ffda86')
    c.translate(r.p.x, r.p.y)
    c.rotate(r.p.a)
    c.beginPath()
    c.moveTo(0.23, 0)
    c.lineTo(-0.13, 0.15)
    c.lineTo(-0.055, 0)
    c.lineTo(-0.13, -0.15)
    c.fillStyle = '#15354a'
    c.fill()
  }
  c.restore()
  c.textAlign = 'center'
  c.font = 'bold 30px "Microsoft YaHei", sans-serif'
  for (const [name, p] of Object.entries(rooms)) {
    if (m.grid[at(p.x, p.y)] !== FREE) continue
    const x = p.x * 120,
      y = 648 - p.y * 120 - 46
    c.fillStyle = '#102d40e8'
    c.fillRect(x - 45, y - 30, 90, 43)
    c.fillStyle = name === h.destination ? '#4ee6bb' : 'white'
    c.fillText(name, x, y + 2)
  }
}
function show() {
  const r = h.r,
    m = r.slam,
    t = h.tracker,
    b = h.busy,
    l = m.lost
  const state = r.lock
    ? '急停锁定'
    : l
      ? '定位丢失 · 已停车'
      : !b
        ? h.ready
          ? roomOf(r.p) + ' · 等待授权'
          : '等待重新建图'
        : r.yielding
          ? '停车礼让'
          : (h.task?.survey ? '建图' : '导航') + ' → ' + h.destination
  write('state', state)
  $('state').classList.toggle('warn', !!(l || r.lock || r.yielding))
  write(
    'route',
    l
      ? '等待定位'
      : !h.ready
        ? '尚未就绪'
        : roomOf(r.p) + ' → ' + (h.destination || selected) + (b ? ' · 已授权' : ' · 未授权'),
  )
  write(
    'visited',
    h.task?.survey ? '完成 ' + h.visited.length + ' / 4' : h.mapped ? '四房间连通' : '扫描中',
  )
  write('coverage', m.percent.toFixed(1) + '%')
  write('match', l || m.quality == null ? '—' : Math.round(100 * m.quality) + '%')
  write('err', l ? '—' : (1000 * dist(r.p, r.truth)).toFixed(1) + ' mm')
  write('hits', r.physics.collisions + h.contacts)
  write(
    'avoid',
    h.actor
      ? (t.hold ? '正在礼让' : '礼让 ' + t.count + ' 次') + ' · 绕行 ' + t.detours + ' 次'
      : h.task?.survey
        ? '静态扫描'
        : '下一趟生效',
  )
  const n = h.samples.length
  for (const [id, k] of [
    ['odo', 7],
    ['imu', 6],
    ['fusion', 5],
  ]) {
    write(id, n ? Math.sqrt(h.samples.reduce((s, v) => s + v[k] ** 2, 0) / n).toFixed(1) : '—')
  }
  write(
    'summary',
    n
      ? '本次行程 ' +
          (n * 0.02).toFixed(1) +
          ' s · ' +
          n +
          ' 帧' +
          (isFinite(h.min) ? ' · 最小人车中心距 ' + h.min.toFixed(2) + ' m' : '')
      : '行驶后显示本次对照数据',
  )
  write('go', '授权去' + selected)
  for (const el of $('rooms').children) {
    el.disabled = b || !h.ready
    el.setAttribute('aria-pressed', el.textContent === selected)
  }
  $('reset').hidden = !r.lock
  $('go').disabled = b || !h.ready
  $('export').disabled = !n
  $('walker').disabled = b
  for (const id of ['load', 'import', 'restart', 'survey']) $(id).disabled = b || r.lock
  for (const id of ['download', 'save']) $(id).disabled = b || !h.ready
  for (const id of ['move', 'lost']) $(id).disabled = !h.mapped || r.lock
  const logs = h.messages.slice(0, 4).map((v) => v.t.toFixed(1) + ' s　' + v.msg)
  if ($('events').textContent !== logs.join(''))
    $('events').replaceChildren(
      ...logs.map((v) => {
        const li = document.createElement('li')
        li.textContent = v
        return li
      }),
    )
  draw()
  scene.render(h)
  dirty = false
}
function replace(next, source) {
  h?.dispose()
  h = next
  write('archive', source)
  selected = '书房'
  dirty = true
}
function boot() {
  write('heard', '')
  try {
    const data = localStorage.getItem(mapKey)
    replace(new House(data || sample), data ? '浏览器存档' : sample ? '示例图' : '起点扫描')
    note(
      data
        ? '已载入本地地图，重启后需重新授权。'
        : '当前为预扫描示例。建图从客厅重新开始，保存会更新本地存档。',
    )
  } catch {
    replace(new House(sample), '示例图')
    note('本地存档不可用，已载入示例图。')
  }
  if (h.ready) h.command('去书房')
}
const clean = (s) => s.replace(/[，,。！？!?\s]/g, '')
function issue(text) {
  const q = clean(text).replace(/^小[砾丽力]/, '')
  if (q === '授权全屋建图' && !h.busy && !h.r.lock) {
    replace(new House(), '工作图')
    note('正在从客厅重新扫描。完成后点保存，刷新才会读入本次地图。')
  }
  const result = h.command(text, $('walker').checked)
  if (h.destination) selected = h.destination
  write('heard', text + '　' + (result || h.messages[0].msg))
  dirty = true
}
function cancel() {
  ticket++
  if (recording) {
    recording.release()
    recording = null
    if ($('heard').textContent.startsWith('正在')) write('heard', '语音已取消')
  }
  write('mic', '语音')
  dirty = true
}
function action(fn) {
  return async (e) => {
    e?.preventDefault()
    cancel()
    try {
      await fn(ticket)
    } catch (err) {
      note('操作失败 · ' + err.message)
    }
    dirty = true
  }
}
const on = (id, fn) => ($(id).onclick = action(fn))
on('go', () => issue('授权去' + selected))
on('survey', () => issue('授权全屋建图'))
on('stop', () => issue('停车'))
on('estop', () => issue('急停'))
on('reset', () => {
  h.r.reset()
  write('heard', '')
})
on('lost', () => {
  write('heard', '已撤销授权，恢复定位后需重新授权')
  h.stop()
  h.r.losePosition()
  h.retry = h.r.time + 0.32
})
on('move', () => {
  h.moveTo($('spawn').value)
  write('heard', '已模拟搬动，原授权已取消')
})
on('restart', boot)
for (const el of $('rooms').children) el.onclick = action(() => issue('去' + el.textContent))
for (const el of document.querySelectorAll('[data-view]'))
  el.onclick = () => {
    scene.view(el.dataset.view)
    dirty = true
    for (const b of el.parentElement.children) b.setAttribute('aria-pressed', b === el)
  }
$('order').onsubmit = action(() => {
  issue($('text').value)
  $('text').value = ''
})
function download(text, name, type) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
on('export', () => download('\ufeff' + h.csv(), 'SIM13-trip.csv', 'text/csv'))
on('download', () => download(h.save(), 'SIM13-map.json', 'application/json'))
on('save', () => {
  localStorage.setItem(mapKey, h.save())
  write('archive', '浏览器存档')
  note('已保存到此浏览器，刷新会自动加载并定位。')
})
function load(data, source) {
  if (!data) throw Error('还没有保存地图')
  const ok = h.load(data)
  write('archive', source)
  write('heard', '')
  note(ok ? '地图已读入，已定位。需重新授权。' : '已读入，等待匹配定位。')
}
on('load', () => load(localStorage.getItem(mapKey), '浏览器存档'))
on('import', () => $('file').click())
$('file').onchange = action(async (id) => {
  const file = $('file').files[0]
  $('file').value = ''
  if (!file) return
  if (file.size > 500000) throw Error('地图文件过大')
  const data = await file.text()
  if (id === ticket && !h.busy && !h.r.lock) load(data, '导入图')
})

async function mic() {
  if (recording?.finish) return recording.finish()
  if (recording) return cancel()
  cancel()
  const id = ticket,
    epoch = h.epoch,
    wasBusy = h.busy
  let stream, audio, timer
  const release = () => {
    clearTimeout(timer)
    stream?.getTracks().forEach((t) => t.stop())
    if (audio && audio.state !== 'closed') audio.close().catch(() => {})
  }
  recording = { release }
  write('mic', '准备中')
  write('heard', '正在连接本地识别器…')
  try {
    audio = new AudioContext({ sampleRate: 16000 })
    await audio.resume()
    await audio.audioWorklet.addModule('./pcm.js')
    if (id !== ticket) return release()
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (id !== ticket) return release()
    const proc = new AudioWorkletNode(audio, 'capture-pcm'),
      data = []
    proc.port.onmessage = (e) => data.push(e.data)
    audio.createMediaStreamSource(stream).connect(proc)
    proc.connect(audio.destination)
    write('mic', '结束')
    write('heard', '正在听，请说“小砾，授权去书房”')
    timer = setTimeout(() => recording?.finish?.(), 6000)
    recording.finish = async () => {
      recording.finish = null
      release()
      write('mic', '识别中')
      write('heard', '正在本地识别…')
      try {
        const res = await fetch('/api/listen', {
          method: 'POST',
          body: new Blob(data, { type: 'application/octet-stream' }),
          signal: AbortSignal.timeout(10000),
        })
        const msg = await res.json()
        if (id !== ticket) return
        if (!res.ok || !msg.text) throw Error(msg.error || '未收到清晰口令')
        const q = clean(msg.text)
        if (!/^(小[砾丽力])?(急停|紧急停止|停止|停|停车)$/.test(q)) {
          if (!/^小[砾丽力]/.test(q)) throw Error('缺少唤醒词 · ' + q)
          if (epoch !== h.epoch || wasBusy || document.hidden)
            throw Error('仅接受停车口令或请重新授权')
        }
        issue(q)
      } catch (e) {
        if (id === ticket) write('heard', e.message)
      } finally {
        if (id === ticket) cancel()
      }
    }
  } catch (e) {
    release()
    if (id === ticket) {
      cancel()
      write('heard', '麦克风不可用，可输入文字 · ' + e.message)
    }
  }
}
function leave() {
  cancel()
  if (h?.busy) {
    h.stop('离开页面，已取消行驶授权')
    write('heard', '已停车，请重新授权')
  }
}
window.addEventListener('blur', leave)
window.addEventListener('pagehide', leave)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) leave()
})
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && h) {
    cancel()
    issue('急停')
  }
})
new ResizeObserver(() => {
  dirty = true
}).observe(document.querySelector('.surface'))
let last = 0,
  carry = 0,
  paint = 0
function frame(now) {
  const active = h.busy || (h.mapped && h.r.slam.lost)
  if (active) {
    carry += Math.min(100, now - last) * Number($('speed').value)
    let steps = 0
    while (carry >= 20 && steps++ < 28 && (h.busy || (h.r.slam.lost && h.mapped))) {
      h.step()
      carry -= 20
      dirty = true
    }
    carry = Math.min(carry, 350)
  } else carry = 0
  last = now
  if (dirty && (!active || now - paint > 40)) {
    show()
    paint = now
  }
  requestAnimationFrame(frame)
}
try {
  sample = await import('./example13.mjs').then((m) => m.default).catch(() => null)
  boot()
  if (!sample) note('未找到示例图，点击授权全屋建图开始。')
  show()
  requestAnimationFrame(frame)
  const status = await fetch('/api/status')
    .then((r) => r.json())
    .catch(() => ({}))
  if (status.local && navigator.mediaDevices?.getUserMedia) {
    $('mic').disabled = false
    $('mic').onclick = mic
  } else write('heard', '本地语音服务未启用，可输入相同文字。')
} catch (e) {
  write('state', '加载异常')
  note(e.message)
  console.error(e)
}
