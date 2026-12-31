// Functional wiring drawing, independent of the chosen contactor terminal numbering.
export function drawing() {
  const ink = '#153647',
    blue = '#136188',
    green = '#007569',
    amber = '#9b520b',
    red = '#a53831'
  const a = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1340 920" width="1340" height="920" font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif" role="img" aria-label="SIM 08 直流配电与信号接线功能图"><rect width="1340" height="920" fill="#fff"/>',
  ]
  function label(x, y, t, color = ink, size = 16, bold = false) {
    a.push(
      '<text x="' +
        x +
        '" y="' +
        y +
        '" fill="' +
        color +
        '" font-size="' +
        size +
        '" font-weight="' +
        (bold ? '700' : '400') +
        '">' +
        t +
        '</text>',
    )
  }
  function box(x, y, w, t, n, c = ink) {
    a.push(
      '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="' +
        w +
        '" height="64" rx="8" fill="' +
        c +
        '" fill-opacity=".055" stroke="' +
        c +
        '" stroke-width="1.5"/>',
    )
    label(x + 13, y + 26, t, c, 18, true)
    label(x + 13, y + 49, n, ink, 15)
  }
  function wire(d, c = ink, dash = false) {
    a.push(
      '<path fill="none" stroke="' +
        c +
        '" stroke-width="2.5" ' +
        (dash ? 'stroke-dasharray="7 4"' : '') +
        ' d="' +
        d +
        '"/>',
    )
  }
  function arrow(x, y, x2, c = ink) {
    const dx = x < x2 ? -8 : 8
    wire('M' + x + ' ' + y + ' H' + x2, c)
    wire('M' + (x2 + dx) + ' ' + (y - 5) + ' L' + x2 + ' ' + y + ' l' + dx + ' 5', c)
  }
  label(36, 47, '小砾　/　直流配电与信号接线', ink, 29, true)
  label(994, 43, 'SIM 08　　REV A　　功能设计图', green, 19, true)
  label(36, 80, '01　电源分配　｜　正极分路，负极独立回星点。虚线表示联锁控制。', blue, 18, true)
  box(36, 115, 195, '成品电池包 · 3S', '保护板放电口 P+ / P−')
  box(270, 115, 213, 'F0 → S0 → 防反接', '近源熔断 · 直流隔离')
  arrow(231, 147, 270)
  wire('M483 147 H515 V333 H549')
  wire('M515 147 V128')
  arrow(515, 128, 555, green)
  box(555, 96, 275, 'FL → D24V50F5', '5V-L　逻辑电源', green)
  arrow(830, 128, 881, green)
  box(
    881,
    96,
    417,
    '主控 5V、头部、功放、雷达、编码器',
    '开发板 3V3 仅供逻辑，核对稳压器余量',
    green,
  )
  arrow(515, 220, 555, red)
  box(555, 188, 275, 'FC → 独立急停控制器', '匹配控制电源 · 监控手动复位', red)
  wire('M692 252 V301', red, true)
  box(555, 301, 275, 'FK → K1 常开直流主触点', '下游电机与舵机一起失电', amber)
  arrow(515, 333, 555)
  wire('M830 333 H854 V306 M854 333 V391', amber)
  arrow(854, 306, 881, amber)
  arrow(854, 391, 881, amber)
  box(
    881,
    274,
    417,
    'FM → MDD10A POWER → 两路有刷电机',
    '原电池电压 · 驱动侧需可独立吸收制动能量',
    amber,
  )
  box(881, 359, 417, 'FS → D24V90F5 → 5V-S → 舵机配电', '输出再分组保护，V+ 不经 PCA 板分配', amber)
  box(
    881,
    188,
    417,
    '锁止式急停 NC、复位按钮、反馈回路',
    '按所选安全器件图纸落实，禁止 GPIO 替代',
    red,
  )
  arrow(881, 220, 830, red)
  label(36, 226, '星形回流　/　P−', blue, 18, true)
  label(36, 258, '驱动、两路降压、控制电源分别回配电负端。')
  label(36, 286, '信号地共参考，动力回流不得经过开发板。')
  label(36, 374, '5V-L 与 5V-S 正极禁止并接。', red, 18, true)
  label(36, 405, 'F = 直流过流保护　　S = 隔离开关　　K = 接触器')
  wire('M36 451 H1298', '#d6e4e9')
  label(36, 488, '02　信号流向　｜　GPIO 编号仅指主控 A，排针位置见配套接线表。', blue, 18, true)
  const rows = [
    [
      '#4755 黄 / 白 → U1',
      '5 V → 3.3 V，A/B 同反相',
      '10 / 11 / 12 / 13',
      '5 / 6 / 7 / 15',
      'U2 门控 → PWM1 / DIR1 / PWM2 / DIR2',
      'GPIO39 RUN 经过 K1 辅助 NO2，默认低',
    ],
    [
      '#5454 左右电流、母线电压',
      '三路各自分压，校准 ADC',
      '1 / 2 / 4',
      '41 / 42 / 40',
      'PCA9685　SDA / SCL / OE',
      'I²C1 · 0x40，OE 默认高，CH0 至 CH7',
    ],
    [
      'LD19 TX、前后触边 NC',
      'UART2 接收，触边断线禁止运动',
      '16 / 21 / 47',
      '8 / 9',
      'LSM6DSOX + TCA9548A → 双 VL53L1X',
      'I²C0 · 0x6A、0x71，0x29 分别在通道 0 和 1',
    ],
    [
      'K1 辅助 NO1',
      '干接点反馈，10 kΩ 下拉',
      '14',
      '17 TX / 18 RX',
      'XIAO ESP32S3 Sense · D5 RX / D4 TX',
      'UART1 · 3.3 V，115200 8N1，双向共地',
    ],
  ]
  rows.forEach(([t, n, left, right, rt, rn], i) => {
    const y = 511 + i * 79
    box(36, y, 336, t, n, blue)
    arrow(372, y + 32, 410, blue)
    box(410, y, 344, 'ESP32-S3　·　主控 A', '入 ' + left + '　│　' + right, ink)
    arrow(754, y + 32, 801, green)
    if (i >= 2) arrow(801, y + 32, 754, green)
    box(801, y, 497, rt, rn, green)
  })
  label(
    36,
    857,
    '动力端　M1A / M2A → 对应电流板 IP+ → IP− → 电机红，电机黑回同路 B。两路 B 均不得接地。',
    ink,
    17,
    true,
  )
  label(
    36,
    893,
    '本图省略具体线径、端子号和保护额定值。实测回馈、分断与防坠并完成独立复核前，保持动力断开。',
    red,
    16,
    true,
  )
  return a.join('') + '</svg>'
}
