import { Motion } from './motion12.mjs'
import { electronics } from './electronics.mjs'
import { instruments } from './instruments.mjs'
import { MAP_KEY } from './slam.mjs'
import { nameOf } from './loads.mjs'
import { Delivery } from './delivery.mjs'
let brush = null,
  downAt
import { Workshop } from './physics.mjs'
import { startDemo, stages } from './task.mjs'
import { Robot, dist } from './sim.mjs'
import { makeMap } from './map.mjs'
const $ = (id) => document.getElementById(id),
  all = (sel) => [...document.querySelectorAll(sel)]
let defaultMapping = new URLSearchParams(location.search).get('mode') !== 'classic'
const bench = new URLSearchParams(location.search).get('board') === '1'
const precision = !bench && new URLSearchParams(location.search).get('precision') === '1'
const mcu = !precision && (bench || new URLSearchParams(location.search).get('mcu') !== '0')
let r = new Robot({ mapping: defaultMapping, mcu, bench }),
  twin,
  pov = false,
  tool = 0,
  epoch = 0,
  cfg = {},
  history = [],
  voice = null,
  audio = null,
  lastLog
let cameraMode = 0,
  autoView = false,
  rate = 1
function captureFrame() {
  const hits = twin.observe(r, $('rgbd'))
  const step = r.jobs.step
  $('source').textContent =
    'RGB-D　/　' +
    (r.run?.survey || step === 'survey'
      ? '勘测帧'
      : step === 'check'
        ? '近距复核'
        : step === 'scan' || step === 'explore'
          ? '搜索帧'
          : '单帧') +
    ' · ' +
    r.time.toFixed(1) +
    ' s'
  $('detection').textContent = hits.length
    ? hits.map((h) => nameOf(h.key) + ' · 模型分数 ' + (h.score * 100).toFixed(1) + '%').join(' · ')
    : '未检出可抓取物品'
  const hit = hits.find((h) => h.key === r.jobs.key) || hits[0]
  $('estimate').textContent = hit
    ? nameOf(hit.key) +
      '　X ' +
      hit.x.toFixed(3) +
      ' m　Y ' +
      hit.y.toFixed(3) +
      ' m　距离 ' +
      dist(hit, r.p).toFixed(2) +
      ' m'
    : '视野内暂无可信结果。请检查遮挡、视角或目标距离。'
  return hits
}
$('infer').onclick = () => {
  if (!twin) return
  try {
    captureFrame()
    twin.render(r, pov)
  } catch {
    show('未能读取相机图像')
  }
}
function attachPhysics() {
  if (precision) r.motion = new Motion(r.p)
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  if (twin) r.vision = captureFrame
  $('rgbd').getContext('2d').clearRect(0, 0, 640, 400)
  $('source').textContent = 'RGB-D　/　待采集'
  $('detection').textContent = '等待拍摄'
  $('estimate').textContent = '搜索和抓取前自动拍摄，也可调整云台后手动识别地面物品。'
  r.sense()
}
attachPhysics()
const map = makeMap($('map'))
let bannerTimer
function banner(msg, ms) {
  clearTimeout(bannerTimer)
  $('voiceBanner').hidden = !msg
  setText('voiceBanner', msg)
  if (ms)
    bannerTimer = setTimeout(() => {
      $('voiceBanner').hidden = true
    }, ms)
}
function show(msg) {
  if (
    /^(请在云端|本地语音|无法打开麦克风|没有听清|听到「|离线识别失败|正在识别|状态已变化|录音已取消)/.test(
      msg,
    )
  )
    banner(msg, 3500)
  $('reply').textContent = msg
  $('jobMessage').textContent = msg
}
function action(fn) {
  epoch++
  const msg = fn()
  if (msg) show(msg)
  refresh()
}
function select(id, i, cls = 'selected') {
  all('#' + id + ' button').forEach((b, j) => b.classList.toggle(cls, i === j))
}
function view(i) {
  cameraMode = i
  $('radarToggle').hidden = !r.slam || i > 1
  pov = i === 3
  twin?.change(i)
  select('views', i)
  $('viewhint').hidden = pov
  $('capture').hidden = !pov || !twin
  $('lensName').textContent = [
    'CAM 01　/　跟随',
    'CAM 02　/　全景',
    'CAM 03　/　夹爪',
    'CAM 04　/　仿真相机',
  ][i]
  twin?.render(r, pov)
}
function modal(name, title) {
  action(() => r.stop())
  for (const el of all('.inner section')) el.hidden = el.id !== name
  $('title').textContent = title
  $('modal').showModal()
}
$('guide').onclick = () => modal('instructions', '首次实验指南')
$('settings').onclick = () => modal('cloud', '云端设置')
$('logs').onclick = () => {
  $('history').replaceChildren(
    ...r.logs.map((rec) => {
      const el = document.createElement('p')
      el.textContent = rec.t.toFixed(1) + ' s　' + rec.msg
      return el
    }),
  )
  modal('history', '仿真事件 · 最近 100 条')
}
$('close').onclick = () => $('modal').close()
$('estop').onclick = () => action(() => r.emergency())
$('reset').onclick = () => action(() => r.reset())
// Saving writes only the sensor map, never the simulated scene or an authorization.
// Reject late responses after another command, scene reset or change of focus.
let storing = false,
  storageReady = false,
  previewTime = 0
