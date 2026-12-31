import { presets, series, csv, deg, labels } from '../web/drive11.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
const file = (n) => fileURLToPath(new URL('../docs/' + n, import.meta.url))
const result = [
  '来源,工况,模式,方向,扰动侧,目标rpm,目标距离m,衰减%,滑移%,模拟断线,结局,用时s,纵向m,纵向误差mm,终点横偏mm,最大横偏mm,横偏RMS_mm,终点航向deg,峰值PWM千分比',
]
let n = 0,
  worst = 0,
  along = 0,
  all = 0
const profiles = [
  { name: '默认' },
  { name: '对称无扰动', loss: 0, slip: 0 },
  { name: '仅电机衰减', loss: 20, slip: 0 },
  { name: '仅打滑', loss: 0, slip: 22 },
  { name: '低速短程', distance: 1, rpm: 18, loss: 25, slip: 30 },
  { name: '高速高扰动', rpm: 38, loss: 30, slip: 35 },
  { name: '中速短程', rpm: 25, distance: 1.5, loss: 10, slip: 15 },
  { name: '编码器失联', fault: true },
]
for (const { name, ...profile } of profiles)
  for (const side of [1, 0])
    for (const dir of [1, -1]) {
      const o = { ...presets, ...profile, side, dir }
      const runs = series(o)
      if (all === 0) writeFileSync(file('SIM11默认三组轨迹.csv'), csv(runs))
      for (const { mode, status, frames, last, peak, rms } of runs) {
        all++
        const pwm = Math.max(...frames.flatMap((f) => f.pwm.map(Math.abs)))
        const error = last.x - o.distance
        result.push(
          [
            'SIM11',
            name,
            labels[mode],
            dir,
            side ? '右' : '左',
            o.rpm,
            o.distance,
            o.loss,
            o.slip,
            +o.fault,
            status,
            last.t.toFixed(2),
            last.x.toFixed(5),
            ...[error, last.y, peak, rms].map((s) => (s * 1000).toFixed(3)),
            deg(last.a).toFixed(3),
            pwm,
          ].join(','),
        )
        assert(last.pwm.every((v) => v === 0) && pwm <= 550)
        if (o.fault) {
          assert(status.includes('编码器失联'))
          assert(frames.filter((f) => f.t >= 1.66).every((f) => f.pwm.every((v) => v === 0)))
        } else if (mode === 2) {
          n++
          assert.equal(status, '完成')
          worst = Math.max(worst, peak)
          along = Math.max(along, Math.abs(error))
        }
      }
    }
writeFileSync(file('SIM11工况汇总.csv'), '\ufeff' + result.join('\r\n') + '\r\n')
console.log({
  runs: all,
  normalCorrected: n,
  peakLateralMm: worst * 1000,
  worstLongitudinalMm: along * 1000,
})
