import { createServer } from 'node:http'
import { createServer as https } from 'node:https'
import { randomBytes } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { Duty } from './web/mission37.mjs'
import { Controller as Basic, initial as defaultPlan, select } from './tools/sim37/controller.mjs'
import { journal } from './tools/sim37/store.mjs'
const env = process.env,
  port = Number(env.PORT37 || 8798),
  mobile = port + 1
const v39 = env.XIAOLI_EDITION === '39'
const assistant = v39 ? new (await import('./tools/sim39/assist.mjs')).Assistant() : null
const edition = v39
  ? await import('./tools/sim39/controller.mjs')
  : env.XIAOLI_EDITION === '38'
    ? await import('./tools/sim38/controller.mjs')
    : null
const Controller = edition?.Controller ?? Basic,
  initial = edition?.initial ?? defaultPlan,
  page = v39 ? 'lab39.html' : edition ? 'lab38.html' : 'lab37.html'
const db = journal(env.STORE37 || 'state/sim37.sqlite', initial)
let controller = new Controller(db.read(), db.save),
  speed = 12,
  pair = null,
  listener = null
let preview
function resting() {
  const s = controller.s
  if (preview?.id !== s.id && edition) preview = { id: s.id, ...edition.preview(s) }
  if (preview?.id !== s.id) {
    const h = new Duty({
      seed: s.seed,
      known: s.known,
      bay: s.bay,
      box: s.box,
      to: select(s.queue, s.clock).next.to,
      soc: s.power.soc,
      health: s.power.health,
      temp: s.power.temp,
      fault: s.fault,
    })
    preview = { id: s.id, frame: h.snapshotFrame(), config: h.cfg }
    h.dispose()
  }
  return preview
}
const tls = env.CERT37 && env.KEY37
const nets = () =>
  env.LOOPBACK37 === '1'
    ? ['127.0.0.1']
    : Object.values(networkInterfaces())
        .flat()
        .filter(
          (n) =>
            n.family === 'IPv4' &&
            !n.internal &&
            /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
        )
        .map((n) => n.address)
