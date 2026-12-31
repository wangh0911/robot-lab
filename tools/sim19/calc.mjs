import { fits, drive, thermal } from '../../web/engineering19.mjs'
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const dir = 'docs/SIM19/',
  site = 'web/sim19/'
const spec = JSON.parse(read(dir + 'spec.json'))
function csv(name, h, rows) {
  write(
    dir + name + '.csv',
    '\ufeff' +
      h +
      '\r\n' +
      rows
        .map((row) => row.map((x) => (typeof x === 'number' ? Number(x.toFixed(6)) : x)).join(','))
        .join('\r\n') +
      '\r\n',
  )
}
csv('fits', '部件,尺寸链,孔下限,孔上限,轴下限,轴上限,最小间隙mm,最大间隙mm', fits)
csv(
  'drive',
  '负载g,摩擦系数,单臂kg,设计力矩Nm,最差角deg,电机假设Nm,旧输出Nm,新输出Nm,每指需求N,丝杠Nm,等效拉力N,卷筒Nm,单片等效N,带长mm,包角deg,闭合秒',
  [100, 150, 250, 350, 500].flatMap((g) =>
    [0.25, 0.45, 0.65].map((mu) => [g, mu, ...Object.values(drive(spec, g, mu))]),
  ),
)
csv(
  'thermal',
  '环境℃,发热W,有效CFM,分钟,热点℃,稳态热点℃,稳态空气℃,时间常数s',
  [25, 35, 40].flatMap((t) =>
    [18, 26].flatMap((w) =>
      [0, 2, 4, 6].flatMap((q) => {
        const a = thermal(w, q, t)
        return a.curve.map((z, i) => [t, w, q, i, z, a.hot, a.air, a.tau])
      }),
    ),
  ),
)
const flex = [
  ['J08/L', '肩至腕', 3, 18, 288, (18 * 65 * Math.PI) / 180],
  ['J09/L', '腕至夹爪', 2, 12, 98, 218 + Math.PI * 12],
  ['J08/R', '肩至腕', 3, 18, 288, (18 * 65 * Math.PI) / 180],
  ['J09/R', '腕至夹爪', 2, 12, 98, 218 + Math.PI * 12],
  ['J10', '头部回转与俯仰', 2, 15, 110, (15 * (190 + 80) * Math.PI) / 180],
]
csv(
  'flex',
  '支路,走向,外径mm,假定弯曲半径mm,基长mm,行程补偿mm,含余量长度mm,状态',
  flex.map((r) => [...r, Math.ceil((r[4] + r[5]) * 1.15 + 30), '长度初算待布置']),
)
const audit = {}
for (const k of ['ligament', 'mass', 'tension'])
  audit[k] = read(dir + k + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((s) => s.split(','))
write(site + 'audit.mjs', 'export default ' + JSON.stringify(audit) + '\n')
const sweep = read(dir + 'sweep.csv', 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((s) => s.split(',').map(Number))
write(site + 'sweep.json', JSON.stringify(sweep))
// Serve via the unchanged localhost module allowlist.
for (const id of ['assembly', 'sweep', 'A01', 'G01', 'T06', 'results', 'harness'])
  write(site + id + '.mjs', 'export default ' + read(site + id + '.json', 'utf8') + '\n')
console.log(
  sweep.length,
  Math.min(...sweep.map((r) => r[6])),
  Math.max(...sweep.map((r) => r[5])),
  thermal().hot,
  thermal(18, 0).hot,
)
