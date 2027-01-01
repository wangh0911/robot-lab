import { lab } from './mission36.mjs'
import { rooms, cargo, names } from './home35.mjs'
import { guard } from './drive35.mjs'
import { station } from './station36.mjs'
import { dist } from './sim.mjs'
export const examples = {
  tidy: '把桌上的物品按类别收好，然后回客厅',
  chain: '先把蓝色方盒送到书房，再把绿色圆罐送到客厅，最后把红色方盒送到厨房',
  tray: '请用双臂把托盘搬到书房',
  find: '找到我的茶叶罐，告诉我在哪里',
  follow: '小砾，跟着我',
  map: '扫描全屋并建图，然后找到充电桩并充电',
  open: '帮我找一下放耳机的小收纳盒',
}
export function parse(text) {
  guard(typeof text === 'string' && text.length <= 240, '指令过长')
  const normalized = text
    .replace(/[。！!？?\s]/g, '')
    .replace(/^小[砾丽力][,，]?/, '')
    .replace(
      /(然后|最后|接着|随后|再把|再将|再去)/g,
      (v) => '，' + (v === '再把' ? '把' : v === '再将' ? '将' : ''),
    )
    .replace(/[，,；;]+/g, '，')
  const out = []
  guard(
    !/禁止|取消|不要|别把|停止|急停|不许|如果|不要再/.test(normalized),
    '包含取消、条件或禁止指令，请改为明确的正向计划',
  )
  for (let part of normalized.split('，').filter(Boolean)) {
    part = part.replace(/^(请|先|帮我|麻烦你|去)+/, '')
    if (/^(告诉我在哪里|告诉我它在哪|在哪里)$/.test(part) && out.at(-1)?.kind === 'find') continue
    if (/^(整理桌面|收拾桌面|把桌上的物品按类别收好|桌面分类收纳|把桌面收拾干净)$/.test(part))
      out.push({ kind: 'tidy', title: '扫描桌面 · 按形状分类入位' })
    else if (/^(主动)?(跟着我|跟随我|跟随主人|跟我走)$/.test(part))
      out.push({ kind: 'follow', title: '核对佩戴标记 · 保持距离跟随' })
    else if (/^(扫描全屋并建图|全屋建图|自主建图|绘制地图)$/.test(part))
      out.push({ kind: 'map', title: '分区扫描 · 保存占据地图' })
    else if (/^(寻找|找到|搜索|去|返回)?(充电桩|回桩)(并充电|充电)?$/.test(part))
      out.push({ kind: 'dock', title: '寻找充电桩 · 验证并补电' })
    else if (/^(回到?|返回)客厅$/.test(part)) out.push({ kind: 'home', title: '返回客厅' })
    else {
      const m = part.match(
        /^(?:用)?(双臂|左臂|右臂)?(?:把|将|找到|寻找|拿起|拿)?(.{1,64}?)(?:并把它|并)?(?:送到|送去|送往|放到|放回|搬到|拿到|送至)(客厅|卧室|书房|厨房)$/,
      )
      if (m) {
        const query = m[2] === '它' ? out.at(-1)?.query : m[2]
        guard(
          query && !/停止|授权|删除|不要|禁止|取消|别把|不能|如果|不要|急停/.test(query),
          '目标不明确，请重新描述',
        )
        const tray = query === '托盘'
        guard(!tray || !m[1] || m[1] === '双臂', '托盘必须双臂共抬')
        guard(tray || m[1] !== '双臂', '双臂共抬需要配套托盘')
        out.push({
          kind: tray ? 'tray' : 'deliver',
          query,
          to: rooms.indexOf(m[3]),
          arm: tray ? '双臂' : m[1] || '自动',
          title: (tray ? '双臂共抬 ' : '寻找并配送 ') + query + ' → ' + m[3],
        })
      } else {
        const q =
          part.match(/^(?:寻找|找到|搜索|找一下|找找|找|看看)(.{1,64}?)$/)?.[1] ||
          part.match(/^(.{1,64}?)(?:在哪儿|在哪里|在哪)$/)?.[1]
        guard(q, '无法拆解「' + part + '」，未执行任何动作')
        out.push({ kind: 'find', query: q, title: '全屋寻物 · ' + q })
      }
    }
  }
  guard(out.length > 0 && out.length <= 8, '每次授权 1～8 个步骤')
  guard(out.filter((k) => k.kind === 'dock').length <= 1, '请勿重复请求充电')
  return out
}
export function setup(options = {}, memory = {}) {
  const {
    text = examples.tidy,
    seed = 38,
    cloud = false,
    move = false,
    guest = false,
    lost = false,
    blind = false,
    tag = '10110',
    badge = tag,
    label = '',
    signature = '绿色圆罐',
  } = options
  const steps = parse(text)
  const has = (k) => steps.some((t) => t.kind === k)
  guard(!has('tray') || !has('tidy'), '托盘共抬与桌面分类需要分别布置工作台')
  guard(
    !has('follow') || !['tidy', 'tray', 'deliver', 'find'].some(has),
    '取放物品会占用跟随通道，请分次执行',
  )
  guard(Number.isInteger(seed) && seed >= 1 && seed <= 999999, '无效场景种子')
  guard(/^[01]{5}$/.test(tag) && /^[01]{5}$/.test(badge), '佩戴编码应为 5 位二进制')
  guard(
    typeof label === 'string' &&
      label.length <= 64 &&
      ['蓝色方盒', '绿色圆罐', '红色方盒'].includes(signature),
    '自定义名称或轮廓无效',
  )
  guard(!has('tray') || !has('deliver'), '托盘与普通配送请分次执行')
  const base = has('tray') ? 'tray' : 'chain'
  const scene = lab(base, seed)
  scene.actors = []
  if (has('find') || has('deliver')) scene.points.push({ x: 1.86, y: 3.66 }, { x: 1.93, y: 4.44 })
  if (has('tidy')) {
    scene.furniture = scene.furniture.filter((b) => b.name !== '电视柜')
    scene.items = [
      cargo('蓝', { x: 2.6, y: 0.86 }, { base: 0.23 }),
      cargo('绿', { x: 2.6, y: 1.33 }, { base: 0.23 }),
    ]
    scene.table = true
  }
  if (!steps.some((t) => ['find', 'deliver', 'tray', 'tidy'].includes(t.kind)))
    scene.items = has('map') ? [cargo('蓝', { x: 2.61, y: 1.01 }), cargo('绿', { x: 6.69, y: 1.77 })] : []
  if ((has('find') || (move && has('deliver'))) && !has('tidy') && !has('tray'))
    scene.items.find((i) => i.color === '蓝').y = 1.18
  if (has('follow')) {
    scene.actors = [0, 1].map((i) => ({
      type: '行人',
      x: 2.63,
      y: i ? 2.18 : 1.55,
      ex: 5.85,
      ey: i ? 2.18 : 1.55,
      start: 99000,
      duration: 19,
    }))
    scene.badges = [
      guest ? (tag === '01101' ? '10010' : '01101') : badge,
      tag === '11111' ? '01111' : '11111',
    ]
    if (!has('deliver') && !has('find') && !has('tray')) scene.items = []
  }
  if (move && (has('find') || has('deliver')) && !has('tidy') && !has('tray') && scene.items.length) {
    const green = scene.items.find((t) => t.color === '绿')
    if (green) Object.assign(green, { x: 2.9, y: 3.72, base: 0.135 })
  }
  const coords = options.mount ?? { x: 1.08, y: 4.08, angle: 0 }
  const { x, y, angle } = coords
  guard([x, y, angle].every(Number.isFinite) && Math.abs(angle) <= 360, '充电桩坐标或朝向无效')
  const mount = { x, y, a: (angle * Math.PI) / 180 }
  scene.energy = { ...scene.energy, soc: has('dock') ? 51 : 78, offset: 0, yaw: 0, mount }
  const b = station(scene.energy)
  guard(
    b.x >= 0 && b.y >= 0 && b.x + b.w <= 8 && b.y + b.h <= 5.4 && dist({ x: 1.43, y: 1.57 }, mount) > 0.62,
    '桩体越界或占用起点',
  )
  scene.memory = structuredClone(memory)
  const orders = steps.filter((t) => ['tray', 'deliver'].includes(t.kind))
  if (orders.length)
    scene.orders = orders.map((t) => ({ ...t, query: t.kind === 'tray' ? '蓝色方盒' : t.query }))
  if (has('tidy'))
    scene.orders = [
      { to: 3, arm: '自动', query: names.蓝 },
      { to: 1, arm: '自动', query: names.绿 },
    ]
  scene.service = true
  if (has('dock') && !has('map')) scene.energy.soc = 43
  return {
    steps,
    scene,
    cloud: !!cloud,
    tag,
    lost,
    blind,
    alias: label ? { [label]: signature } : {},
    known: 0,
    temp: 24,
    health: 100,
    fault: 'normal',
    seed,
  }
}
export function literal(q, alias) {
  const key = q.replace(/^我的?/, '')
  if (Object.hasOwn(alias, q)) return alias[q]
  if (Object.hasOwn(alias, key)) return alias[key]
  const names = {
    茶叶罐: '绿色圆罐',
    茶罐: '绿色圆罐',
    绿罐: '绿色圆罐',
    蓝盒: '蓝色方盒',
    红盒: '红色方盒',
    文具盒: '蓝色方盒',
  }
  return Object.hasOwn(names, key) ? names[key] : key
}
