import { config, setupCompare, locks, addRecord } from './compare10.mjs'
import { Recorder } from './runs10.mjs'
const rec = new Recorder()
const rpmOf = (v) =>
  v.mode === 3 ? (v.speed100 * Math.sign(v.request)) / 100 : (v.delta * 3000) / v.cpr
import { command, parse, Sandbox, faults, modes } from './serial10.mjs'
const el = (id) => document.getElementById(id)
const text = (id, str) => {
  if (el(id).textContent !== str) el(id).textContent = str
}
const simNotice = el('notice').textContent
const brush = el('graph').getContext('2d')
let mock = new Sandbox(),
  port,
  reader,
  writer,
  v,
  previous = '',
  history = [],
  last = 0,
  authorized = '',
  armTime = 0,
  pending = false,
  serializing = false
const encoder = new TextEncoder()
function log(s) {
  const node = document.createElement('li')
  node.textContent = new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '　' + s
  el('events').prepend(node)
  if (el('events').children.length > 6) el('events').lastChild.remove()
}
function render() {
  const live = !!v
  const f = v?.flags ?? 0
  text('state', live ? (v.reason ? faults[v.reason] : modes[v.mode]) : '等待数据')
  el('state').classList.toggle('trip', !!v?.reason)
  const mask = ['K1', '前触边', '后触边', '按钮']
  for (let i = 0; i < 4; i++) {
    const valid = !!(f & (1 << i))
    text(
      'f' + i,
      mask[i] +
        ' ' +
        (!live
          ? '—'
          : i === 0
            ? valid
              ? '吸合'
              : '断开'
            : i === 3
              ? valid
                ? '按下'
                : '松开'
              : valid
                ? '正常'
                : '断开'),
    )
    el('f' + i).classList.toggle('on', valid)
  }
  let hint = !live
    ? '等待有效 XL10 帧。检查连接、固件和串口。'
    : !(f & 16)
      ? '初始化异常。检查计数器、ADC 校准和固件。'
      : v.mode === 4
        ? '先断开 K1，排除故障、松开按钮，待稳定后清除锁止并重新校零。'
        : v.mode === 3
          ? '最长 0.5 秒。松开按钮即可停机。'
          : v.mode === 2
            ? mock
              ? '在 5 秒内按住下方模拟按钮。'
              : '在 5 秒内按住台架上的实体按钮。'
            : !v.motor
              ? 'INSPECT 自检版已锁定驱动。仅检查输入，不可点动。'
              : (f & 6) !== 6
                ? '检查两路常闭触边与接线。'
                : v.bus < 9500 || v.bus > 12000
                  ? '检查母线和分压。允许测量值 9.5–12.0 V。'
                  : !v.mode
                    ? '先断开 K1，在电机无电流且静止时校零。'
                    : !(f & 1)
                      ? mock
                        ? '勾选模拟 K1 吸合，再授权一次。'
                        : '确认台架防护后，现场手动复位 K1。'
                      : v.canArm
                        ? '选择方向和上限，授权后仍需按住按钮。'
                        : '等待轴静止、按钮松开和输入稳定。'
  const busy = !!authorized || [2, 3].includes(v?.mode)
  locks(busy, !mock)
  const cfg = config()
  const needsOpen = cfg?.pi && (!(v?.verified & (cfg.dir > 0 ? 1 : 2)) || cfg.cpr !== v?.cpr)
  const note = !cfg
    ? '请检查参数范围'
    : needsOpen
      ? '请先用相同 CPR 完成同向开环试转'
      : cfg.pi
        ? '已验证方向 · PI 闭环'
        : '开环 · 目标仅作比较'
  text('params', note)
  text('hint', v?.mode === 1 && v?.motor && (needsOpen || !cfg) ? note : hint)
  el('zero').disabled = !v?.canZero
  el('clear').disabled = v?.mode !== 4 || !!(f & 9)
  el('confirm').hidden = !!mock || !v?.motor
  el('arm').disabled =
    !cfg || needsOpen || !v?.canArm || !!authorized || (!mock && !el('approved').checked)
  el('press').disabled = !mock || ![2, 3].includes(v?.mode)
  el('press').hidden = el('practice').hidden = !mock
  el('stop').disabled = !mock && !writer
  text(
    'source',
    mock
      ? '软件演练　·　未连接硬件'
      : live
        ? '实板串口　·　' + (v.motor ? 'MOTOR' : 'INSPECT')
        : '串口模式　·　未同步',
  )
  el('source').classList.toggle('live', !mock)
  text('port', mock ? '连接 USB 串口' : '断开并返回演练')
  el('port').disabled = pending
  const rpm = v ? rpmOf(v) : 0
  for (const [id, value] of Object.entries({
    clock: live ? (v.ms / 1000).toFixed(2) + ' s' : '',
    rpm: rpm.toFixed(1),
    amps: v?.zero ? (v.ma / 1000).toFixed(3) : '—',
    pwm: (v?.duty / 10).toFixed(1),
    bus: (v?.bus / 1000).toFixed(2) + ' V',
    adc: v?.adc + ' mV',
    offset: v?.zero ? v.zero + ' mV' : '—',
    ticks: v?.ticks,
    peak: v?.zero ? (v.peak / 1000).toFixed(3) + ' A' : '—',
    bad: v?.bad,
  }))
    text(id, live ? String(value) : '—')
}
function chart() {
  const c = brush
  c.clearRect(0, 0, 960, 266)
  c.lineWidth = 1
  c.strokeStyle = '#284756'
  c.beginPath()
  for (let n = 0; n <= 10; n++) {
    c.moveTo(n * 96, 0)
    c.lineTo(n * 96, 266)
  }
  for (let n = 1; n < 6; n++) {
    c.moveTo(0, n * 44)
    c.lineTo(960, n * 44)
  }
  c.stroke()
  for (let i = 0; i < 2; i++) {
    c.lineWidth = 3
    c.strokeStyle = i ? '#ffbe68' : '#65f2d6'
    c.beginPath()
    for (const [t, r, a] of history)
      c.lineTo(958 - (history.at(-1)[0] - t) * 0.095, i ? 257 - a * 0.12 : 132 - r * 4)
    c.stroke()
  }
}
function receive(msg) {
  if (!msg || (v && msg.ms === v.ms)) return
  if (v && msg.ms < v.ms) {
    authorized = ''
    history = []
    el('approved').checked = false
    addRecord(rec.finish())
    log('检测到计时重置，原授权作废')
  }
  v = msg
  last = performance.now()
  if (authorized && (v.id !== authorized || v.mode === 4)) authorized = ''
  // Never maintain the physical lease from cached or repeated telemetry.
  if (!mock && authorized === v.id && [2, 3].includes(v.mode) && !document.hidden) send('H')
  if (authorized && v.mode === 1 && performance.now() - armTime > 200) {
    stop()
    log('授权未被确认，已撤销')
  }
  if (mock && ![2, 3].includes(v.mode)) mock.hold = false
  const label =
    modes[v.mode] +
    ' · ' +
    (v.reason ? faults[v.reason] : v.request ? v.request / 10 + '%' : 'PWM ' + v.duty / 10 + '%')
  if (previous !== label) {
    previous = label
    log(label)
  }
  const rpm = rpmOf(v)
  history.push([v.ms, rpm, v.ma])
  while (history.length > 510 || v.ms - history[0][0] > 10000) history.shift()
  if (v.motor) addRecord(rec.push(v, mock ? 'SIM' : 'MOTOR', mock ? mock.loss : 0))
  render()
  chart()
}
function send(op, n = 0) {
  if (!v && op !== '!') return
  const packet = command(v?.id, op, n)
  if (mock) {
    mock.send(packet)
    return
  }
  if (!writer || (!v && op !== '!') || (serializing && op === 'H')) return
  serializing = true
  writer
    .write(encoder.encode(packet))
    .catch(() => {
      authorized = ''
      text('notice', '写入失败，请按下硬件急停并隔离动力。')
    })
    .finally(() => {
      serializing = false
    })
}
function stop() {
  authorized = ''
  el('approved').checked = false
  if (mock) mock.hold = false
  if (v || (!mock && writer && last)) send('!')
  render()
}
function clearScreen() {
  v = null
  last = 0
  history = []
  addRecord(rec.finish())
  previous = ''
  authorized = ''
  el('approved').checked = false
  el('events').replaceChildren()
  render()
  chart()
}
el('zero').onclick = () => send('Z')
el('arm').onclick = () => {
  if (!v?.canArm || el('arm').disabled || performance.now() - last > 120) return
  const c = config()
  if (!c) return
  if (mock) mock.loss = +el('loss').value
  armTime = performance.now()
  authorized = v.id
  send('A', c)
  el('approved').checked = false
  render()
}
el('clear').onclick = () => send('C')
el('approved').onchange = render
el('abort').onclick = el('stop').onclick = stop
for (const e of document.querySelectorAll('#live input,#live select,#tune button,#live button'))
  e.addEventListener(e.tagName === 'BUTTON' ? 'click' : 'input', () => {
    el('approved').checked = false
    render()
  })
