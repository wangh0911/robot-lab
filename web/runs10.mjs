import { Sandbox, command, valid, defaults } from './serial10.mjs'
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
export const origin = {
  SIM: '软件演练',
  MOTOR: '实板串口',
  FILE: '导入 · 实板标记',
  MODEL: '仿真基线',
  DEMO: '演示仿真',
  IMPORT: '导入 · 仿真',
}
export const simulated = (r) => !['MOTOR', 'FILE'].includes(r.source)
export function stats(run) {
  const a = run.points
  if (!a.length) return null
  const tail = a.filter((p) => p.t >= 300 && p.t < 500)
  const err = (p) => p.rpm - run.dir * run.target
  const allErr = a.map((p) => Math.abs(err(p)))
  const complete =
    run.outcome === 'ok' &&
    a[0].t <= 30 &&
    a.at(-1).t >= 460 &&
    tail.length >= 8 &&
    a.every((p, i) => !i || (p.t > a[i - 1].t && p.t - a[i - 1].t <= (run.legacy ? 90 : 35)))
  return {
    complete,
    n: a.length,
    mae: mean(allErr),
    rmse: Math.sqrt(mean(allErr.map((x) => x * x))),
    tail: tail.length ? mean(tail.map((p) => p.rpm)) : null,
    tailError: tail.length ? mean(tail.map((p) => Math.abs(err(p)))) : null,
    peak: Math.max(run.peak || 0, ...a.map((p) => p.ma)),
    over: Math.max(0, ...a.map((p) => err(p) * run.dir)),
    bus: mean(a.map((p) => p.bus)),
    sat: a.filter((p) => Math.abs(p.duty) >= 200).length / a.length,
  }
}
// Evaluate both traces on a common 20 ms grid, without filling gaps or extrapolating.
export function traceDifference(a, b) {
  if (!stats(a)?.complete || !stats(b)?.complete) return null
  function speed(points, t) {
    const hi = points.findIndex((p) => p.t >= t)
    if (hi < 0) return null
    const p = points[hi]
    if (p.t === t) return p.rpm
    if (!hi) return null
    const prev = points[hi - 1]
    return prev.rpm + ((t - prev.t) * (p.rpm - prev.rpm)) / (p.t - prev.t)
  }
  const residuals = []
  for (let t = 0; t < 500; t += 20) {
    const x = speed(a.points, t),
      y = speed(b.points, t)
    if (x !== null && y !== null) residuals.push(y - x)
  }
  return residuals.length
    ? { n: residuals.length, rmse: Math.sqrt(mean(residuals.map((v) => v * v))) }
    : null
}
export function fit(runs) {
  if (!runs.length) throw Error('需要三个开环档位')
  const base = runs[0],
    bins = []
  for (const ff of [100, 150, 200]) {
    const r = runs.findLast(
      (r) =>
        r.source === base.source &&
        r.session === base.session &&
        r.dir === base.dir &&
        r.cpr === base.cpr &&
        !r.pi &&
        r.ff === ff &&
        r.loss === 0 &&
        stats(r)?.complete,
    )
    if (!r) throw Error('需要同源、同方向、同 CPR 的 10%、15%、20% 完整开环记录')
    const m = stats(r)
    bins.push({ ff, rpm: m.tail * r.dir, bus: m.bus })
  }
  const vs = bins.map((b) => b.bus)
  if (Math.max(...vs) - Math.min(...vs) > 300)
    throw Error('三档母线电压相差超过 0.3 V，请保持同一供电条件')
  const [a, b, c] = bins.map((x) => x.rpm)
  if (!(a > 0 && b > a + 0.5 && c > b + 0.5))
    throw Error('转速未随档位稳定上升，请检查计数方向与工况')
  const slope = (c - a) / 100,
    intercept = (a + b + c) / 3 - 150 * slope
  const ss = bins.reduce((s, p) => s + (p.rpm - intercept - slope * p.ff) ** 2, 0)
  const r2 = 1 - ss / bins.reduce((s, p) => s + (p.rpm - (a + b + c) / 3) ** 2, 0)
  if (r2 < 0.95) throw Error('三档线性拟合不足，请核查后重测')
  return {
    bins,
    slope,
    intercept,
    r2,
    predict(target) {
      const ff = Math.round((target - intercept) / slope)
      if (target < a || target > c || ff < 100 || ff > 200)
        throw Error('目标不在已标定范围内，不作外推')
      return ff
    },
  }
}
export function countScale(ticks, turns) {
  const cpr = Math.round(Math.abs(ticks) / turns)
  if (
    !Number.isInteger(ticks) ||
    !Number.isInteger(turns) ||
    turns < 1 ||
    turns > 100 ||
    cpr < 6000 ||
    cpr > 7000
  )
    throw Error('输入 1–100 整圈的计数差，换算后需在 6000–7000 计数/转')
  return cpr
}
export class Recorder {
  push(v, source, loss) {
    if (v.mode === 3) {
      if (this.run && this.run.id !== v.id) this.run = null
      const r = (this.run ??= {
        source,
        loss,
        id: v.id,
        dir: Math.sign(v.request),
        ff: Math.abs(v.request),
        target: v.target,
        pi: v.pi,
        kp: v.kp,
        ki: v.ki,
        cpr: v.cpr,
        points: [],
        peak: 0,
      })
      r.peak = Math.max(r.peak, v.peak)
      if (!r.points.length || v.elapsed > r.points.at(-1).t)
        r.points.push({
          t: v.elapsed,
          rpm: (v.speed100 * r.dir) / 100,
          ma: v.ma,
          duty: v.duty,
          ticks: v.ticks,
          bus: v.bus,
        })
      return
    }
    return this.finish(
      v.reason ? 'fault' + v.reason : v.elapsed >= 500 && v.mode === 1 ? 'ok' : 'stop',
      v.peak,
    )
  }
  finish(outcome = 'lost', peak = 0) {
    const r = this.run
    this.run = null
    if (!r) return
    r.outcome = outcome
    r.peak = Math.max(r.peak, peak)
    return r
  }
}
// Isolated replay. Deliberately has no access to Web Serial or page controls.
export function replay(config, loss = 0, source = 'MODEL') {
  if (!valid(config) || ![0, 15, 25].includes(loss) || !['MODEL', 'DEMO'].includes(source))
    throw Error('无效仿真参数')
  const s = new Sandbox(),
    rec = new Recorder()
  let v = s.step(500)
  s.send(command(v.id, 'Z'))
  s.k1 = true
  v = s.step(500)
  function pulse(c, reduction) {
    s.loss = reduction
    s.send(command(v.id, 'A', c))
    v = s.step(20)
    if (v.mode !== 2) throw Error('仿真授权失败')
    s.hold = true
    let r
    for (let i = 0; i < 30; i++) {
      s.send(command(v.id, 'H'))
      v = s.step(20)
      r = rec.push(v, source, reduction)
      if (r) break
    }
    s.hold = false
    v = s.step(650)
    if (!r) throw Error('无有效脉冲')
    return r
  }
  if (config.pi) pulse({ ...config, pi: 0 }, 0)
  return pulse(config, loss)
}
export function example(dir = 1) {
  const calibration = [100, 150, 200].map((ff) => replay({ ...defaults, dir, ff }, 0, 'DEMO'))
  const ff = fit(calibration).predict(12)
  const pair = [0, 1].map((pi) => replay({ ...defaults, dir, pi, ff }, 25, 'DEMO'))
  return { calibration, pair }
}
const header =
  '来源,试次,结束,方向,PI,目标rpm,前馈千分比,Kp,Ki,CPR,模拟衰减百分比,相对毫秒,转速rpm,电流mA,PWM千分比,累计计数,母线mV,峰值mA,批次'
