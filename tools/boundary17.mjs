// Neighborhood around the two steps. Do not interpolate a sharply varying threshold.
import { writeFileSync } from 'node:fs'
import { B } from '../web/spec17.mjs'
import { trial } from '../web/rig16.mjs'
import { csv, verdict } from '../web/report16.mjs'
const rows = []
for (const speed of [0.13, 0.15, 0.17, 0.26, 0.28, 0.3, 0.38, 0.4, 0.42]) {
  const results = []
  for (const step of [14, 15, 16, 18, 19, 20, 21, 22, 24]) {
    const run = trial('step', { speed, step }, B)
    let gap = Infinity
    for (const r of run.rows)
      for (const sign of [-1, 1]) {
        const { qx: a, qy: b, qz: c, qw: d } = r
        const x = sign * (B.mount.x + B.sidePlate.t / 2000)
        const y = B.mount.y - B.sidePlate.h / 2000,
          z = B.mount.z + B.sidePlate.w / 2000
        const front =
          r.z + 2 * (a * c - d * b) * x + 2 * (b * c + d * a) * y + (1 - 2 * (a * a + b * b)) * z
        const height =
          r.y + 2 * (a * b + d * c) * x + (1 - 2 * (a * a + c * c)) * y + 2 * (b * c - d * a) * z
        if (front >= 0.68) gap = Math.min(gap, height * 1000 - step)
      }
    rows.push({
      speed,
      step,
      result: verdict(run),
      reason: run.message,
      gap: Number.isFinite(gap) ? gap : '',
      time: run.seconds,
    })
    if (run.pass) results.push(step)
  }
  console.log(speed, results.join('/'))
}
writeFileSync(
  new URL('../docs/SIM17/steps.csv', import.meta.url),
  csv(rows, {
    speed: '速度m_s',
    step: '高度mm',
    result: '判定',
    reason: '终止原因',
    gap: '侧板前下外角已越过门槛边缘后的最小采样净距mm',
    time: '时间s',
  }),
)
