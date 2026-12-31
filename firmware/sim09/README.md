# 小砾 SIM 09　左侧单电机台架

[打开本机测试台](http://127.0.0.1:8765/bench09.html)　·　[装配与验收卡](../../output/pdf/SIM09-M1.pdf)　·　[完整镜像](dist)　·　[烧录助手](Flash.cmd)

本版面向 [ESP32-S3-DevKitC-1-N8R8 v1.1](https://docs.espressif.com/projects/esp-idf/en/v5.0/esp32s3/hw-reference/esp32s3/user-guide-devkitc-1.html) 的 UART0 桥接口，使用 8 MB Quad Flash 与 8 MB Octal PSRAM。只测左侧 M1、空载、带护罩、成人近旁监护。实板运行独立的开环短点动程序，不接收语音、三维车间、SIM 07 速度帧或网络控制。

**状态**　两种 Xtensa 固件已构建并检查镜像布局和校验值。浏览器验证使用模拟传感器与串口，没有连接实体开发板。引脚波形、转向、传感器校准、温升、制动和独立急停均须实测。

## 第一步　先不接硬件

项目内双击“启动实验室.cmd”，点页顶“单电机”。独立压缩包解压后可双击根目录的 StartDesk.cmd，需要 Python 3。使用 [桌面 Chrome 的 Web Serial](https://developer.chrome.com/docs/capabilities/serial) 连接实板，默认软件演练无需串口。

1. 等待“无电流校零”可用，校零后勾选“模拟 K1 吸合”。稳定后选正向 10%，点“授权一次”，在 5 秒内按住模拟按钮，观察转速和计数。最长 0.5 秒自动结束。
2. 注入“编码器断线”，再授权并按住。检测到无脉冲后锁止。松开按钮，断开模拟 K1，选回“无故障”，静止约半秒后清除锁止，再重新校零。可换过流、反向、心跳中断或触边断开复测。
3. 导出 CSV。最近 6,000 帧约 5 分钟，只保存在当前页面。连接和断开串口前先导出，切换来源会清空记录。SIM、INSPECT、MOTOR 分别表示软件、实板自检、实板点动。

## 第二步　只给主控供 USB 电，先刷自检版

| 版本 | 写入文件 | 工作范围 |
|---|---|---|
| INSPECT | [自检镜像](dist/XL09-INSPECT-S3-8MB-0x0.bin) | 默认构建目标。编译时移除 MCPWM 和 RUN 使能执行代码，保留计数、采样、开关与串口。不能在网页解锁成 MOTOR |
| MOTOR | [点动镜像](dist/XL09-MOTOR-S3-8MB-0x0.bin) | 需重新烧录。运行时还需 K1、两路触边、校零、页面授权、有效心跳和现场按钮 |

- 烧录**会覆盖原引导、分区表、NVS 和程序区**。只对允许覆盖、已备份、未启用安全启动或 Flash 加密的专用测试板操作。先彻底隔离动力，拔掉电机、外部 5 V 和可能反灌的信号线。使用数据线接标有 **UART** 的 USB-to-UART 端口。不要同时从 J1.21 或 3V3 反向供电。关闭浏览器串口和串口监视器。
- 这台电脑已在项目内配置独立工具环境。直接双击 Flash.cmd。输入实际 COM 名，版本提示处回车选 INSPECT。核对目标和覆盖范围，按提示输入版本与端口。助手先做主机校验、检查 S3 和 8 MB Flash，写入后调用 [verify_flash](https://docs.espressif.com/projects/esptool/en/release-v4/esp32s3/esptool/advanced-commands.html) 回读。芯片检测无法代替核对具体模块丝印。
- 另一台电脑可在解压目录以 Python 3.12 建立环境。用完关闭该终端即可。若不能进入下载模式，按[原厂说明](https://docs.espressif.com/projects/esp-idf/en/v5.0/esp32s3/hw-reference/esp32s3/user-guide-devkitc-1.html)操作 BOOT 和 RESET，确认驱动、USB 数据线和串口占用。

```powershell
python -m venv .toolchain/host
.\.toolchain\host\Scripts\python.exe -m pip install esptool==4.8.1 pyserial==3.5
.\.toolchain\host\Scripts\python.exe firmware/sim09/flash.py --check
.\firmware\sim09\Flash.cmd
```

若使用其他兼容工具，以上两个文件**任选其一**写入 0x0。每份包含引导、分区、OTA 初始数据和应用，偏移依次为 0x0、0x8000、0xE000、0x10000。不要把合并文件写到 0x10000。参见 [esptool v4 合并与写入](https://docs.espressif.com/projects/esptool/en/release-v4/esp32s3/esptool/basic-commands.html)。

## 第三步　搭建固定台架

以 [两页接线卡](../../web/mount09.html) 为准。先完成电气与机械复核，不能靠软件阈值决定线径、熔断、直流分断或安全等级。所有插拔在完全断电并确认残压已释放后进行。

| 准备 | 型号与数量 |
|---|---|
| 控制与驱动 | 上述主控 1 块、[MDD10A Rev 2.0](https://www.cytron.io/cytron/p-10amp-5v-30v-dc-motor-driver-2-channels) 1 块、[Pololu #4755](https://www.pololu.com/product/4755) 1 台、[ACS37042 #5454](https://www.pololu.com/product/5454) 1 块 |
| 信号 | [SN74LVC14AD](https://www.ti.com/product/SN74LVC14A)、[SN74LVC08AD](https://www.ti.com/lit/ds/symlink/sn74lvc08a.pdf) 各 1，SOIC-14 转接板、10 kΩ、4.7 kΩ、47 kΩ、10 nF、100 nF 按图备料 |
| 操作与联锁 | 弹簧复位双常开按钮 S1、两只常闭触边、独立锁止急停、手动复位控制器、带辅助触点的直流 K1、直流隔离与过流保护、允许回馈的限流台源、驱动侧独立制动吸收、编码器 5 V 电源 |
| 机械 | [37D 支架 #1084](https://www.pololu.com/product/1084/resources) 取一件、配套螺钉、绝缘安装板、支柱、轴罩、端子罩、夹具和应力释放件 |

**与 SIM 08 的差异**

1. GPIO17 原计划接头部 TX 通道，现改为 S1 第一组常开触点，外部上拉。第二组常开触点串入 GPIO39 → K1 NO2 → S1 → U2 允许输入，末端下拉。松手可直接撤去允许。右侧未用与门输入固定低。S1 不是认证急停器件。
2. USB 仅给主控供电，单独 5V-L 只供编码器。主控、驱动和转接板有共同信号参考地。先确认 PC、仪表、台源接地方式，不把动力电流引入 USB。禁止接头部、舵机和右电机。
3. MDD10A 本身没有反接保护且有测试键和再生制动。遮护测试键。K1 断开时上游台源无法吸收下游能量，驱动侧吸能和独立急停必须先核定。断电可能滑行，[解除急停不能自动复动](https://www.pilz.com/en-GB/support/faq/standards/articles/180045)。

## 第四步　验证输入，再验证输出

- INSPECT 上电后连接串口，检查页面显示实板与版本。裸板缺少传感器时部分读数无效，正常情况下不能授权。按卡接入无动力测试信号，逐项核对 K1、按钮、触边、编码器、母线和电流零点。分压后电流零点约 1.12 V。上游 11 V 对应 GPIO4 约 1.93 V。ADC 实施[片内校准](https://docs.espressif.com/projects/esp-idf/en/v4.4/esp32s3/api-reference/peripherals/adc.html)，仍须用仪表校准分压、零点和增益。
- 隔离负载后换刷 MOTOR，先断开电机，用逻辑分析仪检查门控、方向、16 kHz PWM 和复位默认低。无电机时点动会因没有脉冲而锁止，符合设计。先验证实体急停能实际分断和复位不启动，禁止短接联锁。异常时现场急停并完全隔离。
- 上述检查合格后，断电接左侧空载电机。复核防护与限流，K1 断开、S1 松开、两触边正常、轴静止、母线有效。校零后现场手动复位 K1，等稳定，选正向 10%，确认监护条件并授权一次，再按住 S1。松手或超时即结束。停稳后记录峰值、方向和滑行距离。若不转或反向，立即隔离并查接线与摩擦，禁止直接加大输出或带电换线。
- 软件停止键和 Esc 是撤销命令。通信可能失效，实际操作以现场急停为准。故障锁止后松手、断 K1、排故、等待稳定、清除锁止、重新校零和重新授权。若物理触点在按钮松开时抖动，快速禁止也可能要求复位。

## 参数、协议和边界

- 这是 **M1 开环短点动**，用于确认极性、计数、起步与电流。正反各 10%、15%、20% 三档上限。门控按住 30 ms 后开始，指令从 8% 逐渐上升。PCNT 四倍频按输出轴 6,533 计数/转，20 ms 换算转速。网页约 20 Hz 显示，记录峰值来自采样，没有捕获全部开关瞬态。
- 固件实验窗口为母线 9.5–12.0 V、静态零点 1060–1185 mV、稳定至少 400 ms。电流按节点相对零点的绝对差 × 1.47 ÷ 0.132 V/A 换算。1.5 A 软件超限锁止、160 ms 无脉冲、反向或异常速度检查仅用于本样件空载排障。它们不提供独立硬件限流。实际超限停机时延由采样、器件、机械惯性决定。
- 授权窗口 5 s，心跳超时 180 ms，点动上限 500 ms。硬件定时器约每 1 ms 复核 GPIO，前台租期 15 ms。它和 CPU 共电源与时钟，不能防止所有硬件故障。
- UART0 115200 8N1。遥测为 XL9、版本、8 位十六进制票号、毫秒、模式、故障、输入位、母线 mV、电流节点 mV、零点 mV、电流 mA、累计计数、20 ms 等效增量、带符号千分比、可校零、可授权、峰值 mA、目标千分比、坏帧数，逗号分隔后另加 CRC16/MODBUS 四位大写十六进制和 LF。状态与故障枚举见 [guard.h](src/guard.h)。命令只允许校零、清锁、一次授权、心跳和停止。详见 [串口实现](../../web/serial09.mjs)。CRC 与票号用于完整性和过期判断，不提供身份认证。
- 板级软件、页端命令、独立硬件联锁分层。网页没有模拟实板按钮的通道。仅在已验证的台架上运行，不得用于载人、移动底盘或无人运行。

## 从源码复现

本机使用 PlatformIO 6.1.18、espressif32 6.10.0、Arduino-ESP32 2.0.17、Xtensa ESP32-S3 GCC 8.4.0。项目根目录执行以下 PowerShell 命令。默认只构建 INSPECT，两版同时构建须显式列出环境。构建过程不会自动烧录。

```powershell
$env:PLATFORMIO_CORE_DIR = "$PWD\.toolchain\pio"
$python = ".\.toolchain\host\Scripts\python.exe"
& $python -m pip install platformio==6.1.18
& $python -m platformio run -d firmware/sim09 -e inspect -e motor
& $python firmware/sim09/pack.py
& $python firmware/sim09/flash.py --check
node --test tests/sim09.test.mjs
```

[guard.c](src/guard.c) 与 [实板入口](src/main.cpp) 分离。用 Zig 0.13.0 执行 `python firmware/sim09/build_sim.py --zig <zig路径>` 可重建离线演练的 WebAssembly。修改控制逻辑后需重建两种目标。
