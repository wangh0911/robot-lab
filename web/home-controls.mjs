import { rooms } from './house13.mjs'
import { at, FREE } from './grid-path.mjs'
const $ = (id) => document.getElementById(id)
function write(id, s) {
  if ($(id).textContent !== String(s)) $(id).textContent = s
}
const clean = (s) => s.replace(/[，,。！？!?\s]/g, '')
export function mapView() {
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
  let oldMap, version
  return function draw(h, overlay) {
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
    overlay?.(c)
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
}
export function localVoice(current, issue, hint, allowWhileBusy) {
  let ticket = 0,
    recording
  function cancel() {
    ticket++
    if (recording) {
      recording.release()
      recording = null
      if ($('heard').textContent.startsWith('正在')) write('heard', '语音已取消')
    }
    write('mic', '语音')
  }
  async function mic() {
    if (recording?.finish) return recording.finish()
    if (recording) return cancel()
    cancel()
    const id = ticket,
      epoch = current().epoch,
      wasBusy = current().busy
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
      write('heard', '正在听，请说“' + hint + '”')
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
            const live = current()
            if (epoch !== live.epoch || (wasBusy && !(live.busy && allowWhileBusy?.(q))) || document.hidden)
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
  return { cancel, mic }
}
