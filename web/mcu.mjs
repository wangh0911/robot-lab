import { makeCore } from './controller-wasm.mjs'

// Frame layout is shared with firmware/controller.c. All multibyte fields are little endian.
export function crc16(bytes, n = bytes.length) {
  let crc = 0xffff
  for (let i = 0; i < n; i++) {
    crc ^= bytes[i]
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xa001 : 0)
  }
  return crc
}
const scale = [100, 50000, 100000, 100, 50000, 100000, 100, 100]
export function packet(seq, enable, pi, left, right, axes) {
  const a = new Uint8Array(30)
  const v = new DataView(a.buffer)
  a.set([0xa5, 0x5a, 1, 30])
  v.setUint16(4, seq, true)
  a[6] = (enable ? 1 : 0) | (pi ? 2 : 0)
  const values = [left * 10000, right * 10000, ...axes.map((x, i) => x * scale[i])]
  // Reject malformed requests before narrowing. A large positive value could
  // otherwise wrap into a small valid negative speed or pan angle.
  if (values.length !== 10) a[7] = 1
  for (let i = 0; i < 10; i++) {
    const x = values[i]
    const signed = i < 2 || i >= 8
    if (!Number.isFinite(x) || (signed ? x < -32768 || x > 32767 : x < 0 || x > 65535)) {
      a[7] = 1
      continue
    }
    v.setUint16(8 + 2 * i, Math.round(x), true)
  }
  v.setUint16(28, crc16(a, 28), true)
  return a
}
const gates = ['串口超时', '左编码器无脉冲', '右编码器无脉冲', '左驱动过流', '右驱动过流']
const hex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join(' ')
    .toUpperCase()