function mapNote(text) {
  setText('mapNote', text)
}
function layoutMode() {
  const mapping = !!r.slam
  document.body.classList.toggle('mapping', mapping)
  $('preset').checked = !mapping
  $('survey').hidden = $('mapShelf').hidden = $('scanStats').hidden = !mapping
  $('losePose').hidden = !mapping
  $('demoSlot').hidden = !mapping
  $('demo').classList.toggle('primary', !mapping)
  if (mapping) $('demoSlot').append($('demo'))
  else $('survey').after($('demo'))
  $('mapTitle').textContent = mapping ? '激光建图' : '预设地图'
  r.overlay = $('radar').checked
  $('radarToggle').hidden = !mapping || cameraMode > 1
  previewTime = 0
}
function newScene(mapping) {
  const lock = r.lock
  r.hw.endTrial(r)
  r.physics.dispose()
  r = new Robot({ mapping, previousHardware: r.hw, mcu, bench, previousBoard: r.mcu })
  attachPhysics()
  autoView = false
  if (lock) r.emergency()
  for (const key of ['sensor', 'load', 'full']) $(key).checked = false
  $('speed').value = 28
  select('tabs', 0, 'active')
  all('.panel').forEach((el, j) => (el.hidden = j !== 0))
  layoutMode()
  view(0)
  setTool(0)
  if (mapping) mapNote('已重置场景 · 5 cm 栅格 · 本地存档保留')
  return r.log(lock ? '已重置，急停仍锁定' : '已重置场景，等待授权')
}
$('restart').onclick = () => action(() => newScene(defaultMapping))
$('preset').onchange = () =>
  action(() => {
    defaultMapping = !$('preset').checked
    return newScene(defaultMapping)
  })
$('radar').onchange = () => {
  r.overlay = $('radar').checked
}
$('survey').onclick = () => local('授权探索')
$('taskMic').onclick = () => $('talk').click()
$('losePose').onclick = () => action(() => r.losePosition())
$('locate').onclick = () =>
  action(() => {
    const msg = r.locate()
    mapNote(msg)
    return msg
  })
$('newMap').onclick = () =>
  action(() => {
    const msg = r.newMap()
    mapNote(msg)
    return msg
  })