export function csv(runs) {
  const sessions = new Map()
  function group(r) {
    if (!sessions.has(r.session)) sessions.set(r.session, sessions.size + 1)
    return sessions.get(r.session)
  }
  return (
    '\ufeff' +
    [
      header,
      ...runs.flatMap((r, i) =>
        r.points.map((p) =>
          [
            r.source,
            i + 1,
            r.outcome,
            r.dir,
            r.pi,
            r.target,
            r.ff,
            r.kp,
            r.ki,
            r.cpr,
            r.loss,
            p.t,
            p.rpm.toFixed(2),
            p.ma,
            p.duty,
            p.ticks,
            p.bus,
            r.peak,
            group(r),
          ].join(','),
        ),
      ),
    ].join('\r\n') +
    '\r\n'
  )
}
function fields(line, n, start) {
  const a = line.split(',')
  if (a.length !== n || a.slice(start).some((x) => !/^-?\d{1,12}(\.\d{1,6})?$/.test(x)))
    throw Error('CSV 列数或数字格式有误')
  return a
}
export function importRuns(text, reference = 12) {
  if (text.length > 2500000) throw Error('文件过大')
  const [h, ...lines] = text.trim().split(/\r?\n/)
  if (!lines.length || lines.length > 10000) throw Error('文件无记录或超过一万行')
  if (
    h ===
    '来源,毫秒,状态,故障,输入位,母线mV,电流ADCmV,零点mV,电流mA,累计计数,转速rpm,PWM千分比,峰值mA,坏帧'
  )
    return legacy(lines, reference)
  if (h !== header) throw Error('需要 SIM 09 或 SIM 10 原始 CSV 表头')
  const groups = new Map(),
    sessions = new Map()
  for (const line of lines) {
    const [tag, id, end, ...values] = fields(line, 19, 3)
    const [dir, pi, target, ff, kp, ki, cpr, loss, t, rpm, ma, duty, ticks, bus, peak, batch] =
      values.map(Number)
    const source = ['MOTOR', 'FILE'].includes(tag) ? 'FILE' : 'IMPORT'
    const conf = { dir, pi, target, ff, kp, ki, cpr }
    if (
      !Number.isInteger(batch) ||
      batch < 1 ||
      !Object.hasOwn(origin, tag) ||
      !/^\d+$/.test(id) ||
      !/^(ok|lost|stop|legacy|fault\d+)$/.test(end) ||
      !valid(conf) ||
      ![0, 15, 25].includes(loss) ||
      (source === 'FILE' && loss) ||
      t < 0 ||
      t >= 500 ||
      Math.abs(rpm) > 150 ||
      Math.abs(duty) > 200 ||
      ma < 0 ||
      ma > 50000 ||
      peak < 0 ||
      peak > 50000 ||
      bus < 0 ||
      bus > 30000
    )
      throw Error('CSV 字段超出范围')
    const collection = tag + '-' + batch
    if (!sessions.has(collection)) sessions.set(collection, Symbol())
    const session = sessions.get(collection)
    const key = [tag, batch, end, ...values.slice(0, 8)].join(':')
    if (!groups.has(id))
      groups.set(id, {
        ...conf,
        loss,
        source,
        session,
        key,
        legacy: end === 'legacy',
        outcome: end,
        points: [],
        peak,
      })
    const r = groups.get(id)
    if (r.key !== key || (r.points.length && r.points.at(-1).t >= t))
      throw Error('同一试次参数变化或时间未递增')
    r.points.push({ t, rpm, ma, duty, ticks, bus })
    r.peak = Math.max(r.peak, peak)
  }
  if (groups.size > 180) throw Error('单次最多 180 组')
  return [...groups.values()]
}
function legacy(lines, reference) {
  if (!Number.isInteger(reference) || reference < 6 || reference > 16)
    throw Error('请选择 6–16 rpm 参照目标')
  const runs = [],
    session = Symbol()
  let r, start
  for (const line of lines) {
    const [tag, ...values] = fields(line, 14, 1)
    const [ms, mode, fault, , bus, , , ma, ticks, rpm, duty, peak] = values.map(Number)
    if (!['SIM', 'MOTOR', 'INSPECT'].includes(tag)) throw Error('无法识别旧记录来源')
    if (!['SIM', 'MOTOR'].includes(tag) || mode !== 3 || fault) {
      r = null
      continue
    }
    if (
      Math.abs(rpm) > 150 ||
      Math.abs(duty) > 200 ||
      !duty ||
      peak < 0 ||
      peak > 50000 ||
      ma < 0 ||
      ma > 50000 ||
      bus < 0 ||
      bus > 30000
    )
      throw Error('旧记录数值无效')
    const source = tag === 'MOTOR' ? 'FILE' : 'IMPORT'
    if (!r || ms - start >= 500 || ms - start <= r.points.at(-1).t || r.source !== source) {
      start = ms
      r = {
        ...defaults,
        source,
        session,
        legacy: true,
        loss: 0,
        dir: Math.sign(duty),
        ff: 100,
        target: reference,
        outcome: 'legacy',
        points: [],
        peak: 0,
      }
      runs.push(r)
    }
    r.ff = Math.max(r.ff, Math.round(Math.abs(duty)))
    r.peak = Math.max(r.peak, peak)
    r.points.push({ t: ms - start, rpm, ma, duty, ticks, bus })
  }
  if (!runs.length || runs.length > 120) throw Error('没有有效旧版点动记录或超过 120 组')
  return runs
}