function bridge(duty, gain) {
  return ((Math.sign(duty) * Math.max(0, Math.abs(duty) - 80)) / 920) * 0.6 * gain
}
export class Board {
  constructor(previous, cpr = 2048) {
    this.cpu = makeCore()
    if (!this.cpu.encoder_profile(cpr)) throw Error('未知编码器规格')
    this.cpr = this.cpu.read_reg(18)
    this.turn = (2 * Math.PI * 0.065) / this.cpr
    this.seq = 0
    this.faultBits = previous?.faultBits || 0
    this.link = previous?.link ?? true
    this.freeze = previous?.freeze ?? false
    this.jam = previous?.jam ?? false
    this.loop = previous?.loop ?? true
    this.loss = previous?.loss ?? false
    this.inbox = [0, 0]
    this.frac = [0, 0]
    this.counts = [0, 0]
    this.pwm = [0, 0]
    this.speed = [0, 0]
    this.ref = [0, 0]
    this.drive = [0, 0]
    this.current = [0, 0]
    this.pulses = Array.from({ length: 8 }, (_, i) => this.cpu.read_reg(20 + i))
    this.received = this.rejected = this.missing = 0
    this.event = '等待第一帧'
    this.trace = []
    this.dirty = 0
  }
  get fault() {
    return gates.filter((s, i) => this.faultBits & (1 << i)).join('、')
  }
  get age() {
    return this.cpu.read_reg(1)
  }
  get active() {
    return !!this.cpu.read_reg(3)
  }
  halt() {
    this.cpu.halt()
    this.pwm.fill(0)
    this.drive.fill(0)
    this.ref.fill(0)
    this.current.fill(0)
  }
  reset(r) {
    if (this.freeze || this.jam || !this.link || this.age || !this.received)
      return r.log('先恢复串口、编码器及电机，等有效停车帧后再复位')
    if (!this.faultBits || r.run || r.mission || !this.cpu.clear_fault())
      return r.log('请先停车，等待有效的无使能帧')
    this.faultBits = 0
    this.halt()
    this.event = '电控复位 · 等待新口令'
    return r.log(this.event)
  }
  // Quantize the two shaft arcs once for both feedback and navigation.
  encoders(dl, dr) {
    const arcs = [dl, dr]
    for (let i = 0; i < 2; i++) {
      this.frac[i] += arcs[i] / this.turn
      let delta = Math.round(this.frac[i])
      this.frac[i] -= delta
      if ((!i && this.freeze) || (i && this.jam)) delta = 0
      this.counts[i] += delta
      this.inbox[i] = delta
      arcs[i] = delta * this.turn
    }
    return arcs
  }
  cycle(r) {
    const a = r.arms
    const targets = [
      a[0].target,
      a[0].open,
      a[0].extension,
      a[1].target,
      a[1].open,
      a[1].extension,
      r.pan,
      r.tilt,
    ]
    const enabled =
      r.ready &&
      !!(
        r.run ||
        r.mission ||
        a.some((b) => b.target !== b.angle || b.open !== b.gap || b.extension !== b.slide) ||
        Math.round(100 * r.pan) !== this.cpu.read_reg(16) ||
        Math.round(100 * r.tilt) !== this.cpu.read_reg(17)
      )
    this.seq = (this.seq + 1) & 65535
    const bytes = packet(
      this.seq,
      enabled,
      this.loop,
      enabled ? r.left : 0,
      enabled ? r.right : 0,
      targets,
    )
    let rc = 0
    if (this.link) {
      if (this.corrupt) {
        bytes[9] ^= 1
        this.corrupt = false
      }
      for (const b of bytes) rc = this.cpu.receive_byte(b) || rc
      if (rc === 1) {
        this.received++
        if (this.received === 1) this.event = '首帧有效 · 控制链路就绪'
      } else {
        this.rejected++
        this.event =
          (rc === -1 ? 'CRC 校验失败' : rc === -3 ? '重复或过期序号' : '格式或范围错误') +
          ' · 丢弃 #' +
          this.seq
        this.bad = hex(bytes)
        r.log(this.event)
      }
    } else this.missing++
    this.latest = this.link ? bytes : null
    this.cpu.tick20(this.inbox[0], this.inbox[1], ...this.current, +!r.ready)
    const read = this.cpu.read_reg
    const old = this.faultBits
    this.faultBits |= read(0)
    if (!old && this.faultBits) {
      this.event = this.fault + ' · 输出已锁止'
      r.stop(this.event)
    }
    for (let i = 0; i < 2; i++) {
      const pwm = (this.pwm[i] = read(4 + i))
      this.speed[i] = read(6 + i) / 10000
      this.ref[i] = read(8 + i) / 10000
      const stuck = i === 1 && this.jam
      const gain = i === 1 && this.loss ? 0.75 : 1
      this.drive[i] = stuck ? 0 : bridge(pwm, gain)
      this.current[i] = !pwm
        ? 0
        : stuck
          ? 3200
          : Math.round(90 + Math.abs(pwm) * (gain < 1 ? 1.65 : 1.15))
    }
    for (let i = 0; i < 8; i++) this.pulses[i] = read(20 + i)
    if (this.active && !this.faultBits) {
      for (let i = 0; i < 6; i++) {
        const value = read(10 + i)
        // Preserve exact endpoints at the JS API boundary after quantization.
        a[Math.floor(i / 3)][['angle', 'gap', 'slide'][i % 3]] =
          value === Math.round(targets[i] * scale[i]) ? targets[i] : value / scale[i]
      }
    }
    r.pan = read(16) / 100
    r.tilt = read(17) / 100
    this.trace.push([
      +r.time.toFixed(3),
      this.seq,
      rc,
      this.age,
      +this.active,
      ...this.ref,
      ...this.speed,
      ...this.pwm,
      ...this.inbox,
      ...this.counts,
      ...this.current,
      ...this.pulses,
      this.faultBits,
      +this.loop,
      +this.loss,
    ])
    if (this.trace.length > 3000) this.trace.shift()
    this.dirty++
  }
  hex() {
    return this.latest ? hex(this.latest) : '串口未收到数据'
  }
  csv() {
    const header =
      '仿真秒,帧序号,接收码,帧龄ms,使能,左目标m/s,右目标m/s,左测速m/s,右测速m/s,左PWM千分比,右PWM千分比,左增量,右增量,左累计,右累计,左mA,右mA,左臂us,左爪us,左升降us,右臂us,右爪us,右升降us,云台水平us,云台俯仰us,故障位,PI闭环,右侧衰减'
    return '\ufeff' + [header, ...this.trace.map((row) => row.join(','))].join('\r\n') + '\r\n'
  }
}
