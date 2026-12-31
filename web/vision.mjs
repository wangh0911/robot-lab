// No world, mesh, object list, or simulator labels are inputs to this module.
import weights from './vision-weights.mjs'
const [k1, b1, k2, b2, fc, bias] = weights.map((a) => new Float32Array(a))
function convPool(data, n, kernel, b) {
  const size = n * n
  const out = new Float32Array((b.length * size) / 4)
  for (let i = 0; i < b.length; i++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let sum = b[i]
        for (let ch = 0; ch < data.length / size; ch++)
          for (let dy = -1; dy <= 1; dy++) {
            if (y + dy < 0 || y + dy >= n) continue
            const t = ch * size + (y + dy) * n + x
            const j = ((i * data.length) / size + ch) * 9 + 3 * (dy + 1)
            sum += kernel[j + 1] * data[t]
            if (x > 0) sum += kernel[j] * data[t - 1]
            if (x < n - 1) sum += kernel[j + 2] * data[t + 1]
          }
        out[(i * size) / 4 + ((y >> 1) * n) / 2 + (x >> 1)] += Math.max(0, sum) / 4
      }
  return out
}
export function classify(input) {
  const features = convPool(convPool(input, 16, k1, b1), 8, k2, b2)
  const logits = Array.from(bias, (b, i) =>
    features.reduce((s, f, j) => s + f * fc[i * features.length + j], b),
  )
  const high = Math.max(...logits)
  return {
    kind: ['方块', '杯', '盒', '其他'][logits.indexOf(high)],
    score: 1 / logits.reduce((s, a) => s + Math.exp(a - high), 0),
  }
}
export function detect(rgb, depth, w, h, f, pose, rectangle = null) {
  const { x, y, yaw, tilt } = pose
  const u = Math.cos(yaw),
    v = Math.sin(yaw),
    c = Math.cos(tilt),
    s = Math.sin(tilt)
  const heights = new Float32Array(w * h),
    labels = new Int32Array(w * h),
    queue = new Int32Array(w * h)
  const hits = []
  // Depth is optical-axis distance, not Euclidean range. Rows are top-down.
  for (let i = 0; i < depth.length; i++) {
    const z = depth[i]
    if (z < 0.25 || z > 4.4) continue
    const height = (pose.height ?? 0.59) + z * (s + (c * (h / 2 - 0.5 - Math.floor(i / w))) / f)
    if (height > 0.003 && height < 0.16) heights[i] = height
  }
  let group = 0
  const steps = [-1, 1, -w, w]
  for (let i = 0; i < heights.length; i++) {
    if (!heights[i] || labels[i]) continue
    group++
    let n = 1,
      lo = w,
      hi = 0,
      bottom = 0,
      top = h,
      minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity,
      peak = 0,
      low = Infinity,
      R = 0,
      G = 0,
      B = 0
    labels[i] = group
    queue[0] = i
    for (let j = 0; j < n; j++) {
      const a = queue[j],
        col = a % w,
        row = Math.floor(a / w),
        z = depth[a]
      const right = ((col + 0.5 - w / 2) * z) / f,
        front = z * (c - (s * (h / 2 - row - 0.5)) / f)
      const X = x + front * u + right * v,
        Y = y + front * v - right * u
      minX = Math.min(X, minX)
      maxX = Math.max(X, maxX)
      minY = Math.min(Y, minY)
      maxY = Math.max(Y, maxY)
      peak = Math.max(peak, heights[a])
      low = Math.min(low, heights[a])
      lo = Math.min(lo, col)
      hi = Math.max(hi, col)
      top = Math.min(top, row)
      bottom = Math.max(bottom, row)
      R += rgb[a * 4]
      G += rgb[a * 4 + 1]
      B += rgb[a * 4 + 2]
      for (const off of steps) {
        const b = a + off
        if (
          heights[b] &&
          !labels[b] &&
          Math.abs(z - depth[b]) < 0.038 &&
          Math.abs((b % w) - col) <= 1
        ) {
          labels[b] = group
          queue[n++] = b
        }
      }
    }
    if (
      n < 42 ||
      lo < 2 ||
      hi > w - 3 ||
      top < 2 ||
      bottom > h - 3 ||
      peak < 0.029 ||
      peak > 0.14 ||
      low > 0.025
    )
      continue
    const dx = maxX - minX,
      dy = maxY - minY
    if (Math.max(dx, dy) > 0.136 || Math.min(dx, dy) < 0.026) continue
    const crop = new Float32Array(768),
      scale = 1.18 * Math.max(hi - lo + 1, bottom - top + 1)
    for (let j = 0; j < 256; j++) {
      const a = Math.round((lo + hi) / 2 + (((j % 16) - 7.5) * scale) / 16)
      const b = Math.round((top + bottom) / 2 + (((j >> 4) - 7.5) * scale) / 16)
      const p = b * w + a
      if (a < 0 || a >= w || labels[p] !== group) continue
      crop[j] = 1
      crop[j + 256] = heights[p] / 0.15
      crop[j + 512] = Math.max(rgb[4 * p], rgb[4 * p + 1], rgb[4 * p + 2]) / 255
    }
    const { kind, score } = classify(crop)
    const color =
      R > G * 1.55 && R > B * 1.5
        ? '红'
        : B > R * 1.4 && B > G * 1.2
          ? '蓝'
          : G > R * 1.35 && G > B * 1.15
            ? '绿'
            : R > B * 1.5 && G > B * 1.35
              ? '黄'
              : null
    if (kind === '其他' || score < 0.82 || (!color && kind === '方块')) continue
    // SIM 24 requests only the visible top plane of a box. Never pass a body or mesh downstream.
    let measured
    if (rectangle && kind === '盒' && pose.tilt < -.68) {
      const cloud = []
      for (let j = 0; j < n; j++) {
        const a = queue[j]
        if (peak - heights[a] > .0015) continue
        const z = depth[a], right = ((a % w + .5 - w / 2) * z) / f
        const front = z * (c - s * (h / 2 - Math.floor(a / w) - .5) / f)
        cloud.push([x + front * u + right * v, y + front * v - right * u])
      }
      measured = rectangle(cloud)
    }
    hits.push({
      key: kind === '方块' ? color : kind,
      kind,
      color,
      score,
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
      dx,
      dy,
      peak,
      ...(measured ? { measured } : {}),
      rect: [lo, top, hi - lo + 1, bottom - top + 1],
    })
  }
  return hits
}
