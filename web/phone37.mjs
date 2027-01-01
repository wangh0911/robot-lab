const $ = (id) => document.getElementById(id),
  say = (id, s) => ($(id).textContent = s)
if (location.hash) {
  sessionStorage.setItem('pair37', location.hash.slice(1))
  history.replaceState(null, '', location.pathname)
}
const token = sessionStorage.getItem('pair37')
const auth = { Authorization: 'Bearer ' + token }
let state, last
const modes = {
  ready: '等待授权',
  run: '正在作业',
  paused: '已暂停',
  recover: '断电恢复待授权',
  rebuild: '重建校验中',
  help: '已锁停求助',
  stop: '人工急停',
  done: '全部完成',
}
function draw(s) {
  state = s
  say('link', '● 在线　' + new Date().toLocaleTimeString())
  say(
    'when',
    s.generation >= 38
      ? '家庭服务 · 计划步骤　/　SIM ' + s.generation
      : '第 ' + (1 + Math.floor(s.clock / 86400)) + ' 天　·　' + (s.job?.id || '家庭配送') + '　/　SIM 37',
  )
  say('status', modes[s.mode])
  say(
    'phase',
    s.alarm?.text ||
      (['recover', 'rebuild'].includes(s.mode)
        ? '输出隔离，等待本机核验'
        : s.info?.state || '暂无进行中的任务'),
  )
  say('progress', s.delivered + ' / ' + s.total)
  say('soc', s.power.soc.toFixed(1) + '%')
  say('soh', s.power.health.toFixed(1) + '%')
  const p = s.frame?.p || { x: 1.43, y: 1.57, a: 0 }
  $('robot').style.left = p.x * 12.5 + '%'
  $('robot').style.top = (1 - p.y / 5.4) * 100 + '%'
  $('robot').style.transform = 'translate(-50%,-50%) rotate(' + -p.a + 'rad)'
  say('room', ['客厅', '厨房', '卧室', '书房'][+(p.x >= 4) + 2 * (p.y >= 2.7)])
  say(
    'detail',
    (s.frame?.load ? '携带物品' : '空载') +
      '　·　' +
      s.power.temp.toFixed(1) +
      ' °C　·　' +
      (s.power.on ? '充电中' : s.policy),
  )
  $('alarm').hidden = !s.alarm
  if (s.alarm) {
    if (last !== s.alarm.id && !s.alarm.ack) {
      last = s.alarm.id
      document.title = '【求助】小砾'
      navigator.vibrate?.([180, 100, 180])
    }
    say('reason', s.alarm.text)
    say(
      'guide',
      (s.alarm.held ? '请到场处理夹持物，再检查机械臂与履带。' : '请在本机检查故障记录与周围环境。') +
        '确认收到不会解除锁停。',
    )
    $('ack').disabled = s.alarm.ack
    say('ack', s.alarm.ack ? '已确认收到 · 仍保持锁停' : '确认已收到求助')
  }
  if (!s.alarm || s.alarm.ack) document.title = '小砾 · 随身监控'
  const logs = s.info?.diag?.slice(-4).reverse() || []
  $('history').replaceChildren(
    ...(logs.length ? logs : [{ code: '', text: '暂无诊断记录' }]).map((l) => {
      const el = document.createElement('p')
      el.textContent = l.code + '　' + l.text
      return el
    }),
  )
}
$('ack').onclick = async () => {
  $('ack').disabled = true
  try {
    const r = await fetch('/api37/ack', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: state.id, alarm: state.alarm.id }),
    })
    if (!r.ok) throw Error()
    await update()
  } catch {
    say('guide', '发送失败，请检查配对状态。')
  }
}
async function update() {
  try {
    const r = await fetch('/api37/status', { headers: auth, signal: AbortSignal.timeout(4000) })
    if (!r.ok) throw Error()
    draw(await r.json())
  } catch {
    say('link', '● 离线')
    say('phase', '连接已中断或配对过期，请在电脑重新扫码。')
    $('ack').disabled = true
  }
}
async function poll() {
  await update()
  setTimeout(poll, 1000)
}
poll()
