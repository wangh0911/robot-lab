import { trial } from '../../web/rig16.mjs'
import { suite, description } from '../../web/report16.mjs'
import { chassis20, transmission } from '../../web/profile20.mjs'
import { writeFileSync } from 'node:fs'
const save = (file, rows) =>
  writeFileSync(
    new URL('../../docs/SIM20/' + file + '.csv', import.meta.url),
    '\ufeff' + rows.map((r) => r.join(',')).join('\r\n'),
  )
const results = [
  [
    '项目',
    '工况',
    '结论',
    '原因',
    '时间s',
    '最高速度m/s',
    '停车距离mm',
    '最小稳定余量mm',
    '峰值电流A',
    '制动初速m/s',
  ],
]
for (const [id, o] of [
  ...suite.filter(([k, p]) => !p.arm),
  ...[1, 2, 3, 4, 6, 7].map((grade) => ['slope', { grade }]),
  ['brake', { grade: 0, speed: 0.24 }],
  ['grip', { grams: 250, force: 5 }],
  ['grip', { grams: 250, force: 5, friction: 0.2 }],
]) {
  const r = trial(id, { force: 5, ...o, ...(o.fault === 'hot' ? { grade: 5 } : {}) }, chassis20)
  const f = (q, k = 1) => (q == null ? '' : +(q * k).toFixed(4))
  const pass = id === 'fault' ? (r.trip ? '触发保护' : '未触发') : r.pass ? '通过' : '未通过'
  results.push([
    id,
    description(r.p).replace(/臂 [0-9.]+ g/, '臂 ' + r.p.arm.toFixed(1) + ' g') +
      ' / ' +
      r.p.speed +
      ' m/s / ' +
      r.p.force +
      ' N',
    pass,
    r.message,
    f(r.seconds),
    f(r.peakSpeed),
    f(r.stopDist, 1000),
    f(r.minGap),
    f(r.maxCurrent),
    f(r.brakeSpeed),
  ])
}
save('road', results)
console.log(results.length - 1)
const arm = [
  [
    '质量g',
    '肩角deg',
    '伸腕mm',
    '摩擦系数',
    '重力矩Nm',
    '助力Nm',
    '电机Nm',
    '单指N',
    '螺杆输入Nm',
    '卷筒Nm',
    '结论',
  ],
]
for (const m of [0, 75, 150, 250, 350, 500])
  for (const mu of [0.2, 0.45])
    for (let a = 0; a <= 65; a++)
      for (const s of a ? [0] : [0, 0.218]) {
        const d = transmission(a, s, m, mu)
        arm.push([
          m,
          a,
          s * 1000,
          mu,
          ...Object.values(d).map((n) => n.toFixed(5)),
          d.required <= 0.98 && d.clamp <= 5 && d.screw < 0.0647 && d.drum < 0.0647
            ? '预算内'
            : '超预算',
        ])
      }
save('transmission', arm)