const close = () => {
  pair = null
  if (listener) {
    listener.close()
    listener.closeAllConnections()
    listener = null
  }
}
async function pairPhone(address) {
  if (!nets().includes(address)) throw Error('请选择本机家庭网络地址')
  close()
  const token = randomBytes(24).toString('hex')
  const url = (tls ? 'https' : 'http') + '://' + address + ':' + mobile + '/phone37.html#' + token
  const handler = serve(true)
  const server = tls
    ? https({ cert: readFileSync(env.CERT37), key: readFileSync(env.KEY37) }, handler)
    : createServer(handler)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(mobile, address, resolve)
  })
  listener = server
  pair = { token, address, url, until: Date.now() + 8 * 3600000 }
  try {
    const { default: make } = await import('qrcode-generator')
    const qr = make(0, 'M')
    qr.addData(url)
    qr.make()
    if (pair?.token === token) pair.image = qr.createDataURL(4, 16)
  } catch {}
}
const mime = { '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }
const phoneFiles = ['phone37.html', 'phone37.mjs', 'phone37.css']
function serve(remote) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    )
    const send = (code, data, type = 'application/json') => {
      res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' })
      res.end(type === 'application/json' ? JSON.stringify(data) : data)
    }
    const deny = () => send(403, { error: '无效请求或配对已过期' })
    const host = req.headers.host
    const local = ['127.0.0.1:' + port, 'localhost:' + port]
    if (
      remote
        ? !pair || Date.now() > pair.until || host !== pair.address + ':' + mobile
        : !local.includes(host)
    )
      return deny()
    const origin = (remote && tls ? 'https' : 'http') + '://' + host
    if (req.headers.origin && req.headers.origin !== origin) return deny()
    const path = req.url.split('?')[0].slice(1) || (remote ? 'phone37.html' : page)
    if (!path.startsWith('api37/')) {
      if (
        req.method !== 'GET' ||
        !/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/.test(path) ||
        !mime[extname(path)] ||
        (remote && !phoneFiles.includes(path))
      )
        return deny()
      try {
        return send(200, readFileSync(new URL('./web/' + path, import.meta.url)), mime[extname(path)])
      } catch {
        return send(404, { error: '找不到文件' })
      }
    }
    if (remote && req.headers.authorization !== 'Bearer ' + pair.token) return deny()
    if (!remote && req.headers['sec-fetch-site'] === 'cross-site') return deny()
    if (!remote && edition && req.method === 'GET' && path === 'api37/eye') {
      const frame = controller.h?.frame
      if (!frame?.rgba) return send(204, '', 'application/octet-stream')
      const rgba = new Uint32Array(frame.rgba.buffer, frame.rgba.byteOffset, 640 * 400)
      const out = new Uint32Array(320 * 200)
      for (let i = 0; i < out.length; i++) out[i] = rgba[Math.floor(i / 320) * 1280 + (i % 320) * 2]
      return send(200, Buffer.from(out.buffer), 'application/octet-stream')
    }
    if (req.method === 'GET' && path === 'api37/status') {
      const s = controller.view()
      if (remote) {
        delete s.config
        delete s.logs
        delete s.options
        if (edition) {
          for (const k of [
            'sensors',
            'history',
            'edits',
            'preferences',
            'memory',
            'service',
            'vision',
            'text',
            'info',
          ])
            delete s[k]
        }
        s.frame = s.frame ? { p: s.frame.p, load: s.frame.load } : null
        s.queue = s.queue.slice(0, 3)
      } else {
        if (!s.frame && s.queue.length) Object.assign(s, resting())
        s.speed = speed
        s.nets = nets()
        s.pair = pair && { url: pair.url, image: pair.image, until: pair.until }
      }
      return send(200, s)
    }
    if (!remote && req.method === 'GET' && path === 'api37/report') return send(200, controller.s)
    if (
      req.method !== 'POST' ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers.origin !== origin
    )
      return deny()
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > (v39 && !remote && path === 'api37/assist' ? 610000 : v39 ? 6000 : 2500))
          return deny()
      }
      const q = JSON.parse(raw)
      if (q.id !== controller.s.id) return send(409, { error: '计划已变化，请刷新' })
      if (remote && path !== 'api37/ack') return deny()
      const s = controller.s
      switch (path) {
        case 'api37/assist':
          if (!assistant || remote) return deny()
          return send(200, await assistant.handle(q, s))
        case 'api37/config':
          if (['run', 'paused', 'recover', 'rebuild'].includes(s.mode)) throw Error('先结束或急停原计划')
          if (s.alarm && !s.alarm.ack) throw Error('请先确认求助事件')
          {
            const data = initial(q.options, s)
            db.save(data)
            controller.dispose()
            controller = new Controller(data, db.save)
          }
          break
        case 'api37/forget':
          if (!edition || !['ready', 'done'].includes(s.mode)) return deny()
          if (v39) s.homes = {}
          s.archive = { memory: {}, guide: null, map: null }
          s.home.scene.memory = {}
          s.home.oldGuide = null
          db.save(s)
          break
        case 'api37/start':
          if (
            v39 &&
            s.home.face &&
            s.home.steps.some((t) => t.kind === 'follow') &&
            !assistant.verified(s.id)
          )
            throw Error('请先在本机完成人脸复核')
          controller.start()
          if (v39) assistant.ok = null
          break
        case 'api37/pause':
          controller.pause()
          break
        case 'api37/cut':
          if (!['run', 'paused'].includes(s.mode)) throw Error('没有正在运行的作业')
          controller.interrupt()
          controller = new Controller(db.read(), db.save)
          break
        case 'api37/stop':
          if (!['run', 'paused', 'rebuild', 'recover'].includes(s.mode)) throw Error('已停止')
          controller.fail('人工急停，禁止自动恢复', true)
          break
        case 'api37/ack':
          controller.ack(q.alarm)
          break
        case 'api37/speed':
          if (![1, 4, 12, 40, 100].includes(q.value)) return deny()
          speed = q.value
          break
        case 'api37/pair':
          await pairPhone(q.address)
          break
        case 'api37/unpair':
          close()
          break
        default:
          return deny()
      }
      return send(200, { ok: true })
    } catch (e) {
      return send(400, { error: e.message })
    }
  }
}
const desk = createServer(serve(false))
desk.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/' + page))
let last = performance.now()
function pump() {
  if (pair && Date.now() > pair.until) close()
  const now = performance.now(),
    delta = Math.min(120, now - last)
  last = now
  const s = controller.s
  if (s.mode === 'run' || s.mode === 'rebuild') {
    const rebuilding = s.mode === 'rebuild',
      parked = !!controller.h?.parkStep
    const limit = rebuilding
      ? 2000
      : parked
        ? Math.min(140, Math.ceil(speed * delta * 0.08))
        : Math.ceil((speed * delta) / 5)
    for (let i = 0; i < limit; i++) {
      if (controller.h?.pending && !controller.h.resumeCloud) break
      controller.tick()
      if (
        s.mode !== (rebuilding ? 'rebuild' : 'run') ||
        (!rebuilding && parked !== !!controller.h?.parkStep) ||
        performance.now() - now > 22
      )
        break
    }
  }
  setTimeout(pump, ['run', 'rebuild'].includes(s.mode) ? 6 : 100)
}
pump()
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    controller.persist()
    controller.dispose()
    db.close()
    close()
    desk.close()
    process.exit()
  })
