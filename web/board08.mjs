// SIM 08 • wiring schedule. Columns are in connector order, from the antenna end.
export const headers = [
  ['3V3', '3V3', 'RST', 4, 5, 6, 7, 15, 16, 17, 18, 8, 3, 46, 9, 10, 11, 12, 13, 14, '5V', 'GND'],
  ['GND', 43, 44, 1, 2, 42, 41, 40, 39, 38, 37, 36, 35, 0, 45, 48, 47, 21, 20, 19, 'GND', 'GND'],
]
export const pinName = (g) => {
  for (const [i, pins] of headers.entries()) {
    const n = pins.indexOf(g)
    if (n >= 0) return 'J' + (i ? 3 : 1) + '.' + (n + 1)
  }
  throw Error('未引出 GPIO' + g)
}
export const groups = ['驱动', '编码器', '电流', '联锁', '测距', '舵机', '头部', '供电']
// Group, GPIO, firmware name, path, electrical note
export const pins = [
  [0, 5, 'PWM_L', 'U2 1→3 → PWM1', 'MCPWM · 左，16 kHz'],
  [0, 6, 'DIR_L', 'U2 4→6 → DIR1', '左向，零速后换向'],
  [0, 7, 'PWM_R', 'U2 9→8 → PWM2', 'MCPWM · 右，16 kHz'],
  [0, 15, 'DIR_R', 'U2 12→11 → DIR2', '右向，镜像装配单独标定'],
  [0, 39, 'RUN', 'K1 辅助 NO2 → U2 2/5/10/13', '3.3 V 允许信号，触点两端各 10 kΩ 下拉'],
  [1, 10, 'ENC_LA', '左黄 A → U1 1→2', 'PCNT 0 · 四倍频'],
  [1, 11, 'ENC_LB', '左白 B → U1 3→4', 'U1 供 3.3 V，双相同反相'],
  [1, 12, 'ENC_RA', '右黄 A → U1 5→6', 'PCNT 1 · 四倍频'],
  [1, 13, 'ENC_RB', '右白 B → U1 9→8', '严禁 5 V 直接进 GPIO'],
  [2, 1, 'I_L', '左 #5454 VOUT → 分压', 'ADC1_CH0 · 4.7 kΩ / 10 kΩ'],
  [2, 2, 'I_R', '右 #5454 VOUT → 分压', 'ADC1_CH1 · 4.7 kΩ / 10 kΩ'],
  [2, 4, 'VBAT', '受保护逻辑分支输入 → 分压', 'ADC1_CH3 · 47 kΩ / 10 kΩ'],
  [3, 14, 'K1_FB', '3V3 → K1 辅助 NO1 → 输入', '10 kΩ 下拉，低电平禁止运动'],
  [3, 21, 'BUMPER_F', '前触边 NC → GND', '外接 10 kΩ 上拉，断线即停'],
  [3, 47, 'BUMPER_R', '后触边 NC → GND', '外接 10 kΩ 上拉，断线即停'],
  [4, 16, 'LIDAR_RX', 'LD19 插座 1 TX → RX', 'UART2 · 230400 8N1，单向'],
  [4, 8, 'SENSE_SDA', 'IMU SDA + TCA9548A SDA', 'I²C0 · 3.3 V，先用 100 kHz'],
  [4, 9, 'SENSE_SCL', 'IMU SCL + TCA9548A SCL', '短线并联，核算总上拉'],
  [5, 41, 'SERVO_SDA', 'PCA9685 SDA', 'I²C1 · 0x40，3.3 V'],
  [5, 42, 'SERVO_SCL', 'PCA9685 SCL', 'I²C1 · 100 kHz 起测'],
  [5, 40, 'SERVO_OE', 'PCA9685 OE', '高电平禁用，移除板载下拉后加 10 kΩ 上拉'],
  [6, 17, 'HEAD_TX', '主控 TX → XIAO D5 / GPIO6 RX', 'UART1 · 115200 8N1'],
  [6, 18, 'HEAD_RX', '主控 RX ← XIAO D4 / GPIO5 TX', '3.3 V TTL，共地。头部重映射 UART1'],
]
export const paths = [
  [0, 'M1A / M1B', 'M1A → 左 IP+ → IP− → 左电机红，黑回 M1B', 'B 为桥臂输出，不能接地'],
  [0, 'M2A / M2B', 'M2A → 右 IP+ → IP− → 右电机红，黑回 M2B', '初次架空校正两侧正方向'],
  [
    0,
    'U2',
    'SN74LVC08A · 14 接 3V3，7 接地',
    '四路 A 各 10 kΩ 下拉，B 共接 RUN 经 NO2，100 nF 去耦',
  ],
  [0, '逻辑 GND', 'MDD10A GND ↔ 主控 GND', 'PWM、DIR 旁带信号地，封护驱动板测试键'],
  [1, '编码器电源', '左右蓝 → 5V-L，绿 → GND', '#4755 线色专用，黄白必须经 U1'],
  [1, 'U1', 'SN74LVC14A · 14 接 3V3，7 接地', '100 nF 去耦，11、13 输入接地，10、12 输出悬空'],
  [2, '左右 #5454', 'VDD → 3V3，GND → 信号地', 'IP+ 到 IP− 串在电机线上，不能并在电源上'],
  [2, '分压接法', '源 → 上阻 → ADC 节点 → 下阻 → GND', '1% 电阻，节点对地 10 nF，先测量再接主控'],
  [
    3,
    '急停链',
    '锁止式急停 NC → 独立手动复位控制 → K1 线圈',
    '功能关系。控制电源、双通道和反馈端子按选定模块图纸落实',
  ],
  [3, 'K1 主触点', '常开触点串在动力正母线，逻辑支路旁路', '复位不重启，先落实防坠与制动能量吸收'],
  [4, 'LD19', '2 PWM 悬空，3 GND，4 接 5V-L', '按插座编号，默认内部调速，勿按线色猜'],
  [4, '感知总线', 'LSM6DSOX 0x6A，TCA9548A A0 接 3V3，A1/A2 低 → 0x71', '两板 VIN 均 3V3，共地'],
  [
    4,
    '前 / 后 ToF',
    'SD0/SC0 → 前 SDA/SCL，SD1/SC1 → 后 SDA/SCL',
    '两块 #3415 VIN 3V3，均 0x29。写 01 或 02 单选，XSHUT 不接',
  ],
  [
    5,
    '逻辑 / 动力',
    'PCA9685 VCC → 3V3，GND 共地，V+ 留空',
    '舵机红黑走 5V-S 独立配电，仅信号接 PWM 排针',
  ],
  [5, 'CH0–CH3', '左肩 / 左爪 / 左升降 / 右肩', '50 Hz 起测，先确认接受 3.3 V 信号和 5 V 动力'],
  [5, 'CH4–CH7', '右爪 / 右升降 / 水平 / 俯仰', '未标定时保持禁用，确认失电防坠和防倒灌'],
  [
    6,
    'XIAO Sense',
    '5V-L 经专用 USB-C 供电线，GND 共地',
    '使用配套摄像头及数字麦克风，D4/D5 不再作 I²C',
  ],
  [
    6,
    'MAX98357A',
    'XIAO D0 → BCLK，D1 → LRC，D3 → DIN',
    'VIN 接 5V-L，GND 共地，扬声器仅接 SPK+ / SPK−',
  ],
  [
    7,
    'P0 · 主电源',
    '成品 3S 带 BMS → F0 → 直流总隔离 S0 → 防反接配电',
    '回馈路径必须验证。电池负极经保护板规定放电负端回星点',
  ],
  [7, 'P1 · 逻辑', '配电 → FL → D24V50F5 → 5V-L → J1.21', 'J1.22 回地。外部 5 V 与 USB 供电互斥'],
  [
    7,
    'P2 · 电机',
    '配电 → FK → K1 → FM → MDD10A POWER +',
    'POWER − 单独回星点，驱动侧预留本地回馈钳位',
  ],
  [
    7,
    'P3 · 舵机',
    'K1 后 → FS → D24V90F5 → 5V-S → 分组保护',
    '5V-S 与 5V-L 正极不可并联，负极共参考',
  ],
  [
    7,
    'P4 · 信号',
    '主控 J1.1 3V3 → U1/U2、传感板、PCA 逻辑',
    '先核算开发板稳压余量，J3.21/22 信号地',
  ],
  [
    7,
    'P5 · 控制',
    '配电 → FC → 急停控制电源 → 复位控制器及线圈',
    '按额定输入匹配稳压，不能用 GPIO 直接驱动线圈',
  ],
]
export const bom = [
  ['P1', '主控 A', 'ESP32-S3-DevKitC-1-N8R8 v1.1', '1', '先用 USB 单板，核对 44 针排布'],
  ['P1', '双路有刷驱动', 'Cytron MDD10A Rev 2.0', '1', '一次买双路，先只装左电机'],
  [
    'P1',
    '编码减速电机',
    'Pololu #4755 · 37D 12 V 102.08:1',
    '1',
    '台架样件，6 mm D 轴。未验证整车扭矩',
  ],
  ['P1', '电流采样', 'Pololu #5454 · ACS37042 010B3', '1', '±10 A，3.3 V 版，先标零'],
  ['P1', '电平转换与门控', 'SN74LVC14AD + SN74LVC08AD', '各 1', 'SOIC-14 转接，两片各配 100 nF'],
  ['P1', '电阻与分压', '10 kΩ、4.7 kΩ、47 kΩ、10 nF', '1 组', '按接线表备料，分压电阻 1%'],
  [
    'P1',
    '台架保护',
    '可吸收回馈的限流电源、急停、复位模块、K1、熔断配电',
    '1 套',
    '按实际额定值选型后才接电机，配轴罩和固定支架',
  ],
  [
    'P2',
    '双履带补件',
    '同批 #4755、#5454，前后 NC 触边',
    '1+1+2',
    '左侧验证后镜像，测原地转向阻力',
  ],
  ['P2', '逻辑降压', 'Pololu D24V50F5 #2851', '1', '5V-L，按温升降额'],
  [
    'P3',
    '舵机控制',
    'Adafruit PCA9685 #815 + D24V90F5 #2866',
    '各 1',
    '5V-S，先单通道空载。按实测峰值决定分组',
  ],
  ['P4', '360° 雷达', 'LDROBOT LD19 · 四针 UART 版', '1', '5 V，TX 为 3.3 V 逻辑'],
  ['P4', '前后测距', 'Pololu VL53L1X #3415 + TCA9548A', '2+1', '3.3 V 逻辑，前后分通道'],
  ['P4', '惯导', 'Adafruit LSM6DSOX #4438', '1', '六轴，避开震源'],
  ['P5', '头部 B', 'Seeed XIAO ESP32S3 Sense', '1', '含相机及麦克风，收货核对传感器型号'],
  ['P5', '语音输出', 'MAX98357A 模块 + 匹配扬声器', '1 套', 'I²S，差分输出'],
  [
    'P6',
    '整机能源',
    '成品 3S 锂离子电池包、BMS、原配充电器',
    '待定',
    '容量、充放电电流、回馈、保护和线径核定后采购',
  ],
]
export const wires = [
  ...pins.map(([group, g, name, path, detail]) => [
    groups[group],
    pinName(g) + ' · GPIO' + g,
    name,
    path,
    detail,
  ]),
  ...paths.map(([group, name, path, detail]) => [groups[group], '外部', name, path, detail]),
]
export const lists = [
  [['分组', '主控端', '信号 / 端子', '连接路径', '检查点'], ...wires],
  [['阶段', '部件', '型号 / 搜索词', '数量', '采购条件'], ...bom],
]
export const csv = (rows) =>
  '\ufeff' +
  rows
    .map((r) => r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\r\n') +
  '\r\n'
export function budget(v, logic, servo, motor, eff) {
  if (
    ![v, logic, servo, motor, eff].every(Number.isFinite) ||
    v < 9 ||
    v > 12.6 ||
    Math.min(logic, servo, motor) < 0 ||
    eff <= 0 ||
    eff > 100
  )
    return null
  const total = 2 * motor + (5 * (logic + servo)) / ((v * eff) / 100)
  return {
    total,
    watts: total * v,
    adc: v / 5.7,
    rpm: (60 * 0.28) / (2 * Math.PI * 0.065),
    edges: (6533 * 0.28 * 0.02) / (2 * Math.PI * 0.065),
  }
}
