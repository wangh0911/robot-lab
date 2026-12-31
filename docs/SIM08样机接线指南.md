# 小砾 SIM 08　样机接线与台架验证　Rev A

[打开接线台](http://127.0.0.1:8765/wiring.html)　·　[样机三维台架](http://127.0.0.1:8765/?board=1&mcu=1)　·　[供电与信号图](SIM08供电与信号图.svg)　·　[接线表](SIM08接线表.csv)　·　[分批采购表](SIM08采购清单.csv)　·　[主控引脚头文件](../firmware/board08.h)

**适用范围为固定、架空、带轴罩的单路台架。** 主控、驱动、信号线和供电拓扑已选定。手臂负载、整车重量、原地转向阻力、线长、工作环境、续航和真实峰值尚无实测值。电池包容量与 BMS 额定值、急停控制器、接触器、制动吸收、线径及熔断值保留待核。图纸属于功能设计。完成保护设计与独立复核前，只做软件实验及无动力检查。

## 先在浏览器走一遍

1. 双击 **启动实验室.cmd**，点页顶 **接线台**。左侧的主控按天线朝上展示。点 ENC_LA 看左编码器黄线、转换芯片脚号与主控排针。点 **分批采购** 查阶段。导出始终包含完整清单。**系统图** 可单独横向打印。
2. 点 **进入三维台架**。确认 K1 断开，电控仍收帧，运动授权不可用。吸合 K1 后点 **授权直行 1.2 秒**。中途断开 K1，观察 PWM 清零。再吸合，确认底盘不自行续跑。
3. 点 **杯盒示例**，重新吸合 K1，再说「小砾，把杯子送到一号点」或点模拟口令。试试中途断开 K1、重新吸合并明确授权继续。Esc 急停要先解除锁定。重建场景会重新断开 K1。
4. [普通实验室](http://127.0.0.1:8765/) 保留 SIM 07 的 2,048 计数以便复现旧实验。台架模式才会使用 6,533 计数和 K1 状态机。两种模式的电流仍由软件估算，断电后的制动与持物也沿用仿真假设。实物断电可能滑行、松爪或坠臂。

![供电与信号设计](sim08-diagram.png)

## 1　第一笔购置与取舍

| 部件 | 选定方案 | 理由与限制 |
|---|---|---|
| 控制 A | [Espressif ESP32-S3-DevKitC-1-N8R8 v1.1](https://docs.espressif.com/projects/esp-idf/en/v5.0/esp32s3/hw-reference/esp32s3/user-guide-devkitc-1.html) | 8 MB Flash、8 MB PSRAM。PCNT 测速，MCPWM 双路独立驱动，ADC1 采样，两个串口分别给雷达和头部。先买这一块 |
| 头部 B | [Seeed XIAO ESP32S3 Sense](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) | 自带摄像头与麦克风，承担离线命令、Wi-Fi、拍照和云交互。不同批次相机可能不同。首轮台架可不买 |
| 双路驱动 | [Cytron MDD10A Rev 2.0](https://www.cytron.io/cytron/p-10amp-5v-30v-dc-motor-driver-2-channels) | 一块驱动两台有刷直流电机。输入 5–30 V，标称每路连续 10 A，接受 3.3 V PWM/DIR。选符号幅值控制，先用 16 kHz。无反接保护，有再生制动和板载测试键 |
| 单路样件 | [Pololu #4755](https://www.pololu.com/product/4755) | 37D、12 V、102.08∶1，空载约 100 rpm，外推堵转 5.5 A。四倍频后输出轴约 6,533 计数/转。先买一只 |
| 电流 | [Pololu #5454](https://www.pololu.com/product/5454) | 每侧一个 ACS37042 010B3，3.3 V、±10 A。单路台架先买一块，不能用 5 V 版照抄 |

选标准模块是为了让引脚和参数有公开依据。未核验国内实时库存与售价。若改买国产 37 mm 带编码器减速电机，先让商家给出输出轴额定转矩、减速比、额定与堵转电流、编码器供电与输出型式、A 相每圈脉冲及对应轴。只有规格与实测都吻合才可用同一参数。线色仅适用于表中原件。

**为什么先买一只。** 按软件有效半径 65 mm、直驱、0.28 m/s 算，主动轮需要约 41.1 rpm，每个 20 ms 采样约 89.6 个计数。空载速度有余量，牵引与转向能力还要测。满电 12.6 V 高于电机标称 12 V，台架先限制到电机规格以内。实车需核对允许端电压、脉冲电压和温升，不能仅凭平均占空比放行。驱动板 10 A 也不能当作电机允许电流。[电机厂商](https://www.pololu.com/product/4755)建议有刷电机一般运行电流不超过堵转电流的四分之一，本例约 1.38 A，仅作初筛。SIM 07 的 2.5 A 软件阈值不能代替实物保护。

## 2　电源和急停

- 电源基线为带 BMS 的成品 3S 锂离子包，按每节标称 3.7 V、满充 4.2 V 的型号设计。使用与该包匹配的原配充电器，充电时隔离运动负载。具体充放电边界按电池文件确认。[充电器与电池配套提示](https://www.cpsc.gov/s3fs-public/CPSC-Letter-to-STPs-2849-and-2272-February-10-2023.pdf#page=8)
- 保护板规定的放电正端先接近源主保险 F0，再经直流总隔离 S0、防反接配电。按[直流过流保护原则](https://www.bluesea.com/support/articles/Installation/98/Water_Ingress_Protection_Ratings)，各个变细的正极支路在分支起点保护。按降额后最小导线与连接器载流量、启动时间电流曲线、最高直流电压和预期短路电流核定保险丝与分断能力。BMS 不能替代支路保护。
- FL 供 [D24V50F5](https://www.pololu.com/product/2851)，输出 5V-L 供逻辑、头部、功放、编码器及雷达。主控从 J1.21 输入 5 V，J1.22 回地。USB 调试必须隔离外部供电与反灌路径。FC 独立供急停控制回路。S0 接通时，即使 K1 断开，这两支仍可能有电。
- FK 经 K1 主触点后分成 FM 和 FS。FM 接驱动器 POWER 正负端，FS 接 [D24V90F5](https://www.pololu.com/product/2866)，5V-S 直接分组供舵机。两路降压标称约 5 A 和 9 A，实际能力取决于输入、散热与温升。八只舵机同时动作的电源尚未定型。**两路 5 V 正极不并联**，回流分别接保护板放电负端配电星点。动力电流不经过开发板、面包板、杜邦线或舵机控制板。
- 急停用机械锁止常闭触点、独立手动复位控制回路和直流接触器 K1。控制器需监控复位和反馈，核对 K1 在最低母线电压下的吸合、释放、直流分断及线圈抑制。必要时配独立稳压、冗余接触器和镜像反馈。NO1/NO2 是功能代号，信号用辅助干接点须满足微小负载要求。普通辅助触点不担任安全反馈。[解除急停只恢复启动条件](https://www.pilz.com/en-GB/support/faq/standards/articles/180045)。
- [MDD10A 的制动会回馈](https://www.cytron.io/tutorial/motor-driver-power-supply-regenerative-stall-current)。K1 分断、BMS 拒充或防反接器件阻断时，电池可能无法吸收能量。驱动端要有经核算的就地储能和独立制动钳位或耗能通道。核对制动能量、峰值功率、重复频率与母线波形。普通单向台源或仅加电容都不能作为验证结论。先解决手臂自锁、防坠和夹物释放风险，再决定急停顺序及停机方式。
- 接线台默认示例取母线 11.1 V、每路电机母线输入 1.2 A、逻辑与舵机分别 2 A 和 4 A、降压效率 85%，估算约 5.58 A、61.9 W，另计控制电源。霍尔板测的是电机绕组电流，PWM 下不能当成电池支路平均值。续航按实测平均整机功率乘时间并除以可用能量比例估算。

## 3　按端子查线

[完整 47 项接线表](SIM08接线表.csv) 与 [C 引脚定义](../firmware/board08.h) 由同一份数据生成。J1.16 指 J1 第 16 针，对应 GPIO10。主控排针顺序依据[原厂 v1.1 表](https://docs.espressif.com/projects/esp-idf/en/v5.0/esp32s3/hw-reference/esp32s3/user-guide-devkitc-1.html)，换板必须重查。预留启动配置脚、原生 USB、UART0、RGB LED 和八线存储相关引脚。GPIO39–42 已用，禁止同时接外部 JTAG。烧录和调试先切断并隔离动力。

| 功能 | 主控 GPIO | 连接要点 |
|---|---|---|
| 左右驱动 | 5/6、7/15，39 为 RUN | 经 [U2 SN74LVC08A](https://www.ti.com/lit/ds/symlink/sn74lvc08a.pdf) 四路与门分别到 PWM1/DIR1、PWM2/DIR2。每个 B 输入接同一允许运行线，RUN 经过 K1 辅助 NO2，断开默认低。实体急停另切动力。封护板载测试键 |
| 左右编码器 | 10/11、12/13 | 蓝接 5V-L、绿接地、黄 A 白 B 都过 [U1 SN74LVC14A](https://www.ti.com/product/SN74LVC14A) 后入主控。U1 供 3.3 V，输入可耐 5.5 V。双相信号同时反相，方向仍需架空核验 |
| 双电流与电压 | 1、2、4 | 各桥 A 经对应 IP+、IP− 串到红线，黑线回同桥 B。桥 B 不接地。VOUT 上阻 4.7 kΩ、下阻 10 kΩ，母线上阻 47 kΩ、下阻 10 kΩ，各节点对地 10 nF。用 [ADC 校准](https://docs.espressif.com/projects/esp-idf/en/latest/esp32s3/api-reference/peripherals/adc_calibration.html)和实测零点，电流约为（节点电压 × 1.47 − 零流传感器电压）÷ 0.132，单位 A。母线约为 ADC 电压 × 5.7，12.6 V 对应约 2.21 V。验证电源时序、瞬态及断电反灌 |
| 联锁 | 14、21、47 | K1 辅助 NO1 反馈、前后常闭触边。触边断开或线断应禁止运动。预留实物输入，尚未实现 ESP-IDF 驱动 |
| 360° 激光 | 16 | [LD19 四针版](https://www.waveshare.com/wiki/DTOF_LIDAR_LD19) 的 1 TX 到 RX2，2 PWM 悬空，3 GND，4 供 5V-L。230400 8N1，单向 |
| 前后短距与 IMU | 8/9 | I²C0，3.3 V。[LSM6DSOX](https://learn.adafruit.com/lsm6dsox-and-ism330dhc-6-dof-imu/arduino) 默认 0x6A。[TCA9548A](https://learn.adafruit.com/adafruit-tca9548a-1-to-8-i2c-multiplexer-breakout/pinouts) A0 拉高设 0x71，分别选通 0 或 1，访问两块同址 [VL53L1X](https://www.pololu.com/product/3415)。逐段核对上拉和上升时间。前后测距不覆盖悬崖盲区 |
| 八路舵机 | 41/42、40 | 独立 I²C1。[Adafruit PCA9685](https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts) 逻辑 3.3 V，0x40，V+ 留空。原板 OE 默认下拉，需移除板载下拉并外加上拉，验证复位时输出禁止。若不改板，换用已验证默认禁止的接口。仅选兼容 5 V 动力及 3.3 V 信号的舵机 |
| 头部 | 17 TX、18 RX | 交叉到 XIAO D5 RX、D4 TX，头部 UART1 重映射，115200 8N1。板间短线共地。D0/D1/D3 到 [MAX98357A](https://learn.adafruit.com/adafruit-max98357-i2s-class-d-mono-amp/pinouts) 的 BCLK/LRC/DIN。扬声器仅跨接两输出端 |

主控 A 应只接受经过校验、带时限的离线命令枚举。头部外部通信和 SIM 07 的内部速度帧分开。相机拍摄、语音和云请求均不应直接写 PWM。头部单目相机缺少仿真 RGB-D 的深度信息，实机抓取还需外参、距离来源与视野标定。

## 4　首轮验收与代码范围

1. 断开电池和外部负载，核对板号、极性、端子、线束通断和地回路。单独上逻辑电，测三路 ADC、上拉、U1 输出，观察上电、复位和烧录时 U2 与 OE 状态。
2. 先不接电机，用指示负载验证急停、触点反馈、复位不重启、通信失联与故障锁止。测量接触器释放和残压。防护与回馈方案未确认时止步于此。
3. 经复核后在固定支架上只接左电机，使用合适的限流与吸能台源。测输出轴一转计数、方向、空载电流、低速稳定性、温升与停机距离。不要用手捏轴试堵转。验证合格后再复制右侧并测最坏转向工况。
4. 验证工具从项目根目录运行。用 `node tools/board08.mjs` 检查引脚及导出物，用 `node tests/board08.mjs` 测界面。启动服务后运行 `node tests/vision.mjs --slam --bench`，附加 `--cpu` 验证软件渲染。用 `python tools/verify-arm.py --bench` 在已装可选依赖的环境中检查控制算法重放。

目前运行的是 WebAssembly 控制程序和虚拟物理模型。ARM 重放仅校验可移植 C 算法，ESP32-S3 使用 Xtensa 架构。单路固件与 GPIO17、按钮和 USB 供电变更见 [SIM 09 指南](../firmware/sim09/README.md)。仍无实测电气波形、认证安全回路或可直接下单生产的 PCB。
