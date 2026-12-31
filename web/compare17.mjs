import { B } from './spec17.mjs'
import { trial } from './rig16.mjs'
import { suite, summarize, summaryColumns, verdict, csv } from './report16.mjs'
export { suite, verdict }
export function pair(index) {
  const [id, opt] = suite[index]
  return [trial(id, opt), trial(id, opt, B)]
}
export function compare(index) {
  const [a, b] = pair(index).map((r) => ({
    ...summarize(r),
    joint: Math.max(...r.rows.map((v) => v.joint)),
    cgY: r.rows[0].cy * 1000,
  }))
  const ok = (v) => ['完成', '达到储备线', '保护触发'].includes(v.result)
  return {
    index,
    a,
    b,
    change: ok(a) === ok(b) ? (ok(a) ? '均达标' : '均未达标') : ok(b) ? '改善' : '退步',
  }
}
export function exportPairs(list) {
  const headers = {
    no: '序号',
    version: '版本',
    change: '对照',
    ...summaryColumns,
    torque: '肩驱动端峰值Nm',
    joint: '肩关节峰值Nm',
    cgY: '首帧重心高mm',
  }
  return csv(
    list.flatMap(({ index, a, b, change }) =>
      [a, b].map((row, i) => ({ ...row, no: index + 1, version: i ? 'B' : 'A', change })),
    ),
    headers,
  )
}
