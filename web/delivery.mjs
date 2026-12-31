import { mech as M } from './spec15.mjs'
import { clearance, dist, plan, W, H, clamp } from './sim.mjs'
import { REST, REACH, SIDE } from './physics.mjs'

import { cargo, nameOf } from './loads.mjs'
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export function point(item) {
  const v = item.body.translation()
  return { x: v.x, y: -v.z }
}
function pad(item) {
  const { x, y } = point(item)
  const half = Math.max(item.shape.w, item.shape.d) / 2
  return { x: x - half, y: y - half, w: 2 * half, h: 2 * half }
}
// Axis-aligned near-field RGB-D spans. Do not infer orientation from a physics body.
export function fitGrip(hit,profile,heading,rotate=false) {
 if(!profile||![hit.peak,hit.dx,hit.dy,heading].every(Number.isFinite)||Math.abs(hit.peak-profile.h)>.009)return null
 const fits=(x,y)=>Math.abs(hit.dx-x)<=.012&&Math.abs(hit.dy-y)<=.012
 const normal=fits(profile.w,profile.d),turned=rotate&&hit.key==='盒'&&fits(profile.d,profile.w)
 if(!normal&&!turned)return null
 const alongX=Math.abs(Math.cos(heading))>.5
 return {width:alongX!==turned?profile.d:profile.w,turned}
}
function docks(p, boxes) {
  const out = []
  for (const arm of [1, 0])
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const u = Math.cos(a),
        v = Math.sin(a),
        side = arm ? -SIDE : SIDE
      const pose = { x: p.x - REACH * u + side * v, y: p.y - REACH * v - side * u, a }
      const pre = { x: pose.x - 0.24 * u, y: pose.y - 0.24 * v }
      if (
        [pose, pre, { x: (pose.x + pre.x) / 2, y: (pose.y + pre.y) / 2 }].every(
          (q) => clearance(q, boxes) > 0.52,
        )
      )
        out.push({ arm, pose, pre })
    }
  return out
}
const names = {
  scan: '转身搜索',
  explore: '前往观察点',
  survey: '探测交付路线',
  pick: '接近目标',
  check: '近距复核',
  dock: '精确靠近',
  aim: '对准物品',
  lower: '下探夹爪',
  close: '夹紧物品',
  lift: '提起物品',
  carry: '运输避障',
  park: '对准收货点',
  down: '轻放物品',
  open: '松开夹爪',
  raise: '收回夹爪',
  back: '退出交付区',
}
export class Delivery {
  constructor(r) {
    this.r = r
    this.items = []
    this.zones = []
    this.arm = 1
    this.phase = '等待配送指令'
  }
  get any() {
    return this.items.length + this.zones.length > 0
  }
  get hideRoute() {
    return (
      this.layout &&
      (!this.busy || !['pick', 'dock', 'carry', 'explore', 'survey'].includes(this.step))
    )
  }
  get detail() {
    return ['aim', 'lower', 'close', 'lift', 'park', 'down', 'open', 'raise', 'back'].includes(
      this.step,
    )
  }
  footprints(skip) {
    return this.items.filter((t) => t !== skip && !(this.carrying && t === this.target)).map(pad)
  }
  get free() {
    return this.r.slam
      ? this.r.slam.field(this.measure)
      : this.r.world.concat(this.footprints(this.target))
  }
  get ignore() {
    if (!this.busy) return null
    if (this.step === 'back') return this.zone
    return this.carrying || this.step === 'dock' ? this.measure : null
  }
  zoneBusy(zone) {
    if (!this.r.slam) return this.items.some((t) => dist(point(t), zone) < 0.2)
    return this.r.slam.cargo.some((p) => dist(p, zone) < 0.21)
  }
  unsafe(p) {
    if (this.r.slam) {
      const skip = this.ignore
      return this.r.slam.cargo.some(
        (q) =>
          (!skip || dist(skip, q) > 0.155) && dist(p, q) < 0.43 && dist(p, q) < dist(this.r.p, q),
      )
    }
    return this.items.some((t) => {
      if (this.busy && t === this.target) return false
      const q = point(t)
      return dist(p, q) < 0.43 && dist(p, q) < dist(this.r.p, q)
    })
  }
  overlaps(p, d, skip) {
    return (
      this.items.some((t) => t !== skip && dist(p, point(t)) < d) ||
      this.zones.some((z) => z !== skip && dist(p, z) < d)
    )
  }
  place(key, p) {
    const r = this.r
    if (key === '障碍') return r.add(p)
    if (r.physics.stations.some(Boolean) || (r.mission && r.mission !== this))
      return r.log('请先重置旧版试块演示')
    if (key === '擦除') {
      const b = r.extra.find(
        (b) => Math.abs(b.x + 0.25 - p.x) < 0.29 && Math.abs(b.y + 0.25 - p.y) < 0.29,
      )
      if (b) {
        r.stop()
        r.extra = r.extra.filter((x) => x !== b)
        r.known = r.known.filter((x) => x !== b)
        r.physics.sync(r)
        r.grid.fill(0)
        r.physics.world.step()
        r.sense()
        r.replan()
        return r.log(r.slam ? '障碍已移除，等待雷达复测' : '已移除障碍，路线已更新')
      }
    }
    if (this.busy || r.run) return r.log('任务中只能增减障碍，其他编辑请先结束任务')
    let prev
    if (key === '擦除') {
      prev = [...this.items, ...this.zones]
        .filter((t) => dist(t.body ? point(t) : t, p) < 0.26)
        .sort((a, b) => dist(a.body ? point(a) : a, p) - dist(b.body ? point(b) : b, p))[0]
      if (!prev) return r.log('请点选物品、收货点或新增障碍')
    } else {
      prev = [...this.items, ...this.zones].find((t) => t.key === key)
      if (!cargo[key] && !['一', '二', '三'].includes(key)) return r.log('未知类型')
      if (
        clearance(p, r.world) < (cargo[key] ? 0.11 : 0.22) ||
        dist(r.p, p) < (cargo[key] ? 0.56 : 0.28) ||
        this.overlaps(p, 0.38, prev)
      )
        return r.log('请选空地，远离墙体、机器人和其他标记')
    }
    if (prev?.body) r.physics.world.removeRigidBody(prev.body)
    this.items = this.items.filter((t) => t !== prev)
    this.zones = this.zones.filter((t) => t !== prev)
    if (cargo[key])
      this.items.push({
        ...r.physics.cargo(p, cargo[key]),
        key,
        hex: cargo[key].hex,
        shape: cargo[key],
      })
    else if (key !== '擦除') this.zones.push({ key, ...p })
    this.target = null
    this.step = null
    this.layout = this.any
    this.phase = '等待配送指令'
    r.replan()
    return r.log(key === '擦除' ? '已移除标记' : (prev ? '已移动' : '已放置') + nameOf(key))
  }
  sample(vision = false) {
    this.place('障碍', { x: 2.6, y: 1.34 })
    this.place(vision ? '杯' : '红', { x: 2.28, y: 2.64 })
    this.place(vision ? '盒' : '蓝', { x: 6.72, y: 1.98 })
    this.place('一', { x: 6.6, y: 3.85 })
    this.place('二', { x: 1.15, y: 2.55 })
    if (vision) return this.r.log('已放入杯子和盒子，请说「小砾，把杯子送到一号点」')
    return this.r.log('示例就绪，请说「小砾，把红色方块送到一号点」')
  }
  command(q) {
    if (q === '取消配送' && this.busy) {
      if (this.carrying || this.step === 'close') {
        this.r.stop()
        return this.r.log('已暂停并保持夹爪，请继续配送或重置场景')
      }
      return this.finish('配送已取消')
    }
    if (q === '继续配送' || q === '继续送货') return this.resume()
    q = q.replace(/红色(?=杯子|水杯|茶杯)/, '').replace(/蓝色(?=盒子|纸盒)/, '')
    const m = q.match(
      /^(?:请)?(?:帮我)?(?:寻找|找到|搜索|找|拿起|抓取)?(?:把|将)?(?:([红蓝绿黄])色?(?:方块|积木|小方块|物品)|(杯子?|水杯|茶杯|盒子?|小盒子|纸盒))(?:并|然后|并把它|并将它|然后把它)?(?:送到|放到|送去|送至|搬到|送往)([一二三123])号(?:点|店|区|位置|台|收货点)$/,
    )
    if (!m) return null
    const r = this.r
    if (!r.ready || r.run || this.busy || r.mission || r.physics.stations.some(Boolean))
      return r.log('需底盘空闲、无试块且安全状态正常，暂停的任务可说继续配送')
    const num = { 1: '一', 2: '二', 3: '三' }[m[3]] || m[3]
    const zone = this.zones.find((z) => z.key === num)
    if (!zone) return r.log('请先在地图上放置' + num + '号点')
    if (this.zoneBusy(zone)) return r.log('收货点已有物品，请换一个点')
    if (!r.vision) return r.log('头部相机未就绪，无法开始配送')
    return this.begin(m[1] || (m[2].includes('杯') ? '杯' : '盒'), zone, num + '号点')
  }
  begin(key, zone, destination) {
    const r = this.r
    this.layout = true
    this.zone = zone
    this.key = key
    this.label = nameOf(this.key) + ' → ' + destination
    this.busy = true
    this.paused = this.carrying = false
    this.rejectedDocks = []
    this.target = null
    this.grip = 0
    this.visited = []
    this.surveyed = []
    this.measure = null
    this.nextFrame = 0
    r.mission = this
    if (!r.slam) r.known = [...r.extra]
    r.completed = false
    for (const a of r.arms) {
      a.target = a.extension = 0
      a.open = 1
    }
    r.pan = 0
    r.tilt = -26
    this.scan()
    return r.log('已授权本次配送 · ' + this.label)
  }
  set(step) {
    this.recheck = null
    this.alignedAt = null
    this.step = step
    this.phase = names[step]
    this.elapsed = 0
    this.r.log(this.phase + ' · ' + this.label)
  }
  brake() {
    this.r.left = this.r.right = 0
    this.r.physics.brake()
  }
  interrupt() {
    if (!this.busy) return
    this.paused = true
    this.phase = '已暂停 · 继续配送需授权'
  }
  resume() {
    const r = this.r
    if (!this.paused || !r.ready || r.run || r.mission) return r.log('没有可恢复的任务或故障未解除')
    r.mission = this
    this.paused = false
    if (!r.slam) r.known = [...r.extra]
    if (this.step === 'dock') {
      const result = plan(r.p, this.pick.pose, this.free)
      if (result.path.length !== 2) return this.finish('靠近路线受阻，请调整障碍')
      this.navigate('dock', result)
    } else if (this.step === 'carry') this.transport()
    else if (['pick', 'survey'].includes(this.step)) this.approach()
    else if (['scan', 'explore'].includes(this.step)) this.scan()
    else this.set(this.step)
    return r.log(this.phase)
  }
  finish(msg) {
    this.busy = this.paused = this.carrying = false
    this.phase = msg
    this.step = null
    const r = this.r
    r.stop()
    r.pan = r.tilt = 0
    for (const a of r.arms) {
      a.extension = 0
      a.open = 1
    }
    r.replan()
    return r.log(msg)
  }
  scan() {
    this.brake()
    this.swept = 0
    this.last = this.r.p.a
    this.r.path = []
    this.set('scan')
  }
  navigate(step, result) {
    const r = this.r
    if (r.slam && r.hw.disturbed && ['pick', 'carry', 'explore'].includes(step)) {
      const field = step === 'carry' ? this.free : r.boxes
      // Turn before the delivery point so an unequal left/right slip during
      // alignment can still be corrected on the last straight approach.
      const end = result.path.at(-1)
      let alignFirst = false
      if (
        step === 'carry' &&
        this.drop &&
        dist(r.p, end) > 0.32 &&
        field.clear(this.drop.pre, end)
      ) {
        const approach = field.plan(r.p, this.drop.pre)
        if (approach.path.length) {
          result = approach
          alignFirst = true
        }
      }
      const wide = field.padded()
      const alternative = wide.plan(r.p, result.path.at(-1))
      result = alternative.path.length ? wide.centerBends(alternative) : field.centerBends(result)
      if (alignFirst) result.path.push(end)
    }
    r.applyRoute(result)
    r.goal = { ...r.path.at(-1) }
    r.run = { name: names[step], nav: true, remain: Infinity, ttl: 200 }
    this.set(step)
  }
  arrive() {
    if (this.step === 'survey') this.approach()
    else if (this.step === 'explore') this.scan()
    else if (this.step === 'pick') this.set('check')
    else this.set(this.step === 'dock' ? 'aim' : 'park')
  }
  obstructed() {
    const r = this.r,
      step = this.step
    const field = r.slam.field(this.ignore)
    const result = field.plan(r.p, r.goal)
    r.run = null
    if (step === 'dock') {
      r.stop('精确靠近时出现障碍，已停止配送')
      return
    }
    if (result.path.length) {
      this.navigate(step, result)
      return r.log('雷达发现障碍，已重新规划 · ' + this.phase)
    }
    if (step === 'carry') return this.transport()
    if (step === 'explore') return this.explore()
    return this.approach()
  }
  // Scan positions depend on free space, never on the requested colour or its coordinates.
  explore() {
    const r = this.r
    this.visited.push({ ...r.p })
    if (r.slam) {
      const result = r.boxes.frontier(r.p, this.visited)
      if (result.path.length && this.visited.length < 18) return this.navigate('explore', result)
    }
    const choices = []
    for (let x = 0.85; x < W - 0.5; x += 0.9)
      for (let y = 0.85; y < H - 0.5; y += 0.9) {
        const q = { x, y }
        if (clearance(q, r.boxes) > 0.56 && this.visited.every((v) => dist(v, q) > 1.75))
          choices.push(q)
      }
    choices.sort((a, b) => dist(a, r.p) - dist(b, r.p))
    for (const q of choices) {
      const result = plan(r.p, q, r.boxes)
      if (result.path.length) return this.navigate('explore', result)
    }
    this.finish('可达观察点搜索结束，未找到' + nameOf(this.key))
  }
  capture() {
    try {
      const hits = this.r.vision()
      if (!Array.isArray(hits)) throw Error()
      return hits.filter((h) => h.key === this.key && h.score >= 0.82)
    } catch {
      this.finish('视觉推理不可用，已停止配送')
      return []
    }
  }
  observe() {
    const r = this.r
    if (r.time < this.nextFrame) return false
    this.nextFrame = r.time + (this.step === 'scan' ? 0.33 : 0.48)
    const hits = this.capture()
    if (!this.busy) return true
    for (const hit of hits) {
      if (dist(hit, r.p) > 3.72) continue
      // Associate a measurement to an anonymous collider solely for contact sensing
      // and removing its own footprint. No class lookup or pose snapping.
      const near = this.items.filter((t) => dist(hit, point(t)) < 0.064)
      if (near.length !== 1) continue
      this.target = near[0]
      this.measure = hit
      r.run = null
      this.brake()
      r.log(
        '头部识别' +
          nameOf(this.key) +
          ' · ' +
          (hit.score * 100).toFixed(1) +
          '% · ' +
          dist(hit, r.p).toFixed(2) +
          ' m',
      )
      this.approach()
      return true
    }
    return false
  }
  retryDock(reason) {
    if (!this.r.slam || this.rejectedDocks.length >= 3) return this.finish(reason)
    this.rejectedDocks.push(this.pick)
    this.r.log(reason + '，空手换位复核')
    this.alignedAt = null
    this.approach()
  }
  verify() {
    const r = this.r
    const err = wrap(this.pick.pose.a - r.p.a)
    if (Math.abs(err) > 0.002) {
      r.right = clamp(err * 0.55, -0.18, 0.18)
      r.left = -r.right
      this.alignedAt = null
      return
    }
    this.brake()
    this.alignedAt ??= r.time
    const sight = this.recheck ?? this.measure
    const bearing = Math.atan2(sight.y - r.p.y, sight.x - r.p.x)
    r.pan = clamp((wrap(bearing - r.p.a) * 180) / Math.PI, -95, 95)
    r.tilt = -41
    if (r.time - this.alignedAt < 0.35) return
    const hit = this.capture().find((h) => dist(h, this.measure) < 0.06)
    if (!this.busy) return
    // A long-range bearing can drift on a slippery floor. Stay stationary and
    // use one tentative near detection only to re-aim the head. Require a
    // fresh high-confidence frame consistent with BOTH prior observations.
    if (r.mcu && !this.recheck && hit && hit.score < 0.92) {
      this.recheck = hit
      this.alignedAt = null
      r.log('近距置信度不足，停车调整云台再看一次')
      return
    }
    if (!hit || !(hit.score >= 0.92) || (this.recheck && dist(hit, this.recheck) > 0.015))
      return this.finish('近距复核未通过，已停止抓取')
    this.measure = hit
    const free = this.free
    const pick = docks(hit, free).find((a) => a.arm === this.arm && a.pose.a === this.pick.pose.a)
    if (!pick) return this.retryDock('近距复核后净空不足')
    this.pick = pick
    const profile = cargo[hit.key]
    const fit=fitGrip(hit,profile,pick.pose.a,!!r.chassis?.oriented)
    if(!fit)return r.chassis?.retryView
          ? this.retryDock('物品尺寸与识别结果不一致，已停止抓取')
          : this.finish('物品尺寸与识别结果不一致，已停止抓取')
    if(r.chassis?.oriented&&hit.key==='盒'){
      const second=this.capture().find(q=>q.score>=.92&&dist(q,hit)<.005)
      if(!this.busy)return
      const confirm=second&&fitGrip(second,profile,pick.pose.a,true)
      if(!confirm||confirm.turned!==fit.turned)return this.finish('盒子朝向复核失败，已停止抓取')
      this.fit23={...fit,dx:hit.dx,dy:hit.dy}
      r.log((fit.turned?'长边沿 Y':'长边沿 X')+'，按夹持轴计算开口')
    }
    const width=fit.width
    this.grip = (width / 2 - M.halfClosed + M.finger - 0.001) / M.opening
    this.stroke = REST - Math.max(0.029, profile.h / 2)
    if (this.stroke > M.stroke + 1e-9 || this.stroke < 0 || this.grip < -1e-9 || this.grip > 1)
      return this.finish('夹爪行程超限')
    const result = plan(r.p, pick.pose, free)
    if (result.path.length !== 2) return this.retryDock('靠近目标的路线已受阻')
    r.pan = 0
    r.log(
      '复核通过 · ' +
        nameOf(hit.key) +
        ' · ' +
        (hit.score * 100).toFixed(1) +
        '% · 夹宽 ' +
        Math.round(width * 1000) +
        ' mm',
    )
    this.navigate('dock', result)
  }
  approach() {
    const r = this.r,
      p = this.measure,
      free = this.free
    if (r.slam && this.zoneBusy(this.zone)) return this.finish('收货点已有物品，请换一个点')
    const score = (aim) => {
      const margin = Math.min(clearance(aim.pre, free), clearance(aim.pose, free))
      return dist(aim.pre, r.p) + (r.slam && r.hw.disturbed ? Math.max(0, 0.62 - margin) * 16 : 0)
    }
    const aims = docks(p, free).sort((a, b) => score(a) - score(b))
    const drops = docks(this.zone, free)
    for (const aim of aims) {
      if (this.rejectedDocks.some((old) => old.arm === aim.arm && old.pose.a === aim.pose.a))
        continue
      const result = plan(r.p, aim.pre, r.boxes)
      if (!result.path.length) continue
      const drop = drops.find((d) => d.arm === aim.arm && plan(aim.pose, d.pose, free).path.length)
      if (!drop) continue
      this.arm = r.focusArm = aim.arm
      this.pick = aim
      r.pan = 0
      this.navigate('pick', result)
      return
    }
    // Do not lift anything until both the pickup and a compatible drop-off can
    // be reached on *observed* free space. Map unknown stretches with empty jaws.
    if (r.slam && this.surveyed.length < 14) {
      this.surveyed.push({ ...r.p })
      const normal = r.boxes
      const toward = aims.length ? this.zone : this.measure
      let result = r.hw.disturbed ? normal.padded().frontier(r.p, this.surveyed, toward) : null
      if (!result?.path.length) result = normal.frontier(r.p, this.surveyed, toward)
      if (result.path.length) return this.navigate('survey', result)
    }
    this.finish('抓取或交付路线不可达，请移开障碍或调整位置')
  }
  transport() {
    const r = this.r
    const field = r.slam ? r.slam.field(this.measure) : r.boxes
    if (this.zoneBusy(this.zone)) {
      this.set('carry')
      return r.stop('收货点被占用，已停止配送')
    }
    for (const d of docks(this.zone, field)
      .filter((d) => d.arm === this.arm)
      .sort((a, b) => dist(a.pose, r.p) - dist(b.pose, r.p))) {
      const result = plan(r.p, d.pose, field)
      if (result.path.length) {
        this.drop = d
        return this.navigate('carry', result)
      }
    }
    this.set('carry')
    r.stop('送达路线不可达，请移除障碍后继续配送')
  }
  update(r, dt) {
    const a = r.arms[this.arm],
      t = this.target
    this.elapsed += dt
    if (this.carrying && !t.held) return this.finish('夹持丢失，已停止配送')
    if (this.step === 'scan' || this.step === 'explore') {
      if (this.observe() || this.step === 'explore') return
      this.swept += Math.abs(wrap(r.p.a - this.last))
      this.last = r.p.a
      if (this.swept > Math.PI * 2) {
        this.brake()
        return this.explore()
      }
      r.left = -0.235
      r.right = 0.235
      return
    }
    if (r.run) return
    if (this.elapsed > (r.chassis?.wristSpeed ? 15 : 8)) return this.finish('操作超时，已停止配送')
    switch (this.step) {
      case 'check':
        return this.verify()
      case 'aim':
      case 'park': {
        const picking = this.step === 'aim',
          err = wrap((picking ? this.pick : this.drop).pose.a - r.p.a)
        if (Math.abs(err) < 0.001) {
          this.brake()
          this.set(picking ? 'lower' : 'down')
        } else {
          r.right = clamp(err * 0.55, -0.16, 0.16)
          r.left = -r.right
        }
        break
      }
      case 'lower':
      case 'down':
        a.extension = this.stroke
        if (a.slide === this.stroke) {
          this.carrying = false
          this.set(this.step === 'lower' ? 'close' : 'open')
        }
        break
      case 'close':
        a.open = this.grip
        if (a.gap === this.grip) {
          if (!t.held) return this.finish('未形成双指接触，抓取失败')
          this.carrying = true
          this.set('lift')
        }
        break
      case 'lift':
        a.extension = 0
        if (a.slide === 0) {
          if (t.body.translation().y < 0.19) return this.finish('提起失败，任务结束')
          this.transport()
        }
        break
      case 'open':
        a.open = 1
        if (a.gap === 1) this.set('raise')
        break
      case 'raise':
        a.extension = 0
        if (a.slide === 0) this.set('back')
        break
      case 'back': {
        let d = dist(r.p, this.drop.pre)
        if (r.chassis?.oriented) {
          const ref = this.drop.pre, x = r.p.x-ref.x, y = r.p.y-ref.y
          const u = Math.cos(this.drop.pose.a), v = Math.sin(this.drop.pose.a)
          if (Math.abs(y*u-x*v)>.035 || x*u+y*v<-.025) return r.stop('退出轨迹偏离，已停车')
          if (this.drop.extra || x*u+y*v<=0) d=x*u+y*v
        }
        // A delivered object re-enters the low lidar grid. Keep start-cell
        // clearance for the next order without weakening planning inflation.
        if (d < .012 && r.slam && r.chassis?.oriented && !this.drop.extra &&
            (!r.boxes.clear(r.p,r.p) || r.boxes.clearance(r.p)<.555)) {
          const a=r.p.a, p=r.p
          const q={x:p.x-.075*Math.cos(a), y:p.y-.075*Math.sin(a)}
          if (r.back>.26 && r.slam.field(this.zone).clear(r.p,q) && r.boxes.clear(q,q)) {
            this.drop.pre=q
            this.drop.extra=true
            r.log('收货区边缘，沿已检查后方退至可规划网格')
            this.brake()
            break
          }
        }
        if (d < 0.012) {
          this.brake()
          const delta = dist(point(t), this.zone)
          this.finish(
            t.supported && delta < 0.085
              ? '配送完成 · ' + this.label + ' · 偏差 ' + Math.round(delta * 1000) + ' mm'
              : '放置偏离收货点，请检查',
          )
        } else if (
          (r.slam ? r.slam.field(this.zone).clearance(r.p, true) : clearance(r.p, r.world)) <
            0.46 ||
          r.back < 0.18
        )
          r.stop('后方受阻，已停止退出')
        else r.left = r.right = -Math.min(0.14, d * 3)
      }
    }
  }
}
