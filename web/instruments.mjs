import { profiles, torqueLimit } from './hardware.mjs'
export function instruments(getRobot, action, text) {
  const $ = (id) => document.getElementById(id)
  const card = $('rig')
  card.innerHTML = `
  <div class="rigTop"><h2>硬件实验</h2><span id="rigMode" class="badge"></span>
    <button id="rigMore" aria-expanded="false" aria-controls="rigDetails">参数与曲线 ⌄</button></div>
  <div class="rigMetrics">
    <div>剩余电量<b id="soc"></b><div class="charge"><i id="socBar"></i></div></div>
    <div>整机功率<b id="power"></b><small id="elec"></small></div>
    <div>履带空转量<b id="lostMotion"></b><small id="travel"></small></div>
    <div>肩部最大力矩<b id="torque"></b><small id="grams"></small></div>
  </div>
  <div id="rigWarn" role="status" hidden></div>
  <div id="rigBar"><div id="profiles"></div><button id="shortRun" class="primary">授权前进 1.2 秒</button></div>
  <div id="trials" hidden>
   <div class="trialRow"><span>最近前进</span><span>接地 cm</span><span>空转 cm</span><span>偏航 °</span><span>耗电 mWh</span></div>
   <div id="trialBody"></div>
  </div>
  <div id="rigDetails" hidden>
    <p id="rigAdvice"></p>
    <div class="rigGraph">
     <div>整机功率 · 近 30 秒 <span id="energy"></span></div>
     <canvas id="wattTrace" height="144" width="1200" aria-label="最近三十秒的功率变化，单位瓦"></canvas>
     <div><span id="peak"></span><span id="voltage"></span></div>
    </div>
    <div class="rigRead"><span id="odometer"></span><span id="rms"></span><span id="armsLoad"></span></div>
    <div id="rigInputs"></div>
    <div class="rigBtns"><button id="applyRig">应用参数</button><label><input id="showDrift" type="checkbox" checked>地图标出纯里程位置</label><button id="csvRig">导出 CSV</button></div>
    <div class="rigBtns risk"><button id="lowPower">模拟低电停车</button><button id="newPack">模拟换电</button><button id="removeMass">卸下配重</button></div>
    <p>停车后切换预设或应用参数会清零本段计量。重置场景保留硬件参数和电量。里程与定位误差均相对仿真真值，粉色虚线标出里程偏移。测距扰动仅用于激光建图。</p>
    <p>假设电池 60 Wh，电量 ≤ 5% 停车。肩部限值 1.25 N·m。配重作用于每件货物和试块。全部数值仅供软件实验。</p>
  </div>`
  const presets = Object.entries(profiles)
  for (const [key, val] of presets) {
    const b = document.createElement('button')
    b.id = 'rig-' + key
    b.textContent = val.name
    b.onclick = () => action(() => getRobot().hw.configure(getRobot(), val))
    $('profiles').append(b)
  }
  const fields = [
    ['left', '左履带滑移', 35, '%'],
    ['right', '右履带滑移', 35, '%'],
    ['noise', '雷达附加扰动', 20, ' mm'],
    ['extra', '每件配重', 300, ' g'],
  ]
  for (const [key, label, max, unit] of fields) {
    const box = document.createElement('label')
    box.innerHTML =
      label +
      '<output id="v-' +
      key +
      '"></output><input id="hw-' +
      key +
      '" type="range" min="0" max="' +
      max +
      '" step="' +
      (key === 'extra' ? 5 : 1) +
      '">'
    $('rigInputs').append(box)
    $('hw-' + key).oninput = () => text('v-' + key, $('hw-' + key).value + unit)
  }
  let prev, alert, stamp, lastTrial
  function expand(open) {
    $('rigDetails').hidden = !open
    $('rigMore').setAttribute('aria-expanded', String(open))
    text('rigMore', open ? '收起参数 ⌃' : '参数与曲线 ⌄')
    stamp = null
  }
  expand(new URLSearchParams(location.search).get('hardware') === '1')
  $('rigMore').onclick = () => expand($('rigDetails').hidden)
  $('applyRig').onclick = () =>
    action(() =>
      getRobot().hw.configure(
        getRobot(),
        Object.fromEntries(fields.map(([k]) => [k, +$('hw-' + k).value])),
      ),
    )
  $('shortRun').onclick = () => action(() => getRobot().hw.trial(getRobot()))
  $('lowPower').onclick = () => action(() => getRobot().hw.battery(getRobot(), false))
  $('newPack').onclick = () => action(() => getRobot().hw.battery(getRobot(), true))
  $('removeMass').onclick = () => action(() => getRobot().hw.unload(getRobot()))
  $('csvRig').onclick = () => {
    const url = URL.createObjectURL(
      new Blob([getRobot().hw.csv()], { type: 'text/csv;charset=utf-8' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'xiaoli-sim06-' + Date.now() + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
  function graph(hw) {
    const el = $('wattTrace'),
      ctx = el.getContext('2d'),
      w = el.width,
      h = el.height
    const data = hw.rows.slice(-151)
    ctx.clearRect(0, 0, w, h)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#34515d'
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 5 + i * 33)
      ctx.lineTo(w, 5 + i * 33)
      ctx.stroke()
    }
    ctx.strokeStyle = '#59e5c3'
    ctx.lineWidth = 4
    ctx.lineJoin = 'round'
    ctx.beginPath()
    const end = data.at(-1)?.[0] || 0
    let x, y
    for (const row of data) {
      x = w * (1 - (end - row[0]) / 30) - 5
      y = 137 - (row[7] * 132) / 60
      ctx.lineTo(x, y)
    }
    ctx.stroke()
    if (data.length) {
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const cm = (v) => (v == null ? '—' : v.toFixed(1) + ' cm')
  return (r) => {
    const h = r.hw,
      c = h.config
    if (lastTrial !== h.trials[0]) {
      lastTrial = h.trials[0]
      $('trials').hidden = !lastTrial
      $('trialBody').replaceChildren(
        ...h.trials.map((t) => {
          const row = document.createElement('div')
          row.className = 'trialRow'
          row.title = t.name + ' · ' + t.speed.toFixed(2) + ' m/s · ' + t.seconds.toFixed(2) + ' s'
          for (const value of [
            t.name + (t.seconds < 1.199 ? ' (中断)' : ''),
            t.travel.toFixed(1),
            t.spin.toFixed(1),
            t.yaw.toFixed(1),
            t.energy.toFixed(2),
          ]) {
            const el = document.createElement('span')
            el.textContent = value
            row.append(el)
          }
          return row
        }),
      )
    }
    $('speed').disabled = !!h.start
    if (prev !== c) {
      prev = c
      stamp = null
      for (const [k] of fields) {
        const el = $('hw-' + k)
        el.value = c[k]
        el.oninput()
      }
      for (const [key, val] of presets)
        $('rig-' + key).setAttribute('aria-pressed', String(val.name === c.name))
    }
    const moving = !!(
      r.run ||
      r.mission ||
      r.arms.some((a) => a.open !== a.gap || a.target !== a.angle || a.slide !== a.extension)
    )
    const busy = moving || !!r.jobs.busy || r.arms.some((a) => a.item === 'held')
    for (const b of [...$('profiles').children, $('applyRig')]) b.disabled = busy
    $('shortRun').disabled = busy || !r.ready || r.arms.some((a) => a.item !== 'none')
    $('removeMass').disabled = !h.trip
    $('newPack').disabled = moving
    $('lowPower').disabled = h.low
    $('showDrift').disabled = !r.slam
    r.showDrift = $('showDrift').checked && (c.left + c.right > 0 || !$('rigDetails').hidden)
    const warn = [
      h.trip ? '负载超限，已停止抬升。请卸下配重。' : '',
      h.low ? '低电保护，已停车。请模拟换电。' : '',
    ].join('')
    if (warn !== alert) {
      alert = warn
      if (warn) expand(true)
      $('rigWarn').hidden = !warn
      text('rigWarn', warn + (r.jobs.paused ? '恢复后点「继续配送」。' : ''))
    }
    text('rigMode', h.fault || c.name)
    card.classList.toggle('rigFault', !!warn)
    text('soc', h.soc.toFixed(2) + '%')
    $('socBar').style.width = h.soc.toFixed(1) + '%'
    text('power', h.watts.toFixed(1) + ' W')
    text('elec', h.amps.toFixed(2) + ' A')
    text('lostMotion', cm((h.belt - h.ground) * 100))
    text('travel', '接地 ' + h.ground.toFixed(2) + ' m')
    const max = Math.max(...h.strain)
    text('torque', max.toFixed(2) + ' N·m')
    text('grams', '夹持 ' + Math.round(h.mass[0] + h.mass[1]) + ' g')
    $('torque').classList.toggle('hot', max > torqueLimit)
    if ($('rigDetails').hidden) return
    text(
      'rigAdvice',
      c.extra >= 200
        ? '试试杯盒示例，发出送杯口令。观察夹爪接触后能否抬起。'
        : '先授权前进，再重置场景、切换地面并重复测试。保留最近四次结果。偏航负值表示向右偏。',
    )
    text('energy', '本段 ' + h.wh.toFixed(4) + ' Wh')
    text('peak', '本段峰值 ' + h.peak.toFixed(1) + ' W')
    text('voltage', h.volts.toFixed(2) + ' V　·　纵轴 0–60 W')
    text('odometer', '纯里程误差 ' + cm(h.odomError) + '　定位误差 ' + cm(h.error))
    text(
      'rms',
      '测距均方根误差 ' + (r.slam && r.sensor && !r.slam.lost ? h.rms.toFixed(1) + ' mm' : '—'),
    )
    text('armsLoad', '左肩 ' + h.strain[0].toFixed(2) + '　右肩 ' + h.strain[1].toFixed(2) + ' N·m')
    if (stamp !== h.rows.at(-1)) {
      stamp = h.rows.at(-1)
      graph(h)
    }
  }
}
