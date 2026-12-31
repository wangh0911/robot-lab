import { Courier } from '../web/courier14.mjs'
import { auditPose } from '../web/design15.mjs'
import sample from '../web/example13.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { point } from '../web/delivery.mjs'
import { dist } from '../web/sim.mjs'
const audit = process.argv.includes('--assembly')
const rows = [
  [
    '布局',
    '口令',
    '扫描房间顺序',
    '识别房间',
    '图像帧',
    '近距置信度_pct',
    '夹持侧',
    '提升中心高度_mm',
    '用时_s',
    '礼让次数',
    '绕行次数',
    '最小人车中心距_m',
    '碰撞',
    '落点偏差_mm',
    '结果',
    ...(audit ? ['水平分离下界_mm'] : []),
  ],
]
const save = (name, s) =>
  writeFileSync(
    new URL((audit ? '../docs/SIM15' : '../docs/SIM14') + name + '.csv', import.meta.url),
    '\ufeff' + s,
  )
const trials = [
  ['日常', '杯子送到书房', '盒子送到客厅', '杯子送到厨房'],
  ['日常', '盒子送到客厅'],
  ['日常', '杯子送到卧室'],
  ['日常', '盒子送到厨房'],
  ['换位', '盒子送到卧室'],
  ['换位', '杯子送到厨房'],
  ['卧室', '杯子送到客厅'],
  ['卧室', '盒子送到书房'],
  ['缺货', '杯子送到客厅'],
]
for (const [layout, ...orders] of trials) {
  const h = new Courier(sample, layout),
    j = h.job,
    r = h.r
  try {
    for (const order of orders) {
      const q = '小砾，授权把' + order
      h.command(q, true)
      assert.ok(h.busy)
      let i = 0,
        gap = Infinity
      while (h.busy && i++ < 14000) {
        h.step()
        if (audit) gap = Math.min(gap, auditPose(r, h.actor))
      }
      const row = [
        layout + (orders.length > 1 ? '连续' : ''),
        q,
        j.history
          .filter((v) => v.step === 'scan')
          .map((v) => v.room)
          .join('→'),
        j.found?.room || '',
        j.frames,
        j.confirmed ? (100 * j.confirmed.score).toFixed(2) : '',
        j.lifted ? (j.arm ? '右' : '左') : '',
        (j.height * 1000).toFixed(2),
        (i * 0.02).toFixed(2),
        h.tracker.count,
        h.tracker.detours,
        isFinite(h.min) ? h.min.toFixed(3) : '',
        r.physics.collisions + h.contacts,
        j.success ? j.error.toFixed(3) : '',
        j.phase,
        ...(audit ? [(gap * 1000).toFixed(2)] : []),
      ]
      rows.push(row)
      console.log(row.join(','))
      if (audit) assert.ok(gap > 0, '样机外廓重叠')
      assert.ok(!h.busy && !j.busy && !j.paused && r.physics.collisions + h.contacts === 0)
      if (layout === '缺货') {
        assert.ok(!j.success && !j.target && !j.lifted && j.checked.length === 4)
        continue
      }
      assert.ok(
        j.success &&
          j.lifted &&
          j.height > 0.19 &&
          j.target.key === order[0] &&
          j.confirmed.score >= 0.92,
      )
      assert.ok(j.target.supported && !j.target.held && dist(point(j.target), j.zone) < 0.02)
      assert.ok(j.trace.some((v) => v[6] === 2 && v[7] === 1) && j.trace.some((v) => v[7] && v[9]))
      if (rows.length === 2) save('杯子配送逐帧', h.csv())
    }
  } finally {
    h.dispose()
  }
}
save('配送汇总', rows.map((row) => row.join(',')).join('\r\n'))