el('k1').onchange = (e) => {
  if (mock) mock.k1 = e.target.checked
}
el('issue').onchange = (e) => {
  if (mock) mock.issue = e.target.value
}
el('press').onpointerdown = (e) => {
  if (mock && v?.mode === 2) {
    el('press').setPointerCapture(e.pointerId)
    mock.hold = true
  }
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  el('press').addEventListener(name, () => {
    if (mock) mock.hold = false
  })
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') stop()
})
for (const evt of ['blur', 'pagehide']) window.addEventListener(evt, stop)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop()
})
async function readDevice(p) {
  const decoder = new TextDecoder()
  let partial = ''
  try {
    reader = p.readable.getReader()
    while (port === p) {
      const { value, done } = await reader.read()
      if (done) break
      const lines = (partial + decoder.decode(value, { stream: true })).split('\n')
      partial = lines.pop()
      if (partial.length > 180) partial = ''
      for (const row of lines) {
        const msg = parse(row)
        if (!msg) continue
        if (!last) {
          log('XL10 已同步')
          text('notice', '实板已识别。请使用现场急停，开关网页不能保证动力隔离。')
        }
        receive(msg)
      }
    }
  } catch {
    log('串口读取中断')
  } finally {
    reader?.releaseLock()
    reader = null
    if (port === p && !pending) {
      addRecord(rec.finish())
      v = null
      authorized = ''
      render()
      text('notice', '串口已失联，请现场隔离动力。可断开并返回演练。')
    }
  }
}
async function closeDevice() {
  stop()
  const p = port
  port = null
  try {
    await reader?.cancel()
  } catch {}
  try {
    await writer?.close()
  } catch {}
  writer?.releaseLock()
  writer = null
  try {
    await p?.close()
  } catch {}
  mock = new Sandbox()
  el('k1').checked = false
  el('issue').value = ''
  clearScreen()
  text('notice', simNotice)
}
el('port').onclick = async () => {
  if (pending) return
  if (!navigator.serial) {
    text('notice', '此浏览器没有 Web Serial，请用桌面版 Chrome 或 Edge 访问本地地址。')
    return
  }
  pending = true
  render()
  try {
    if (!mock) {
      await closeDevice()
      return
    }
    stop()
    const p = await navigator.serial.requestPort()
    await p.open({ baudRate: 115200 })
    port = p
    mock = null
    clearScreen()
    writer = p.writable.getWriter()
    text('notice', '等待 XL10 固件遥测。若串口选错，请先断开。')
    readDevice(p)
  } catch (e) {
    if (port) await closeDevice()
    text(
      'notice',
      e.name === 'NotFoundError'
        ? simNotice
        : '未能打开串口。请关闭其他串口程序，确认板卡驱动和连接。',
    )
  } finally {
    pending = false
    render()
  }
}
setInterval(() => {
  if (!mock && v && performance.now() - last > 220) {
    stop()
    addRecord(rec.finish())
    v = null
    render()
    log('遥测超时，授权作废')
  }
  if (mock && authorized && v?.id === authorized && !document.hidden && mock.issue !== 'link')
    send('H')
  if (mock) receive(mock.step(20))
}, 20)
setupCompare()
render()
