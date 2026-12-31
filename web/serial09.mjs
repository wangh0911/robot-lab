import { guard } from './guard09.mjs'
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
export function command(id, op, level = 0) {
  if (op === '!') return '!'
  if (
    !/^[0-9A-F]{8}$/.test(id) ||
    !['A', 'Z', 'H', 'C'].includes(op) ||
    !Number.isInteger(level) ||
    level < 0 ||
    level > 6
  )
    throw Error('命令参数异常')
  const prefix = 'X9' + op + id + level
  return prefix + check(prefix) + '\n'
}
export function parse(data) {
  const a = data.split(',')
  if (
    a.length !== 20 ||
    a[0] !== 'XL9' ||
    !/^[0-9A-F]{8}$/.test(a[2]) ||
    a[2] === '00000000' ||
    check(data.slice(0, -5)) !== a[19]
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
  ] = a.map(Number)
  if (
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
  }
  send(data) {
    for (const c of data) this.core.input9(c.charCodeAt(0))
  }
  step(ms) {
    const r = this.core.reg9
    for (let i = 0; i < ms; i++) {
      this.time++
      const out = r(3)
      this.rpm += (out * 0.095 - this.rpm) * 0.04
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
      this.adc = 1122 + (out ? (this.issue === 'stall' ? 200 : Math.round(out * 0.17)) : 0)
      this.bus = this.issue === 'bus' ? 8800 : 11000
      this.core.sample9(this.time, this.flags, this.bus, this.adc, n, 0)
    }
    return parse(
      lineOf([
        'XL9',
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
      ]),
    )
  }
}
