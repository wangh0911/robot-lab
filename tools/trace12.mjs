import { experiment, names, deg, Motion } from '../web/motion12.mjs'
import { trajectory } from '../web/report12.mjs'
import { writeFileSync } from 'node:fs'
import { Robot, dist, clearance } from '../web/sim.mjs'
import { Workshop } from '../web/physics.mjs'
import { Delivery } from '../web/delivery.mjs'
const write = (name, data) =>
  writeFileSync(new URL('../docs/SIM12' + name + '.csv', import.meta.url), data)
const doc = (rows) => '\ufeff' + rows.join('\r\n') + '\r\n'
const rows = [
  '来源,路线,距离或角度,半径m,速度m_s,衰减%,滑移%,结局,时间s,目标X,目标Y,实际X,实际Y,目标累计角度,实际累计角度,终点偏差mm,转角误差度,纯编码器定位RMSmm,融合定位RMSmm,融合峰值mm,最大航向估计误差度,最大参考点偏差mm',
]
for (const profile of [
  {},
  { loss: 0, slip: 0 },
  { loss: 25, slip: 15, speed: 0.24 },
  { loss: 18, slip: 12, speed: 0.08, radius: 0.85 },
]) {
  for (const item of [
    ...[0.05, 1.5, 3, -1.25].map((distance) => ({ kind: 'line', distance })),
    ...[1, 90, -90, 180, -360].map((angle) => ({ kind: 'turn', angle })),
    ...[90, -210, 360].map((angle) => ({ kind: 'arc', angle })),
    ...['rectangle', 's', 'eight'].map((kind) => ({ kind })),
  ]) {
    const x = experiment({ ...profile, ...item }),
      o = x.o
    if (!Object.keys(profile).length && o.kind === 'eight') write('八字轨迹', trajectory(x))
    rows.push(
      [
        'SIM12',
        names[o.kind],
        item.distance ?? item.angle ?? '',
        ['s', 'arc', 'eight'].includes(o.kind) ? o.radius : '',
        o.kind === 'turn' ? '' : o.speed,
        o.loss,
        o.kind === 'turn' ? 0 : o.slip,
        x.finished ? '完成' : '超时',
        ...[
          x.last.t,
          x.end.x,
          x.end.y,
          x.last.truth.x,
          x.last.truth.y,
          deg(x.end.a),
          deg(x.turn),
          1000 * x.endpoint,
          deg(x.heading),
          1000 * x.rawRms,
          1000 * x.rmse,
          1000 * x.peak,
          deg(x.yawMax),
          1000 * x.trackMax,
        ].map((v) => v.toFixed(5)),
      ].join(','),
    )
  }
}
write('路线汇总', doc(rows))
const rooms = [
  '来源,任务,结局,耗时s,改道次数,碰撞次数,目标X,目标Y,终点X,终点Y,距目标mm,定位RMSmm,定位峰值mm,最小中心净距m',
]
for (const name of ['激光建图', '动态加障', '预设地图']) {
  const r = new Robot({ mapping: name !== '预设地图' })
  r.motion = new Motion(r.p)
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  r.sense()
  for (let i = 0; i < 25; i++) r.step(0.02)
  r.full = true
  r.command('授权到达')
  let min = Infinity,
    n = 0
  while (r.run && n < 9100) {
    if (name === '动态加障' && n === 60) r.add({ x: 2.6, y: 2.9 })
    r.step(0.02)
    min = Math.min(min, clearance(r.truth, r.world))
    n++
  }
  const m = r.motion
  rooms.push(
    [
      'SIM12',
      name,
      r.logs[0].msg,
      (n * 0.02).toFixed(2),
      r.slam?.replans ?? 0,
      r.physics.collisions,
      ...[
        r.goal.x,
        r.goal.y,
        r.truth.x,
        r.truth.y,
        dist(r.goal, r.truth) * 1000,
        1000 * Math.sqrt(m.sum / m.rows.length),
        m.peak * 1000,
        min,
      ].map((x) => x.toFixed(5)),
    ].join(','),
  )
  if (name === '动态加障')
    write(
      '动态导航',
      doc([
        '来源,时间s,真值X,真值Y,真值航向度,估计X,估计Y,估计航向度,定位误差mm,航向误差度,左rpm,右rpm,左PWM千分比,右PWM千分比,左计数,右计数,目标X,目标Y,碰撞数',
        ...m.rows.map((v) => 'SIM12,' + v.map((n) => n.toFixed(6)).join(',')),
      ]),
    )
  r.physics.dispose()
}
write('导航汇总', doc(rooms))
console.log(rows.length - 1, rooms)
