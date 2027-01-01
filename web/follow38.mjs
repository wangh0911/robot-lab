import { mesh, capture } from './sense34.mjs'
import { dist, clamp, clearance } from './sim.mjs'
import { guard, wrap } from './drive35.mjs'
import { dock } from './world34.mjs'
export function badge(body, code, dx = -0.194, dy = 0.02) {
  mesh(body, dx, dy, 0, 0.014, 0.145, 0.26, 0x162632)
  for (const sign of [-1, 1]) mesh(body, dx - 0.012, dy, 0.112 * sign, 0.008, 0.115, 0.016, 0x00ffff)
  for (let i = 0; i < 5; i++)
    if (code[i] === '1') mesh(body, dx - 0.012, dy, (i - 2) * 0.035, 0.008, 0.081, 0.022, 0xffffff)
}
export function installBadges(h) {
  h.actorMeshes.forEach((m, i) => badge(m, h.cfg.badges[i]))
}
// Read the horizontal code from RGB and remove apparent matches with inconsistent depth or physical span.
export function observeBadge(f) {
  const { rgba, depth, w, h, pose } = f
  const rows = []
  for (let y = 0; y < h; y += 3) {
    const spans = []
    for (let x = 1; x < w - 1; x++) {
      const j = y * w + x,
        k = j * 4
      if (
        !(
          depth[j] > 0.45 &&
          depth[j] < 3 &&
          rgba[k + 1] > 90 &&
          rgba[k + 2] > 90 &&
          rgba[k] < rgba[k + 1] * 0.25
        )
      )
        continue
      const last = spans.at(-1)
      if (last && x === last[1] + 1) last[1] = x
      else spans.push([x, x])
    }
    const bars = spans.filter(([a, b]) => b - a > 1).map(([a, b]) => Math.round((a + b) / 2))
    for (let j = 1; j < bars.length; j++) {
      const l = bars[j - 1],
        r = bars[j],
        left = depth[y * w + l],
        right = depth[y * w + r],
        d = (left + right) / 2
      // A turning subject presents a slanted plane. Check the 3D span instead of requiring equal depths.
      const width = Math.hypot(((r - w / 2) * right - (l - w / 2) * left) / f.f, right - left)
      if (Math.abs(right - left) > 0.065 || Math.abs(width - 0.224) > 0.015) continue
      let code = ''
      for (let b = -2; b <= 2; b++) {
        const k = (y * w + Math.round((l + r) / 2 + ((r - l) * b * 0.035) / 0.224)) * 4
        code += Math.min(...rgba.subarray(k, k + 3)) > 135 ? '1' : '0'
      }
      const side = ((w / 2 - (l + r + 1) / 2) * d) / f.f
      const a = pose.yaw
      rows.push({
        x: pose.x + (d + 0.21) * Math.cos(a) - side * Math.sin(a),
        y: pose.y + (d + 0.21) * Math.sin(a) + side * Math.cos(a),
        code,
        l,
        r,
      })
    }
  }
  const grouped = []
  for (const q of rows) {
    const set = grouped.find((g) => g.code === q.code && dist(g, q) < 0.06)
    if (set) set.votes++
    else grouped.push({ ...q, votes: 1 })
  }
  return grouped.filter((q) => q.votes >= 4)
}
export function* follow(h) {
  yield* h.nav(dock)
  const d = h.drive35
  h.pan = 0
  h.tilt = 0
  const start = h.time
  h.cfg.actors.forEach((a) => (a.start = start + 0.01))
  const log = (h.tracking = { frames: 0, locks: 0, miss: 0, min: 10, max: 0, walk: 0 })
  h.phase(2, '核验佩戴标记 · 等待稳定测距')
  yield* h.wait(0.18)
  h.cruising = true
  let streak = 0,
    lost = 0
  for (let k = 0; k < 135; k++) {
    if (h.spec.lost && k === 30) h.actorMeshes[0].children.forEach((m) => (m.visible = false))
    if (h.cfg.brief && !h.spec.lost && (k === 42 || k === 45))
      h.actorMeshes[0].children.forEach((m) => (m.visible = k === 45))
    capture(h)
    log.frames++
    const seen = observeBadge(h.frame).filter((g) => g.code === h.spec.tag)
    const matches = d.tracks.filter((t) => seen.some((q) => dist(q, t) < 0.11))
    guard(seen.length < 2 && matches.length < 2, '身份重复，停止跟随')
    const target = matches[0]
    if (!target) {
      d.command(0, 0)
      streak = 0
      log.miss++
      guard(++lost < 5, '佩戴标记丢失或不匹配，停止跟随')
    } else {
      if (lost) log.reacquired = (log.reacquired || 0) + 1
      lost = 0
      streak++
      const gap = dist(d.pose, target),
        err = wrap(Math.atan2(target.y - d.pose.y, target.x - d.pose.x) - d.pose.a)
      log.min = Math.min(log.min, gap)
      log.max = Math.max(log.max, gap)
      guard(gap > 0.86 && gap < 2.45, '跟随间距超界')
      if (streak === 3) h.note('ID', '佩戴码与测距轨迹一致 · 主动跟随')
      if (streak >= 3) {
        log.locks++
        const blocked =
          d.tracks.some((t) => t !== target && dist(t, d.pose) < 1.04) ||
          clearance(
            { x: d.pose.x + 0.14 * Math.cos(d.pose.a), y: d.pose.y + 0.14 * Math.sin(d.pose.a) },
            h.costMap(),
          ) < 0.515
        const v = blocked ? 0 : clamp((gap - 1.05) * 1.7, 0, 0.33) * clamp(1 - Math.abs(err) * 2, 0, 1)
        d.command(v, clamp(3 * err, -0.58, 0.58))
      }
    }
    const before = { ...d.pose }
    yield* h.wait(0.135)
    log.walk += dist(before, d.pose)
  }
  yield* h.halt()
  guard(log.walk > 2.4, '未完成跟随通道')
  h.note('ID', '跟随结束 · 已制动')
}
