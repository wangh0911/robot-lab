import { guard } from './guard10.mjs'
export const faults = [
  '无故障',
  '硬件初始化或采样失败',
  'K1 反馈断开',
  '触边或断线',
  '母线超出窗口',
  '电流信号异常',
  '电流超限',
  '通信超时',
  '编码器无脉冲',
  '编码器反向',
  '任务超时',
  '命令格式或校验错误',
  '快速禁止触发',
  '转速或静止检查失败',
]
export const modes = ['待校零', '已校零', '等待实体按钮', '正在点动', '故障锁止']
function check(text) {
  let crc = 65535
  for (const c of text) {
    crc ^= c.charCodeAt(0)
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xa001 : 0)
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}
export const defaults = { dir: 1, target: 12, ff: 129, kp: 6, ki: 60, cpr: 6533, pi: 0 }
export function valid(c) {
  return (
    ['dir', 'target', 'ff', 'kp', 'ki', 'cpr', 'pi'].every((k) => Number.isInteger(c[k])) &&
    Math.abs(c.dir) === 1 &&
    [0, 1].includes(c.pi) &&
    c.target >= 6 &&
    c.target <= 16 &&
    c.ff >= 100 &&
    c.ff <= 200 &&
    c.kp >= 0 &&
    c.kp <= 10 &&
    c.ki >= 0 &&
    c.ki <= 80 &&
    c.cpr >= 6000 &&
    c.cpr <= 7000
  )
}
const hex = (n, w = 2) => n.toString(16).padStart(w, '0').toUpperCase()
export function command(id, op, c) {
  if (op === '!') return '!'
  if (!/^[0-9A-F]{8}$/.test(id) || !['A', 'C', 'H', 'Z'].includes(op)) throw Error('帧参数错误')
  let payload = '0'.repeat(13)
  if (op === 'A') {
    if (!valid(c)) throw Error('参数超出固件限制')
    payload =
      String(1 + (c.dir < 0 ? 1 : 0) + c.pi * 2) +
      hex(c.target) +
      hex(c.ff) +
      hex(c.kp) +
      hex(c.ki) +
      hex(c.cpr, 4)
  }
  const prefix = 'XT' + op + id + payload
  return prefix + check(prefix) + '\n'
}
export function parse(data) {
  const a = data.split(',')
  if (
    a.length !== 28 ||
    a[0] !== 'XL10' ||
    !/^[0-9A-F]{8}$/.test(a[2]) ||
    a[2] === '00000000' ||
    check(data.slice(0, -5)) !== a[27]
  )
    return
  if (a.slice(1, -1).some((x, i) => i !== 1 && !/^-?\d{1,10}$/.test(x))) return
  const [
    ,
    motor,
    ,
    ms,
    mode,
    reason,
    flags,
    bus,
    adc,
    zero,
    ma,
    ticks,
    delta,
    duty,
    canZero,
    canArm,
    peak,
    request,
    bad,
    target,
    pi,
    kp,
    ki,
    cpr,
    elapsed,
    verified,
    speed100,
  ] = a.map(Number)
  if (
    (mode === 3 &&
      (!valid({ dir: Math.sign(request), ff: Math.abs(request), target, pi, kp, ki, cpr }) ||
        elapsed < 0 ||
        elapsed > 500)) ||
    cpr < 6000 ||
    cpr > 7000 ||
    !Number.isInteger(verified) ||
    verified < 0 ||
    verified > 3 ||
    !modes[mode] ||
    !faults[reason] ||
    ![motor, canArm, canZero].every((x) => x === 0 || x === 1) ||
    flags < 0 ||
    flags > 31 ||
    Math.abs(duty) > 200 ||
    (!motor && (mode === 2 || mode === 3 || canArm || duty))
  )
    return
  return {
    id: a[2],
    motor,
    ms,
    mode,
    reason,
    flags,
    bus,
    adc,
    zero,
    ma,
    ticks,
    delta,
    duty,
    canZero,
    canArm,
    peak,
    request,
    bad,
    target,
    pi,
    kp,
    ki,
    cpr,
    elapsed,
    verified,
    speed100,
  }
}
export const lineOf = (values) => values.join(',') + ',' + check(values.join(','))
export class Sandbox {
  constructor(motor = 1) {
    this.core = guard()
    this.core.init9(93251, motor)
    this.motor = motor
    this.time = this.total = this.delta = this.prev = this.frac = this.rpm = 0
    this.k1 = false
    this.hold = false
    this.issue = ''
    this.loss = 0
    this.age = 0
  }
  send(data) {
    for (const c of data) this.core.input9(c.charCodeAt(0))
  }
  step(ms) {
    const r = this.core.reg9
    for (let i = 0; i < ms; i++) {
      this.time++
      const out = r(3)
      this.age = r(0) === 3 ? this.age + 1 : 0
      const factor = this.age >= 180 ? 1 - this.loss / 100 : 1
      this.rpm +=
        (Math.sign(out) * Math.max(0, Math.abs(out) - 20) * 0.11 * factor - this.rpm) * 0.04
      this.frac += (this.rpm * 6533) / 60000
      let n = Math.trunc(this.frac)
      this.frac -= n
      if (this.issue === 'encoder') n = 0
      if (this.issue === 'reverse') n = -n
      this.total += n
      if (this.time % 20 === 0) {
        this.delta = this.total - this.prev
        this.prev = this.total
      }
      this.flags = 16 + (this.issue === 'bumper' ? 4 : 6) + Number(this.k1) + (this.hold ? 8 : 0)
      this.adc =
        1122 +
        (out ? (this.issue === 'stall' ? 200 : Math.round(out * (0.17 + (1 - factor) * 0.25))) : 0)
      this.bus = this.issue === 'bus' ? 8800 : 11000
      this.core.sample9(this.time, this.flags, this.bus, this.adc, n, 0)
    }
    return parse(
      lineOf([
        'XL10',
        this.motor,
        (r(2) >>> 0).toString(16).toUpperCase().padStart(8, '0'),
        this.time,
        r(0),
        r(1),
        this.flags,
        this.bus,
        this.adc,
        r(4),
        r(5),
        this.total,
        this.delta,
        r(3),
        r(6),
        r(7),
        r(8),
        r(9),
        r(10),
        r(11),
        r(12),
        r(13),
        r(14),
        r(15),
        r(16),
        r(17),
        r(18),
      ]),
    )
  }
}
