import { examples, layout } from './plan39.mjs'
import { homePlan } from './house13.mjs'
export { examples }
const $ = (id) => document.getElementById(id)
let edits = [],
  active = false,
  state,
  act,
  working = false,
  priorMode,
  drag = -1
function change() {
  $('config').oninput()
  paint()
}
function paint() {
  const c = $('editor').getContext('2d')
  const items = layout(+$('layout').value, homePlan)
  c.fillStyle = '#e8f1ec'
  c.fillRect(0, 0, 800, 540)
  c.fillStyle = '#c2d8d2'
  for (let i = 0; i < 8; i++) c.fillRect(i * 100, 0, 1, 540)
  for (let i = 0; i < 6; i++) c.fillRect(0, 540 - i * 100, 800, 1)
  for (const b of items) {
    if (b.name === '电视柜' && $('text').value.match(/整理|收拾|收好/)) continue
    c.fillStyle = b.name === '墙' ? '#30494e' : '#98b9ad'
    c.fillRect(b.x * 100, 540 - b.y * 100, b.w * 100, -b.h * 100)
  }
  c.fillStyle = '#0b6577'
  c.font = '18px sans-serif'
  c.fillText('出发', 124, 386)
  c.fillStyle = '#d87938'
  edits.forEach((e, i) => {
    const w = 100 * (e.w || 0.16),
      h = 100 * (e.h || 0.16)
    c.fillRect(e.x * 100 - w / 2, 540 - e.y * 100 - h / 2, w, h)
    c.fillText(i + 1 + ' ' + (e.color || e.type), e.x * 100 - w / 2, 535 - e.y * 100 - h / 2)
  })
  $('editStatus').textContent = edits.length + ' / 12 项改动'
}
export function lock(s, ok) {
  active = ok && !['run', 'paused', 'recover', 'rebuild'].includes(s.mode)
  for (const k of ['undo', 'resetEdits', 'saveEdits', 'loadEdits', 'piece', 'ew', 'eh'])
    $(k).disabled = !active
  $('listen').disabled = working || !ok
  for (const k of ['enroll', 'verify', 'clear']) $(k).disabled = working || !ok
}
export function reset(s) {
  edits = structuredClone(s.edits)
  $('layout').value = s.preferences.layout
  $('text').value = s.text
  $('identity').textContent = ''
  paint()
}
export function options() {
  return { layout: +$('layout').value, edits, brief: $('brief').checked, face: $('face').checked }
}
function speak(text) {
  if (!$('speak').checked || !window.speechSynthesis) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'zh-CN'
  const voices = speechSynthesis.getVoices()
  const voice = voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('zh'))
  if (!voice) {
    $('response39').textContent = '当前浏览器未提供本地中文声音'
    return
  }
  u.voice = voice
  speechSynthesis.speak(u)
}
export function draw(s, rows, list) {
  const r = s.service
  if (r.exploration)
    rows.push([
      '探索',
      r.exploration.stops + ' 个前沿 · ' + r.exploration.scans + ' 次匹配',
      '峰值 ' + r.exploration.peakMm.toFixed(1) + ' mm',
    ])
  if (r.owner?.reacquired) rows.push(['跟随', '已重新核对身份', r.owner.reacquired + ' 次'])
  for (const t of r.grips || [])
    rows.push(['抓取', t.kind + ' · 开度 ' + t.width.toFixed(1) + ' mm', '预紧 ' + t.preload + ' mm'])
  list(
    'history',
    [...s.history].reverse().map((t) => [t.changed ? '移位' : '见到', t.name + ' · ' + t.room, t.landmark]),
    '此户型尚无已验收的观察记录。',
  )
  if (priorMode !== s.mode && priorMode) {
    if (s.mode === 'done')
      speak(r.answers?.map((t) => t.query + '在' + t.room).join('，') || '家庭任务已完成')
    if (s.mode === 'run') speak('开始执行计划')
    if (s.mode === 'help') speak('已停车，需要帮助。' + s.alarm.text)
  }
  priorMode = s.mode
}
async function run(op, data = {}, id = 'response39') {
  if (working || !state()) return
  working = true
  lock(state(), true)
  const key = state().id,
    original = $('text').value
  $(id).textContent = op === 'speech' ? '请说话，正在使用本机麦克风…' : '处理中…'
  try {
    const r = await fetch('/api37/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, id: key, ...data }),
    })
    const b = await r.json()
    if (!r.ok) throw Error(b.error)
    if (key !== state().id) throw Error('计划已切换，结果已丢弃')
    if (b.text && original !== $('text').value && !/^(急停|停止|暂停)$/.test(b.text))
      throw Error('指令已经修改，保留当前输入')
    if (b.text) accept(b.text, op === 'speech')
    else $(id).textContent = b.status
  } catch (e) {
    $(id).textContent = e.message
  } finally {
    working = false
    lock(state(), true)
  }
}
function accept(text, voice) {
  const v = text.trim().replace(/[。！]/g, '')
  $('response39').textContent = (voice ? '听到「' : '建议「') + v + '」'
  if (voice && /^(停止|急停)$/.test(v) && !$('stop').disabled) return act('stop')
  if (voice && v === '暂停' && !$('pause').disabled) return act('pause')
  if (!active || /^(停止|急停|暂停)$/.test(v)) return
  $('text').value = v
  $('text').dispatchEvent(new Event('input', { bubbles: true }))
  $('response39').textContent += ' · 请生成并核对计划'
}
export function init(get, action) {
  state = get
  act = action
  window.speechSynthesis?.getVoices()
  $('layout').onchange = paint
  $('presets').addEventListener('click', paint)
  $('text').addEventListener('input', paint)
  const board = $('editor')
  const pos = (e) => {
    const b = board.getBoundingClientRect()
    return {
      x: +(((e.clientX - b.left) / b.width) * 8).toFixed(2),
      y: +(((b.bottom - e.clientY) / b.height) * 5.4).toFixed(2),
    }
  }
  board.onpointerdown = (e) => {
    if (!active) return
    const p = pos(e)
    drag = edits.findLastIndex(
      (t) => Math.abs(t.x - p.x) < (t.w || 0.24) / 2 && Math.abs(t.y - p.y) < (t.h || 0.24) / 2,
    )
    if (drag < 0) {
      if (edits.length >= 12) return
      const type = $('piece').value
      edits.push(
        type.includes('色')
          ? { type: 'item', color: type[0], ...p }
          : { type, w: +$('ew').value, h: +$('eh').value, ...p },
      )
      drag = edits.length - 1
    }
    board.setPointerCapture(e.pointerId)
    change()
  }
  board.onpointermove = (e) => {
    if (drag >= 0 && active && edits[drag]) {
      Object.assign(edits[drag], pos(e))
      change()
    }
  }
  board.onlostpointercapture = () => (drag = -1)
  $('undo').onclick = () => {
    edits.pop()
    change()
  }
  $('resetEdits').onclick = () => {
    edits = []
    change()
  }
  $('saveEdits').onclick = () => {
    localStorage.setItem('xiaoli39', JSON.stringify({ layout: +$('layout').value, edits }))
    $('editStatus').textContent = '已保存在本浏览器'
  }
  $('loadEdits').onclick = () => {
    const b = JSON.parse(localStorage.getItem('xiaoli39') || 'null')
    if (!b) return
    $('layout').value = b.layout
    edits = b.edits
    change()
  }
  $('suggest').onclick = () => {
    if (!state().vision.ready) {
      $('response39').textContent = '云端规划未配置，仍可直接生成本地计划。'
      return
    }
    if (confirm('把本次文字指令发送给 ' + state().vision.host + ' 生成建议计划？可能计费。'))
      run('plan', { text: $('text').value })
  }
  $('listen').onclick = () => {
    window.speechSynthesis?.cancel()
    run('speech')
  }
  $('dictate').onclick = () => {
    const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognizer) {
      $('response39').textContent = '浏览器不支持听写，请使用离线语音。'
      return
    }
    if (!confirm('自由听写可能将麦克风音频发送至浏览器的语音服务，是否继续？')) return
    const a = new Recognizer(),
      key = state().id
    a.lang = 'zh-CN'
    a.onresult = (e) => {
      if (state().id === key) accept(e.results[0][0].transcript, true)
    }
    a.onerror = () => ($('response39').textContent = '听写不可用，请使用离线语音。')
    a.start()
  }
  for (const k of ['enroll', 'verify'])
    $(k).onclick = async () => {
      try {
        const file = $('portrait').files[0]
        if (!file) throw Error('请先选择本人照片')
        const img = await createImageBitmap(file)
        const c = document.createElement('canvas'),
          f = Math.min(1, 640 / Math.max(img.width, img.height))
        c.width = img.width * f
        c.height = img.height * f
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        img.close()
        $('portrait').value = ''
        await run(k, { jpeg: c.toDataURL('image/jpeg', 0.88).split(',')[1] }, 'identity')
      } catch (e) {
        $('identity').textContent = e.message
      }
    }
  $('clear').onclick = () => run('clear', {}, 'identity')
}
