import { cases, faults, surfaces } from './power16.mjs'
import { trial } from './rig16.mjs'
export const suite = [
  ...[-20, -10, 0, 5, 10, 15, 20, 25, 30].map((grade) => ['slope', { grade }]),
  ...[5, 10, 14, 18].map((grade) => ['slope', { grade, ground: 'wet' }]),
  ...[0, 5, 10, 15].map((grade) => ['carpet', { grade }]),
  ...[0.15, 0.28, 0.4].flatMap((speed) =>
    [0, 5, 10, 12, 15, 20, 30, 40].map((step) => ['step', { step, speed }]),
  ),
  ...[-15, -8, 0, 8].flatMap((grade) => [1.6, 3.8].map((brake) => ['brake', { grade, brake }])),
  ['brake', { grade: -28, brake: 8, speed: 0.5, angle: 62, grams: 180 }],
  ['slope', { grade: 30, accel: 3, angle: 60, grams: 180 }],
  ...[0, 1].flatMap((side) => [0, 40, 65].map((angle) => ['turn', { side, angle }])),
  ...[75, 90, 180, 250, 350, 500].flatMap((grams) =>
    [0.1, 0.25, 0.45].map((friction) => [
      'grip',
      { grams, friction, object: grams === 75 ? 'cup' : 'box' },
    ]),
  ),
  ...[300, 450, 600].map((arm) => ['grip', { arm }]),
  ...[0, 5, 10].flatMap((grade) => [50, 75, 100].map((duty) => ['cycle', { grade, duty }])),
  ...Object.keys(faults).map((fault) => ['fault', { fault }]),
]
export function description(p) {
  const ground = surfaces[p.ground].name
  if (p.id === 'fault') return faults[p.fault]
  if (p.id === 'grip')
    return (
      (p.object === 'box' ? '盒' : '杯') +
      ' ' +
      p.grams +
      ' g · μ ' +
      p.friction +
      ' · 臂 ' +
      p.arm +
      ' g'
    )
  if (p.id === 'step') return p.step + ' mm · ' + p.speed + ' m/s'
  if (p.id === 'cycle') return p.grade + '° · 运行 ' + p.duty + '%'
  if (p.id === 'turn') return (p.side ? '右' : '左') + '手 · ' + p.angle + '°'
  if (p.id === 'brake') return p.grade + '° · ' + p.brake + ' m/s²'
  return ground + ' · ' + p.grade + '° · ' + p.accel + ' m/s²'
}
const expected = {
  stall: '堵转锁止',
  left: '左右失配',
  sensor: '测距失效',
  link: '通信超时',
  hot: '过热',
  low: '低电量',
}
export function verdict(a) {
  if (a.tip) return '失稳风险'
  if (a.p.id === 'fault') return expected[a.p.fault] === a.trip ? '保护触发' : '未达预期'
  if (a.p.id === 'cycle' && a.trip === '低电量') return '达到储备线'
  return a.pass ? '完成' : '中止'
}
export function summarize(a) {
  const last = a.rows.at(-1)
  return {
    name: cases[a.p.id],
    label: description(a.p),
    result: verdict(a),
    message: a.message,
    seconds: a.seconds,
    travel: a.distance ?? last.z,
    stop: a.stopDist ?? '',
    margin: a.minGap,
    torque: a.maxTorque,
    amps: a.maxCurrent,
    temp: a.maxTemp,
    wh: a.used,
    slip: (a.maxSlip ?? 0) * 1000,
    pitch: Math.max(...a.rows.map((r) => Math.abs(r.pitch))),
    bank: Math.max(...a.rows.map((r) => Math.abs(r.bank))),
    ...a.p,
  }
}
export const columns = {
  t: '秒',
  phase: '阶段',
  x: '左向m',
  y: '高度m',
  z: '纵向m',
  distance: '累计m',
  speed: '前速m_s',
  spin: '角速度rad_s',
  pitch: '俯仰相对路面deg',
  bank: '侧倾deg',
  angle: '肩角deg',
  slide: '下探m',
  slip: '滑移m',
  cx: '重心左m',
  cy: '重心高m',
  cz: '重心前m',
  front: '前余量mm',
  rear: '后余量mm',
  side: '侧余量mm',
  gripN: '夹持余力N',
  torque: '肩力矩Nm',
  ampL: '左电机A',
  ampR: '右电机A',
  torqueL: '左轴Nm',
  torqueR: '右轴Nm',
  temp: '最高温度C',
  power: '负载功率W',
  voltage: '母线V',
  amps: '电池A',
  soc: '剩余百分比',
}
export const summaryColumns = {
  name: '试验',
  label: '条件',
  result: '判定',
  message: '终止原因',
  seconds: '用时s',
  travel: '纵向位置或耐久里程m',
  stop: '制动距离m',
  margin: '支承余量下界mm',
  torque: '峰值肩力矩Nm',
  amps: '峰值单机电流A',
  temp: '最高温度C',
  wh: '消耗Wh',
  slip: '最大滑移mm',
  pitch: '最大俯仰deg',
  bank: '最大侧倾deg',
  id: '类别',
  grade: '坡度deg',
  ground: '地面',
  speed: '设定速度m_s',
  step: '门槛mm',
  angle: '肩角deg',
  turn: '指令角速度rad_s',
  brake: '制动指令m_s2',
  grams: '载荷g',
  arm: '单臂g',
  side: '持物侧0左1右',
  force: '每指N',
  friction: '指面摩擦',
  object: '形状',
  accel: '加速指令m_s2',
  minutes: '时限min',
  duty: '运行比例百分比',
  base: '基础功耗W',
  fault: '故障',
  soc: '起始电量设定百分比',
  current: '限流A',
}
export function csv(rows, headers = columns) {
  const keys = Object.keys(headers)
  const val = (x) => (typeof x === 'number' ? +x.toFixed(6) : (x ?? ''))
  return (
    '\ufeff' +
    [
      Object.values(headers).join(','),
      ...rows.map((row) => keys.map((k) => val(row[k])).join(',')),
    ].join('\r\n')
  )
}
export function batch() {
  return suite.map(([id, opt]) => summarize(trial(id, opt)))
}
