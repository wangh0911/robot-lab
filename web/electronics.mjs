// Local instruments only. No device access or external connection.
export function electronics(robot, action, text, local) {
  const $ = (id) => document.getElementById(id)
  const card = $('controller')
  if (robot().motion) {
    card.innerHTML = `<div class="ctlHead"><h2>精准底盘</h2><span class="badge">SIM 12 · 纯软件</span>
      <a href="drive12.html">路线试验</a><a href="/">原控制模式</a><button id="dump12">导出导航 CSV</button></div>
      <div class="ctlLine" style="margin:10px 0"><select id="kind12" aria-label="精准动作"><option>前进</option><option>后退</option><option>左转</option><option>右转</option></select>
      <input id="amount12" aria-label="精准动作数值" style="width:78px" type="number" value="50" min="5" max="300" step="1"><span id="unit12">厘米</span>
      <button id="do12" class="primary">授权一次</button><button id="stop12">停车</button></div>
      <p id="motors12"></p><p id="err12"></p>
      <p>右侧衰减 12%，平移时右侧滑移 8%。点地图设目标后，勾选单次到点并授权到达。定位指标按当前场景最近 3 万个运动采样统计。</p>`
    const nav = $('arrive').parentElement
    nav.className = 'ctlLine'
    nav.style.marginBottom = '8px'
    card.insertBefore(nav, $('motors12'))
    const n = $('amount12')
    $('kind12').onchange = () => {
      const spin = $('kind12').selectedIndex >= 2
      n.min = spin ? 1 : 5
      n.max = spin ? 360 : 300
      n.value = spin ? 90 : 50
      text('unit12', spin ? '度' : '厘米')
    }
    $('do12').onclick = () => {
      if (n.value && n.reportValidity())
        local($('kind12').value + n.value + $('unit12').textContent)
    }
    $('stop12').onclick = () => local('停车')
    $('dump12').onclick = () => {
      const a = document.createElement('a')
      const lines = robot().motion.rows.map(
        (row) => 'SIM12,' + row.map((x) => x.toFixed(6)).join(','),
      )
      a.href = URL.createObjectURL(
        new Blob(
          [
            '\ufeff来源,时间s,真值X,真值Y,真值航向度,估计X,估计Y,估计航向度,定位误差mm,航向误差度,左rpm,右rpm,左PWM千分比,右PWM千分比,左计数,右计数,目标X,目标Y,碰撞数\r\n' +
              lines.join('\r\n'),
          ],
          { type: 'text/csv' },
        ),
      )
      a.download = 'SIM12-房间导航.csv'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1500)
    }
    return () => {
      const r = robot(),
        m = r.motion
      $('do12').disabled = !r.ready || !!r.run || !!r.mission
      $('dump12').disabled = !m.rows.length
      text(
        'motors12',
        '左 / 右转速　' +
          m.rpm.map((x) => x.toFixed(1)).join(' / ') +
          ' rpm　 ·　 PWM　' +
          m.pwm.map((x) => (x / 10).toFixed(1) + '%').join(' / '),
      )
      text(
        'err12',
        '定位误差　' +
          (1000 * Math.hypot(r.p.x - r.truth.x, r.p.y - r.truth.y)).toFixed(1) +
          ' mm　 ·　 RMS ' +
          (1000 * Math.sqrt(m.sum / (m.rows.length || 1))).toFixed(1) +
          ' mm　 ·　 峰值 ' +
          (1000 * m.peak).toFixed(1) +
          ' mm　 ·　 碰撞 ' +
          r.physics.collisions,
      )
    }
  }
  if (!robot().mcu) {
    card.innerHTML =
      '<div class="ctlHead"><h2>SIM 06 对照模式</h2><a href="?mcu=1" target="_blank">打开电控实验 ↗</a></div>'
    return () => {}
  }
  card.innerHTML = `
 <div class="ctlHead"><h2>电控实验</h2><span id="boardState" class="badge" role="status"></span><span class="ctlMeta">C 固件　50 Hz</span><button id="moreCtl" aria-controls="scopeBox"></button></div>
 <div class="ctlPath"><span id="linkChip">串口</span>→<span id="coreChip">单片机</span>→<span id="motorChip">双路驱动</span>←<span id="encChip">编码器</span></div>
 <div class="wheels">
 <div><span>履带</span><span>目标 m/s</span><span>测速 m/s</span><span>PWM</span><span>脉冲累计</span><span>电流 A</span></div>
 <div id="wheelL"><strong>左</strong><b></b><b></b><b></b><b></b><b></b></div>
 <div id="wheelR"><strong>右</strong><b></b><b></b><b></b><b></b><b></b></div>
 </div>
 <div class="ctlLine"><button id="motorTrial" class="primary">授权直行 1.2 秒</button><label><input type="checkbox" id="piLoop"> PI 速度闭环</label><label><input type="checkbox" id="weaken"> 右驱动衰减 25%</label></div>
 <div id="ctrlResult"></div>
 <div id="ctrlAlert" role="status" hidden></div>
 <div id="scopeBox" hidden>
  <div class="scope">
   <div><strong>右履带 · 最近 6 秒</strong><span><i></i>目标　<i></i>测速</span><button id="holdWave">冻结曲线</button></div>
   <canvas width="1300" height="190" id="tach" aria-label="右侧目标速度与编码器反馈曲线，单位米每秒"></canvas>
   <div><span id="sampleTime"></span><span id="scopeRange">±0.6 m/s</span></div>
  </div>
  <div class="ctlHead sub"><strong>故障注入</strong><button id="spoil">损坏一帧</button><button id="resetBoard">电控复位</button></div>
  <div class="ctlLine ctlSwitch"><label><input id="unplug" type="checkbox"> 断开串口</label><label><input id="noTicks" type="checkbox"> 左编码器失联</label><label><input id="stall" type="checkbox"> 右电机堵转</label></div>
  <p id="ctrlNote"></p>
  <div class="ctlHead sub"><strong>舵机输出 · μs</strong><span class="ctlMeta">8 通道</span></div>
  <div id="servos"></div>
  <div class="ctlHead sub"><strong>串口监视器</strong><button id="dumpBoard">导出电控 CSV</button></div>
  <div id="rxStats"></div><code id="packet"></code><div id="badPacket" hidden></div>
  <p>30 字节控制帧，每 20 ms 发送。有效帧间隔达到 100 ms 时锁止。故障开关仅作用于仿真，先取消故障，再点电控复位。恢复后需重新授权。</p>
 </div>`
  const pins = ['左臂', '左爪', '左升降', '右臂', '右爪', '右升降', '水平', '俯仰']
  const pinNodes = pins.map((name) => {
    const item = document.createElement('div')
    const b = document.createElement('b')
    const meter = document.createElement('i')
    item.append(name, b, meter)
    $('servos').append(item)
    return { b, meter }
  })
  const wheels = ['wheelL', 'wheelR'].map((id) => [...$(id).querySelectorAll('b')])
  let frozen = false,
    prev = null,
    lastFault,
    frameNo = -1
  function expand(open) {
    $('scopeBox').hidden = !open
    $('moreCtl').setAttribute('aria-expanded', String(open))
    text('moreCtl', open ? '收起仪表 ⌃' : '曲线与故障 ⌄')
    frameNo = -1
  }
  expand(new URLSearchParams(location.search).get('mcu') === '1')
  $('moreCtl').onclick = () => expand($('scopeBox').hidden)
  $('motorTrial').onclick = () => action(() => robot().hw.trial(robot()))
  const bindings = {
    piLoop: 'loop',
    weaken: 'loss',
    unplug: 'link',
    noTicks: 'freeze',
    stall: 'jam',
  }
  for (const [id, key] of Object.entries(bindings)) {
    $(id).onchange = () =>
      action(() => {
        const r = robot(),
          b = r.mcu
        if ((key === 'loop' || key === 'loss') && (r.run || r.mission || r.jobs.busy))
          return r.log('请先停车并结束任务')
        b[key] = id === 'unplug' ? !$(id).checked : $(id).checked
        b.event = $(id).parentElement.innerText.trim() + ($(id).checked ? ' · 已开启' : ' · 已关闭')
        return r.log(b.event)
      })
  }
  $('spoil').onclick = () =>
    action(() => {
      robot().mcu.corrupt = true
      return robot().log('下一帧注入单字节错误')
    })
  $('resetBoard').onclick = () => action(() => robot().mcu.reset(robot()))
  $('holdWave').onclick = () => {
    frozen = !frozen
    text('holdWave', frozen ? '继续绘制' : '冻结曲线')
  }
  $('dumpBoard').onclick = () => {
    const uri = URL.createObjectURL(
      new Blob([robot().mcu.csv()], { type: 'text/csv;charset=utf-8' }),
    )
    const a = document.createElement('a')
    a.href = uri
    a.download = 'xiaoli-ctl-' + Date.now() + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(uri), 2000)
  }
  function chart(data) {
    const c = $('tach').getContext('2d'),
      w = c.canvas.width,
      h = c.canvas.height
    c.clearRect(0, 0, w, h)
    for (let i = 0; i <= 12; i++) {
      c.fillStyle = '#244957'
      c.fillRect((w * i) / 12, 0, 1, h)
      if (i < 5) {
        c.fillStyle = i === 2 ? '#65828b' : '#244957'
        c.fillRect(0, 3 + ((h - 6) * i) / 4, w, 1)
      }
    }
    const first = Math.max(0, data.length - 301)
    for (const k of [6, 8]) {
      c.lineWidth = 4
      c.setLineDash(k === 6 ? [13, 9] : [])
      c.strokeStyle = k === 6 ? '#ffbd75' : '#5af0cf'
      c.beginPath()
      for (let i = first; i < data.length; i++) {
        const y = h / 2 - (data[i][k] * (h - 6)) / 1.2
        c.lineTo(w - 3 - ((data.length - 1 - i) * (w - 6)) / 300, y)
      }
      c.stroke()
    }
    const latest = data.at(-1)
    text(
      'sampleTime',
      latest ? '仿真 ' + latest[0].toFixed(2) + ' s　·　帧 #' + latest[1] : '等待采样',
    )
  }
  return (r) => {
    const b = r.mcu
    if (prev !== b) {
      frozen = false
      frameNo = -1
      prev = b
      lastFault = 0
      text('holdWave', '冻结曲线')
    }
    const busy = !!(r.run || r.mission || r.jobs.busy)
    for (const [id, key] of Object.entries(bindings)) {
      $(id).checked = id === 'unplug' ? !b[key] : b[key]
      if (key === 'loop' || key === 'loss') $(id).disabled = busy
    }
    $('motorTrial').disabled =
      !r.ready ||
      busy ||
      r.arms.some((a) => a.item !== 'none' || a.target !== a.angle || a.open !== a.gap)
    $('spoil').disabled = !b.link || b.corrupt
    $('resetBoard').disabled = !b.faultBits || !b.link || b.jam || b.freeze || !!b.age
    if (b.faultBits !== lastFault) {
      lastFault = b.faultBits
      if (lastFault) expand(true)
    }
    $('ctrlAlert').hidden = !b.faultBits
    text('ctrlAlert', b.fault + ' · 驱动已锁止。取消故障开关，再点电控复位。')
    const name = !r.ready ? r.status : b.active ? (b.loop ? '闭环运行' : '开环运行') : '待命'
    text('boardState', name)
    card.classList.toggle('tripped', !r.ready)
    const trial = r.hw.trials[0]
    text(
      'ctrlResult',
      trial
        ? '最近直行　' +
            trial.name +
            '　·　' +
            trial.travel.toFixed(1) +
            ' cm　·　偏航 ' +
            trial.yaw.toFixed(1) +
            '°' +
            (trial.seconds < 1.199 ? '　已中断' : '')
        : '勾选右驱动衰减，分别关闭和开启闭环，从同一起点比较偏航。',
    )
    for (const [id, failed] of [
      ['linkChip', !b.link],
      ['encChip', b.freeze],
      ['motorChip', b.jam],
      ['coreChip', !!b.faultBits],
    ])
      $(id).classList.toggle('bad', failed)
    for (let i = 0; i < 2; i++) {
      const data = [
        b.ref[i].toFixed(3),
        b.speed[i].toFixed(3),
        (b.pwm[i] / 10).toFixed(1) + '%',
        b.counts[i] + '',
        (b.current[i] / 1000).toFixed(2),
      ]
      wheels[i].forEach((el, k) => {
        if (el.textContent !== data[k]) el.textContent = data[k]
      })
    }
    if ($('scopeBox').hidden) return
    if (!frozen && b.dirty !== frameNo) {
      chart(b.trace)
      frameNo = b.dirty
    }
    pinNodes.forEach(({ b: label, meter }, i) => {
      const s = b.pulses[i] + ''
      if (label.textContent !== s) {
        label.textContent = s
        meter.style.width = (b.pulses[i] - 500) / 20 + '%'
      }
    })
    text('ctrlNote', b.event)
    text(
      'rxStats',
      '有效 ' +
        b.received +
        '　拒收 ' +
        b.rejected +
        '　丢失 ' +
        b.missing +
        '　帧龄 ' +
        b.age +
        ' ms',
    )
    text('packet', b.hex())
    $('badPacket').hidden = !b.bad
    if (b.bad) text('badPacket', '最近拒收　' + b.bad)
  }
}