async function savedMap(save = false, auto = false) {
  if (!r.slam || !storageReady || storing || r.run || r.mission || r.jobs.busy || !r.sensor) return
  const ticket = auto ? epoch : ++epoch
  const active = r
  storing = true
  refresh()
  try {
    const data = save ? r.slam.save() : null
    let raw = null
    if (cfg.maps) {
      const opts = { signal: AbortSignal.timeout(5000) }
      if (save)
        Object.assign(opts, {
          method: 'POST',
          body: data,
          headers: { 'Content-Type': 'application/json' },
        })
      const res = await fetch('/api/map', opts)
      if (!res.ok) throw Error('map storage')
      if (!save) {
        const record = (await res.json()).map
        if (record) raw = JSON.stringify(record)
      }
    } else {
      // Older local services cannot persist a project-wide map.
      if (save) localStorage.setItem(MAP_KEY, data)
      else raw = localStorage.getItem(MAP_KEY)
    }
    if (ticket !== epoch || active !== r) return
    if (save) {
      const msg = cfg.maps
        ? '已保存到本地项目 · 下次启动自动定位'
        : '已存到本浏览器 · 仅当前端口可读'
      mapNote(msg)
      show(r.log(msg))
    } else if (raw) {
      const msg = r.locate(raw)
      mapNote(msg)
      show(msg)
    } else mapNote(auto ? '360° 测距 · 5 cm 栅格 · 从当前扫描开始' : '暂无存档，请先保存一次地图')
  } catch {
    if (ticket === epoch && active === r)
      mapNote(save ? '保存失败，请检查本地服务和目录权限' : '读取失败，已保留当前地图')
  } finally {
    storing = false
    refresh()
  }
}
$('saveMap').onclick = () => savedMap(true)
$('loadMap').onclick = () => savedMap()
function syncMap() {
  const m = r.slam
  const busy = !!r.run || !!r.mission || !!r.jobs.busy
  $('preset').disabled = busy || storing
  if (!m) return
  const value = m.percent.toFixed(1)
  setText('coverage', value + '%')
  if ($('coverageBar').value !== +value) $('coverageBar').value = +value
  setText(
    'match',
    !r.sensor || m.lost ? '失联' : m.quality == null ? '首帧' : Math.round(m.quality * 100) + '%',
  )
  setText('reroutes', m.replans + ' 次')
  const unavailable = busy || storing || !r.sensor
  $('survey').disabled = unavailable || !r.ready || r.arms.some((a) => a.item !== 'none')
  $('loadMap').disabled = unavailable || !storageReady
  $('saveMap').disabled = unavailable || !storageReady || m.lost
  $('locate').disabled = unavailable && !(m.lost && r.sensor && r.jobs.paused)
  $('losePose').disabled = m.lost || !r.sensor || !!r.jobs.busy
  $('newMap').disabled = unavailable || m.lost
  setText('surveyName', r.run?.survey ? '探索中' : '授权探索')
  $('locate').classList.toggle('primary', m.lost)
  if (m.lost) mapNote('定位丢失，已锁定底盘 · 请重新定位')
  else if (r.run?.survey) {
    const diff = (dist(m.odom, r.p) * 100).toFixed(1)
    mapNote('360° 扫描 · 已采集 ' + m.frames + ' 帧 · 修正前后位置相差 ' + diff + ' cm')
  }
}
layoutMode()
function setTool(i) {
  brush = null
  $('robot').classList.remove('placing')
  $('viewhint').textContent = '拖动旋转 · 滚轮缩放'
  $('editHint').textContent = '选工具，在全景地面或地图点按摆放。再放可移动。'
  for (const b of all('#palette button')) b.classList.remove('active')
  tool = i
  select('tools', i)
  $('tip').textContent = [
    '点击地图设置目标',
    '点击空地放置 50 cm 障碍',
    r.slam ? '5 cm 栅格 · 红色为禁行边界' : '栅格 10 cm · 暗色为未观测',
  ][i]
  map.draw(r, i === 2, !!brush)
}
all('#tools button').forEach((b, i) => (b.onclick = () => setTool(i)))
$('sample').onclick = () => {
  $('restart').click()
  action(() => r.jobs.sample())
  $('goods').selectedIndex = 2
  $('destination').selectedIndex = 0
  view(1)
}
$('visionDemo').onclick = () => {
  $('restart').click()
  action(() => r.jobs.sample(true))
  $('goods').selectedIndex = $('destination').selectedIndex = 0
  view(1)
  // Allow the newly spawned bodies to settle before the first RGB-D exposure.
  for (let i = 0; i < 15; i++) r.step(0.02)
  r.head(52, -21)
  if (twin) $('infer').click()
  r.log(bench ? '示例就绪，先吸合 K1，再授权送杯' : '示例就绪，请说「小砾，请把杯子送到一号点」')
}
$('done').onclick = () => setTool(0)
for (const btn of all('[data-key]'))
  btn.onclick = () => {
    const key = btn.dataset.key
    setTool(0)
    brush = key
    btn.classList.add('active')
    select('tools', -1)
    $('robot').classList.add('placing')
    $('viewhint').textContent = $('tip').textContent =
      '点按' + (key === '擦除' ? '擦除标记' : '放置' + btn.textContent) + ' · 拖动旋转'
    $('editHint').textContent = '当前工具 · ' + btn.textContent + '　点地面或地图，完成后退出编辑'
    autoView = false
    view(1)
  }
function placeAt(p) {
  if (!p || !brush) return
  action(() => r.jobs.place(brush, p))
  if (r.jobs.items.some((t) => t.key === brush))
    $('goods').selectedIndex = '杯盒红蓝绿黄'.indexOf(brush)
  if (r.jobs.zones.some((t) => t.key === brush))
    $('destination').selectedIndex = '一二三'.indexOf(brush)
}
$('robot').addEventListener('pointerdown', (e) => {
  downAt = [e.clientX, e.clientY]
})
$('robot').addEventListener('click', (e) => {
  if (brush && downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5)
    placeAt(twin?.point(e))
})
$('sendJob').onclick = () => local('小砾，把' + $('goods').value + '送到' + $('destination').value)
$('resume').onclick = () => local('继续配送')
$('talk').onclick = () => {
  if (!voice && ($('network').checked || $('mock').checked))
    return show('请在云端设置关闭联网与模拟问答，切回本地语音')
  if (!voice && !cfg.local) return show('本地语音不可用，请使用模拟口令')
  $('listen').click()
}
$('map').onclick = (e) => {
  if (brush) return placeAt(map.point(e))
  const p = map.point(e)
  if (p && tool !== 2) action(() => (tool ? r.add(p) : r.setGoal(p)))
}
all('#views button').forEach(
  (b, i) =>
    (b.onclick = () => {
      autoView = false
      view(i)
    }),
)
$('expand').onclick = () => {
  const open = document.body.classList.toggle('expanded')
  $('expand').textContent = open ? '恢复布局' : '放大画面'
}
$('demo').onclick = () =>
  action(() => {
    if ((r.slam || resetForDemo()) && !r.lock && r.ready) {
      newScene(false)
      if (bench) return r.log('预设工位就绪。请重新吸合 K1，再授权演示。')
    }
    const result = startDemo(r)
    if (r.mission) {
      autoView = true
      r.focusArm = 1
      view(1)
    }
    return result
  })
