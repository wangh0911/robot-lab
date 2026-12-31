// Capture the controller boundary, including the calls outside the 50 Hz cycle.
import assert from 'node:assert/strict'
import { Robot } from '../web/sim.mjs'
import { Workshop } from '../web/physics.mjs'
import { Delivery } from '../web/delivery.mjs'
import { profiles } from '../web/hardware.mjs'
function scene(profile) {
  const r = new Robot({ mapping: true, mcu: true, bench: process.argv.includes('--bench') })
  r.physics = new Workshop(r)
  r.jobs = new Delivery(r)
  r.hw.configure(r, profiles[profile])
  return r
}
function tick(r, n) {
  for (let i = 0; i < n; i++) r.step(0.02)
}

const r = scene('base'),
  b = r.mcu,
  c = b.cpu,
  rows = []
let bytes = [],
  rc = 0
function record(op, args = [], code = 0) {
  rows.push({
    op,
    args,
    bytes: op === 1 ? bytes : [],
    expected: [code, ...Array.from({ length: 28 }, (_, i) => c.read_reg(i))],
  })
}
if (r.bench) {
  record(4, [b.cpr], 1)
}
b.cpu = {
  read_reg: c.read_reg,
  receive_byte(x) {
    bytes.push(x)
    const v = c.receive_byte(x)
    if (v) rc = v
    return v
  },
  tick20(...args) {
    c.tick20(...args)
    record(1, args, rc)
    bytes = []
    rc = 0
  },
  halt() {
    c.halt()
    record(2)
  },
  clear_fault() {
    const v = c.clear_fault()
    record(3, [], v)
    return v
  },
}
tick(r, 3)
if (r.bench) r.power(true)
b.loss = true
r.hw.trial(r)
tick(r, 65)
assert(b.counts[0] > 0 && b.counts[1] > 0)
b.loss = false
r.head(55, -25)
r.arm(0, '抬起')
r.arm(1, '闭合')
tick(r, 18)
r.emergency()
tick(r, 4)
r.reset()
if (r.bench) r.power(true)
r.drive('左转')
tick(r, 16)
b.corrupt = true
tick(r, 2)
assert.equal(b.rejected, 1)
for (const [field, bit] of [
  ['link', 1],
  ['freeze', 2],
  ['jam', 16],
]) {
  if (field !== 'link') {
    r.drive('前进')
    tick(r, 12)
  }
  b[field] = field !== 'link'
  tick(r, 18)
  assert.equal(b.faultBits, bit)
  b[field] = !b[field]
  tick(r, 4)
  b.reset(r)
  assert(r.ready && !r.run && !b.active)
}
r.drive('后退')
tick(r, 20)
r.emergency()
tick(r, 4)
console.log(JSON.stringify(rows))
