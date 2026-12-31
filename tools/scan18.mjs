import { Scene } from '../web/vendor/three.module.min.js'
import { makeRobot } from '../web/model.mjs'
import { profiles } from '../web/profile18.mjs'
import { clearanceProbe, scenarios } from '../web/sweep18.mjs'
import { models, assess, standard, optimize } from '../web/structure18.mjs'
import { writeFileSync } from 'node:fs'
import { csv } from '../web/report16.mjs'
const save = (file, rows, headers) =>
  writeFileSync(new URL('../docs/SIM18/' + file + '.csv', import.meta.url), csv(rows, headers))
const names = {
  armTrack: '双臂与履带',
  armCover: '双臂与机壳',
  armHead: '双臂与云台',
  headLaser: '云台与雷达架',
  headCover: '云台与机壳',
  floor: '手臂离地',
  height: '上界高度',
}
for (const [id, profile] of Object.entries(profiles)) {
  const f = clearanceProbe(makeRobot(new Scene(), profile.geometry))
  const rows = scenarios().map((p) => ({ ...p, ...f(p) }))
  console.log(id, rows.length)
  for (const k of Object.keys(names))
    console.log(
      k,
      Math.min(...rows.map((q) => q[k])),
      Math.max(...rows.map((q) => q[k])),
      rows.filter((v) => v[k] < 0).length,
    )
  save(id + '扫掠', rows, {
    angle: '抬肩度',
    slide: '下探mm',
    pan: '水平度',
    tilt: '俯仰度',
    gap: '张开',
    ...names,
  })
  const loads = []
  for (const grams of [0, 75, 90, 180, 250, 350, 500, 800])
    for (const load of [1, 1.5, 2, 3, 4])
      for (const [angle, slide] of [
        [0, 0],
        [0, 218],
        [20, 0],
        [45, 0],
        [65, 0],
      ]) {
        const p = { grams, load, angle, slide },
          r = assess(models[id], p)
        loads.push({
          ...p,
          stress: r.arm.stress,
          tip: r.arm.deflection,
          drive: r.arm.drive,
          pin: r.joints[1].factor,
          bearing: r.R,
          result: r.pass
            ? '满足'
            : r.all
                .filter((v) => !v.pass)
                .map((v) => v.name)
                .concat(r.arm.drive > 1.25 ? ['驱动端越限'] : [])
                .join(' / '),
        })
      }
  save(id + '载荷', loads, {
    grams: '负载g',
    load: '载荷系数',
    angle: '肩角度',
    slide: '下探mm',
    stress: '臂峰值MPa',
    tip: '臂端挠度mm',
    drive: '驱动端Nm',
    pin: '支重轴系数',
    bearing: '肩外轴承力N',
    result: '判定',
  })
  console.log(loads.filter((x) => x.result === '满足').length)
}
save(
  '板件候选',
  optimize(standard).trials.flatMap(({ rows, m, f }) =>
    rows.map((q, i) => ({ ...q, f, kg: m.data[i].kg, pass: q.pass ? '满足' : '排除' })),
  ),
  {
    name: '板号',
    f: '开孔倍率',
    kg: '单件kg',
    clearance: '净边mm',
    width: '保守宽度mm',
    stress: '应力MPa',
    deflection: '挠度mm',
    factor: '屈服比',
    pass: '筛查',
  },
)