$('cancel').onclick = () => local('停车')
$('rate').onclick = () => {
  rate = rate === 1 ? 2 : rate === 2 ? 0.5 : 1
  $('rate').textContent = rate + '× 速度'
}
function resetForDemo() {
  return (
    r.jobs.any ||
    r.jobs.busy ||
    r.completed ||
    dist(r.p, { x: 1.35, y: 1.35 }) > 0.01 ||
    Math.abs(r.p.a) > 0.01 ||
    r.arms.some((a) => a.item !== 'none' || a.angle || a.target || a.gap !== 1 || a.open !== 1)
  )
}
all('#tabs button').forEach(
  (b, i) =>
    (b.onclick = () => {
      select('tabs', i, 'active')
      all('.panel').forEach((el, j) => (el.hidden = i !== j))
      if (i === 1 || i === 2) {
        autoView = false
        view(i + 1)
      }
    }),
)
function snapshot() {
  if (!twin) throw Error('WebGL')
  twin.render(r, true)
  const jpeg = twin.surface.toDataURL('image/jpeg', 0.88)
  twin.render(r, pov)
  return jpeg
}
$('capture').onclick = () => {
  const a = document.createElement('a')
  a.href = snapshot()
  a.download = 'xiaoli-' + Date.now() + '.jpg'
  a.click()
}
for (const [i, name] of ['左', '右'].entries()) {
  const row = document.createElement('div')
  row.innerHTML =
    '<b>' + name + '臂　</b><small id="arm' + i + '"></small><div class="armrow"></div>'
  for (const cmd of ['摆放试块', '闭合', '抬起', '放下', '张开', '清空试块']) {
    const b = document.createElement('button')
    b.textContent = cmd
    b.onclick = () =>
      action(() => {
        r.focusArm = i
        return r.arm(i, cmd)
      })
    row.lastChild.append(b)
  }
  $('arms').append(row)
}
$('speed').oninput = (e) => {
  r.speed = e.target.value / 100
  refresh()
}
$('pan').oninput = $('tilt').oninput = () => action(() => r.head(+$('pan').value, +$('tilt').value))
$('home').onclick = () => action(() => r.head(0, 0))
$('see').onclick = () => local('你面前有什么？')
$('full').onchange = (e) =>
  action(() => {
    r.stop()
    r.full = e.target.checked
    return r.log(r.full ? '单次测试已开放，等待明确授权' : '已关闭单次到点')
  })
$('sensor').onchange = (e) => action(() => r.fault('sensor', !e.target.checked))
$('load').onchange = (e) => action(() => r.fault('overload', e.target.checked))
$('block').onclick = () =>
  action(() => {
    const path = [r.p, ...r.path.slice(1)]
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        d = dist(a, b)
      for (let k = 0; k < d; k += 0.05) {
        const p = { x: a.x + ((b.x - a.x) * k) / d, y: a.y + ((b.y - a.y) * k) / d }
        if (dist(p, r.p) > 1.08) return r.add(p)
      }
    }
    return r.log('路线太短，尝试在地图上添加障碍')
  })
$('clear').onclick = $('unblock').onclick = () => action(() => r.remove())
for (const b of all('[data-drive]')) b.onclick = () => local(b.dataset.drive)
$('go').onclick = () => local('授权行驶')
$('arrive').onclick = () => local('授权到达')
for (const b of all('#chips button')) b.onclick = () => local(b.textContent)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!$('modal').open) $('estop').click()
    return
  }
  if (
    e.target.tagName === 'SELECT' ||
    e.target.type === 'number' ||
    e.target.id === 'input' ||
    $('modal').open
  )
    return
  const q = {
    ArrowUp: '前进',
    ArrowDown: '后退',
    ArrowLeft: '左转',
    ArrowRight: '右转',
    ' ': '停车',
  }[e.key]
  if (q && !(e.target.type === 'range' && e.key !== ' ')) {
    e.preventDefault()
    if (!e.repeat) local(q)
  }
})
const halt = () => action(() => r.stop(r.run ? '窗口失焦，已停车' : null))
window.addEventListener('blur', halt)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) halt()
})
// Updating identical DOM nodes every video frame floods accessibility clients
// and makes short task phases hard to inspect.
function setText(id, value) {
  const node = $(id)
  if (node.textContent !== value) node.textContent = value
}
function metric(id, n, unit) {
  const el = $(id),
    value = (n == null ? '—' : n) + ' '
  if (!el.firstChild) {
    const suffix = document.createElement('i')
    suffix.textContent = unit
    el.append(document.createTextNode(value), suffix)
  } else if (el.firstChild.nodeValue !== value) el.firstChild.nodeValue = value
}
$('benchPanel').hidden = !bench
$('powerUp').onclick = () => action(() => r.power(true))
$('powerCut').onclick = () => action(() => r.power(false))
const refreshBoard = electronics(() => r, action, setText, local)
const refreshRig = instruments(() => r, action, setText)
function refresh() {
  if (bench) {
    setText('kState', r.contactor ? 'K1 已吸合' : 'K1 已断开')
    $('powerUp').disabled =
      r.contactor || !r.interlocks || !r.mcu.link || !!r.mcu.age || !r.mcu.received || r.mcu.active
    $('powerCut').disabled = !r.contactor
    setText(
      'benchHint',
      r.lock
        ? '请先解除急停，再手动吸合 K1。'
        : !r.interlocks
          ? r.status
          : r.contactor
            ? '已接通模拟动力。授权直行后试试断开 K1。'
            : '仅逻辑有电。先吸合 K1，再单独授权。',
    )
  }
  refreshBoard(r)
  refreshRig(r)
  const j = r.jobs
  syncMap()
  setText('inventory', j.items.length + ' 件 · ' + j.zones.length + ' 点')
  setText('visionDemo', j.any ? '重置杯盒' : '杯盒示例')
  setText('sample', j.any ? '重置方块' : '方块示例')
  $('infer').disabled = !twin || !!j.busy
  $('visionDemo').disabled = $('sample').disabled = !!r.mission || !!r.run || !twin
  $('resume').disabled = !j.paused || !r.ready
  $('sendJob').disabled = !twin || !r.ready || !!r.run || !!r.mission || !!j.paused
  setText('talk', voice ? '结束录音' : '语音指令')
  $('talk').classList.toggle('danger', !!voice)
  $('taskMic').classList.toggle('danger', !!voice)
  const micLabel = voice ? '结束录音并识别' : '录制语音指令'
  if ($('taskMic').title !== micLabel) {
    $('taskMic').title = micLabel
    $('taskMic').setAttribute('aria-label', micLabel)
    if (voice) banner('正在录音 · 再点话筒结束')
  }
  if (autoView && r.mission === j) {
    const mode = j.detail ? 2 : 1
    if (cameraMode !== mode) view(mode)
  } else if (autoView && !r.mission && j.target && !j.paused) {
    autoView = false
    view(1)
  } else if (autoView && r.mission) {
    if (cameraMode === 1 && r.p.x > 4.45) view(0)
    if (cameraMode === 0 && r.length < 0.78) view(2)
  }
  const stage = stages.indexOf(r.mission?.phase)
  $('demo').disabled = !twin || !r.ready || !!r.run || !!r.mission
  let demoText = r.completed
    ? '↻　重播演示'
    : r.mission
      ? '演示进行中'
      : resetForDemo()
        ? '重置并授权演示'
        : '▶　授权绕障抓取'
  let stepName =
    stage >= 0
      ? stage + 1 + ' / 7　' + stages[stage]
      : r.completed
        ? '已完成 · 试块已放回'
        : r.lock
          ? '急停锁定'
          : r.run?.name || '单次演示'
  let timeline =
    stage >= 0
      ? [
          '避开橙色箱子，前往取物台',
          '校正航向，夹指对准试块',
          '等待两侧夹指接触',
          '依靠夹指摩擦提起试块',
          '检查试块是否滑落',
          '下降至台面承托试块',
          '解除夹持，确认稳定',
        ][stage]
      : '绕障行驶　›　对准　›　夹起　›　放回'
  if ((j.layout || j.busy) && !r.run?.v && (!r.mission || r.mission === j)) {
    $('demo').disabled = !!j.busy || !!r.run || !r.ready || !twin
    demoText = j.busy ? '单次配送' : '重置并授权演示'
    stepName = r.lock ? '急停锁定' : j.phase
    timeline = j.busy
      ? j.label + '　·　' + (j.target ? (j.arm ? '右爪' : '左爪') : '搜索中')
      : '搜索　›　抓取　›　运输　›　送达'
  }
  if (r.slam) {
    demoText = '预设抓放演示'
    $('demo').title = '重置当前场景，切换到预设工位并授权一次演示'
    if (!j.busy && (!j.layout || r.run || !r.ready)) {
      const m = r.slam
      stepName = !r.ready
        ? r.status
        : r.run?.survey
          ? '探索中 · 第 ' + m.stops + ' 个观察点'
          : r.run?.name || (m.finished ? '可达区域探索完成' : '自主建图 · 等待授权')
      timeline = !r.ready
        ? '排除故障后需重新授权'
        : r.run?.survey
          ? '360° 扫描　›　选择观察点　›　更新地图'
          : m.finished
            ? '已停车，可保存地图或发配送口令'
            : '小砾，开始探索　·　仅授权本次探索'
    }
  }
  if (bench && !r.run && !r.mission && (r.slam || resetForDemo())) demoText = '载入抓放工位'
  setText('demo', demoText)
  if (r.bench && !r.contactor && r.interlocks) {
    stepName = 'K1 已断开'
    timeline = '样机台架 → 吸合 K1，再单独授权动作'
  } else if (r.mcu?.faultBits && !r.lock) {
    stepName = r.mcu.fault
    timeline = '电控实验 → 排除故障并复位，再重新授权'
  } else if (r.hw.fault && !r.lock) {
    stepName = r.hw.fault
    timeline = r.hw.low ? '硬件实验 → 模拟换电，再重新授权' : '硬件实验 → 卸下配重，再重新授权'
  }
  setText('stepName', stepName)
  setText('timeline', timeline)
  const st = j.target || r.physics.stations[r.focusArm ?? 1]
  $('readout').hidden = !st || pov
  if (st)
    setText(
      'readout',
      (j.target ? nameOf(j.key) + '中心 ' : '试块中心 ') +
        (st.body.translation().y * 100).toFixed(1) +
        ' cm　接触 ' +
        st.contacts +
        '/2　' +
        (st.held ? '夹持中' : st.supported ? (j.target ? '地面支撑' : '台面支撑') : '自由运动'),
    )

  setText(
    'state',
    j.paused && r.ready
      ? '配送暂停'
      : j.hideRoute && !j.busy && r.ready && !r.run
        ? '待命'
        : r.status,
  )
  $('state').classList.toggle(
    'warn',
    !r.ready || (!r.path.length && !j.hideRoute && !r.slam?.finished),
  )
  setText(
    'coord',
    r.run?.survey
      ? '探索中 · ' + r.slam.stops
      : 'X ' + r.goal.x.toFixed(2) + '  Y ' + r.goal.y.toFixed(2),
  )
  $('coord').hidden = !!j.hideRoute
  setText('routeTitle', r.slam && r.partial ? '本段路线' : '剩余路线')
  metric('route', r.path.length && !j.hideRoute ? r.length.toFixed(2) : null, 'm')
  for (const key of ['front', 'back'])
    metric(key, r.sensor && !r.slam?.lost ? r[key].toFixed(2) : null, 'm')
  metric('yaw', r.slam?.lost ? null : Math.round((r.p.a * 180) / Math.PI), '°')
  metric('velocity', r.physics.velocity.toFixed(2), 'm/s')
  setText('l', (r.motion ? r.motion.belt[0] / 0.02 : r.left).toFixed(2) + ' m/s')
  setText('r', (r.motion ? r.motion.belt[1] / 0.02 : r.right).toFixed(2) + ' m/s')
  setText('xy', r.slam?.lost ? '位置未知' : '(' + r.p.x.toFixed(2) + ', ' + r.p.y.toFixed(2) + ')')
  setText('speedval', r.speed.toFixed(2) + ' m/s')
  for (const key of ['pan', 'tilt']) {
    $(key).value = r[key]
    setText(key + 'val', r[key] + '°')
  }
  $('reset').disabled = !r.lock
  $('arrive').disabled = !r.full
  $('chips').lastElementChild.hidden = !r.full
  r.arms.forEach((a, i) =>
    setText(
      'arm' + i,
      Math.round(a.angle) +
        '°　开度 ' +
        Math.round(a.gap * 100) +
        '%　' +
        { none: '空载', table: '待抓取', held: '已夹持' }[a.item],
    ),
  )
  if (lastLog !== r.logs[0]) {
    lastLog = r.logs[0]
    show(lastLog.msg)
    if (r.slam?.finished && lastLog.msg.includes('探索完成'))
      mapNote('探索结束 · 已停车 · 可保存或继续布置房间')
    const events = r.logs.slice(1, 5)
    $('recent').hidden = !events.length
    $('recent').replaceChildren(
      ...events.map((e) => {
        const row = document.createElement('div')
        const time = document.createElement('time')
        time.textContent = e.t.toFixed(1) + ' s'
        row.append(time, document.createTextNode(e.msg))
        return row
      }),
    )
  }
}
function inspect() {
  if (!twin) return r.visible().map((o) => o.color + o.name)
  const movable = captureFrame().map((h) => nameOf(h.key))
  return [...movable, ...twin.inspect(r, pov).map((n) => '柜台陈列的' + n)]
}
function local(q) {
  if (/左(臂|手|夹爪)/.test(q)) r.focusArm = 0
  if (/右(臂|手|夹爪)/.test(q)) r.focusArm = 1
  const before = r.mission
  const wasExploring = r.run?.survey
  action(() => r.command(q, inspect))
  if ((!wasExploring && r.run?.survey) || (!before && r.mission === r.jobs)) {
    const rect = $('robot').getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > innerHeight) window.scrollTo({ top: 0, behavior: 'instant' })
  }
  if (!wasExploring && r.run?.survey) {
    previewTime = 0
    autoView = false
    setTool(0)
    view(1)
  }
  if (!before && r.mission === r.jobs) {
    setTool(0)
    autoView = true
    view(r.jobs.detail ? 2 : 1)
  }
  if ($('speak').checked && !voice) speak(r.logs[0].msg, false)
}
async function post(key, body) {
  const res = await fetch('/api/' + key, {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw Error('unavailable')
  return key === 'tts' ? res.blob() : (await res.json()).text
}
async function speak(text, remote) {
  window.speechSynthesis?.cancel()
  audio?.pause()
  if (remote && $('remoteTTS').checked) {
    try {
      const file = await post('tts', JSON.stringify({ text }))
      if (!$('network').checked || voice) return
      const url = URL.createObjectURL(file)
      audio = new Audio(url)
      audio.onended = () => URL.revokeObjectURL(url)
      await audio.play()
      return
    } catch {}
  }
  const lang = window.speechSynthesis
    ?.getVoices()
    .find((v) => v.localService && v.lang.startsWith('zh'))
  if (lang && !voice) {
    const u = new SpeechSynthesisUtterance(text)
    u.voice = lang
    u.lang = lang.lang
    speechSynthesis.speak(u)
  } else if (!voice) show(text + '（本机无可用中文语音）')
}
window.speechSynthesis?.getVoices()
function options() {
  const mock = $('mock').checked,
    online = $('network').checked || mock
  $('network').disabled = !cfg.chat || mock
  $('mock').disabled = $('network').checked
  $('outage').disabled = !mock
  if (!mock) $('outage').checked = false
  for (const [key, cap] of [
    ['picture', cfg.chat && twin],
    ['remoteVoice', cfg.asr],
    ['remoteTTS', cfg.tts],
  ]) {
    $(key).disabled = !online || mock || !cap
    if ($(key).disabled) $(key).checked = false
  }
  $('online').textContent = mock ? '本地模拟问答' : online ? '云端问答已启用' : '本地仿真'
  $('engine').textContent = online ? '仅问答' : cfg.local ? '离线中文' : '文字模拟'
  $('listen').disabled = !(cfg.local || $('remoteVoice').checked)
  $('input').placeholder = online
    ? '仅用于提问，不执行动作'
    : '输入模拟口令，试试「你面前有什么？」'
  $('available').textContent = cfg.chat
    ? '已配置云端对话，按需启用。'
    : '未配置云端，本地口令和仿真照常可用。'
}
$('network').onchange = $('mock').onchange = () => {
  epoch++
  history = []
  options()
}
$('remoteVoice').onchange = options
function offline() {
  $('network').checked = $('mock').checked = false
  history = []
  options()
  show('服务不可用，已切回本地，未执行任何新动作')
}
function mockAnswer(text) {
  if ($('outage').checked) throw Error('offline')
  if (/它|刚才/.test(text) && history.length) {
    const last = history.at(-1).content.match(/(红色|蓝色|黄色)(杯子|盒子|花盆)/)
    if (last) return '刚才提到的' + last[2] + '是' + last[1] + '的。'
  }
  if (/看到|面前|什么颜色|场景|杯子/.test(text))
    return '视野中有' + (inspect().join('、') || '一些家具，未识别到目标物品') + '。'
  if (/履带/.test(text)) return '左右履带等速同向时直行，速度不同时就会转弯。'
  return '这里只能模拟对话。可以问我看到了什么，或履带如何转弯。'
}
async function ask(text) {
  if (!text) return
  const mock = $('mock').checked
  if (!$('network').checked && !mock) return local(text)
  const ticket = ++epoch
  show('正在等待云端回答…')
  try {
    const image = $('picture').checked ? snapshot() : null
    const answer = mock
      ? '[模拟] ' + mockAnswer(text)
      : await post('chat', JSON.stringify({ text, image, history }))
    if (ticket !== epoch) return
    history = [
      ...history,
      { role: 'user', content: text },
      { role: 'assistant', content: answer },
    ].slice(-6)
    show(answer)
    if ($('speak').checked) speak(answer, true)
  } catch {
    if (ticket === epoch) offline()
  }
}
$('commands').onsubmit = (e) => {
  e.preventDefault()
  const text = $('input').value.trim()
  if (/^(急停|紧急停止|停车|停止)$/.test(text)) local(text)
  else ask(text)
  $('input').value = ''
}
async function finish() {
  const { ctx, source, stream, data, proc, timer, remote, online, ticket } = voice
  voice = null
  banner('')
  clearTimeout(timer)
  source.disconnect()
  proc.disconnect()
  stream.getTracks().forEach((t) => t.stop())
  ctx.close()
  $('listen').textContent = '语音'
  $('listen').classList.remove('danger')
  if (ticket !== epoch) return show('状态已变化，录音已取消')
  show('正在识别…')
  try {
    const text = (await post(remote ? 'asr' : 'listen', new Blob(data))).replace(/\s/g, '')
    if (ticket !== epoch || document.hidden) return
    if (!text) return show('没有听清，请再试一次')
    if (!remote && /^(停车|停止|急停|紧急停止)$/.test(text)) return local(text)
    if (online || $('mock').checked) {
      await ask(text)
      return
    }
    if (!/^(小砾|小丽|小力|停车$|停止$|停$|急停$|紧急停止$)/.test(text))
      return show('听到「' + text + '」，请先说小砾')
    // Vosk may hear the isolated 把 after the wake word as 大.
    local(text.replace(/^(小砾|小丽|小力)大(?=(?:[红黄绿蓝]色方块|杯子|盒子)送到)/, '$1把'))
    show('听到「' + text + '」 · ' + r.logs[0].msg)
  } catch {
    if (ticket === epoch) remote ? offline() : show('离线识别失败，可用文字模拟口令')
  }
}
$('listen').onclick = async () => {
  if (voice) return finish()
  window.speechSynthesis?.cancel()
  audio?.pause()
  $('listen').disabled = true
  const remote = $('remoteVoice').checked,
    online = $('network').checked
  let stream, ctx
  try {
    ctx = new AudioContext({ sampleRate: 16000 })
    await ctx.audioWorklet.addModule('./pcm.js')
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (online !== $('network').checked || remote !== $('remoteVoice').checked) throw Error()
    const source = ctx.createMediaStreamSource(stream)
    const proc = new AudioWorkletNode(ctx, 'capture-pcm'),
      data = []
    proc.port.onmessage = (e) => data.push(e.data)
    source.connect(proc)
    proc.connect(ctx.destination)
    voice = {
      stream,
      ctx,
      source,
      proc,
      data,
      remote,
      online,
      ticket: ++epoch,
      timer: setTimeout(finish, 6500),
    }
    $('listen').textContent = '结束'
    $('listen').classList.add('danger')
    show('正在录音，再点结束识别')
  } catch {
    ctx?.close()
    stream?.getTracks().forEach((t) => t.stop())
    show('无法打开麦克风，请检查授权或使用文字指令')
  } finally {
    options()
  }
}
let last = performance.now(),
  paint = 0,
  acc = 0
function frame(t) {
  if (t - last > 1000 && (r.run || r.mission)) halt()
  acc += Math.min(0.16, (t - last) / 1000) * rate
  last = t
  while (acc >= 0.02) {
    r.step(0.02)
    acc -= 0.02
  }
  if (t - paint >= 32) {
    refresh()
    map.draw(r, tool === 2, !!brush)
    if ((r.run?.survey || r.mission?.step === 'survey') && twin && r.time >= previewTime) {
      previewTime = r.time + 1.25
      try {
        captureFrame()
      } catch {
        setText('detection', '相机暂不可用，雷达继续建图')
      }
    }
    try {
      twin?.render(r, pov)
    } catch (error) {
      displayError('三维画面绘制失败', error)
    }
    paint = t
  }
  requestAnimationFrame(frame)
}
refresh()
options()
requestAnimationFrame(frame)
fetch('/api/status')
  .then((r) => r.json())
  .then((data) => {
    cfg = data
    storageReady = true
    options()
    if (!epoch && r.slam) savedMap(false, true)
  })
  .catch(() => {
    storageReady = true
    mapNote('本地服务未响应，存档仅在当前浏览器端口可用')
  })
function displayError(stage, error) {
  console.error(stage, error)
  twin = null
  r.vision = null
  if (r.run || r.mission) r.stop('画面中断，已停车')
  $('backend').textContent = '未就绪'
  $('fallback').hidden = false
  $('viewError').textContent = stage
  $('viewReason').textContent =
    '请确认本地实验室服务仍在运行。地图和手动控制仍可用。' +
    String(error?.message || error).slice(0, 200)
  $('capture').hidden = true
  refresh()
}
$('reloadView').onclick = () => location.reload()
async function startView() {
  let module
  try {
    module = await import('./twin.mjs')
  } catch (error) {
    displayError('三维模块加载失败', error)
    return
  }
  try {
    twin = module.createTwin($('robot'), r, {
      forceCPU: new URLSearchParams(location.search).get('render') === 'cpu',
      onMode(mode, reason) {
        $('backend').textContent = mode
        $('backend').title = reason
        if (mode === '软件 3D') r.log(reason + ' · 使用软件 3D')
      },
    })
    r.vision = captureFrame
    view(cameraMode)
    if (r.slam && !r.run && !r.mission && !r.jobs.any) {
      refresh()
      $('infer').click()
    }
    options()
  } catch (error) {
    displayError('三维场景初始化失败', error)
  }
}
startView()
