# 小砾 SIM 24 · 耐久性验证

本分支从 `SIM24-XL650.zip` 恢复，保留当时随包发布的文件。提交日期是导入时间。完整开发源码、其他版本索引及测试说明见 [main](https://github.com/wangh0911/robot-lab/tree/main)。

## 启动

小砾 XL650   /   SIM 24   /   P3.1 + T9
仅供软件评审。未采购，未烧录，未放行接线或生产。

1　完整解压。Windows 双击 StartDesk.cmd，需要 Python 3.10 或更高版本。
2　显卡或浏览器不支持 WebGL 时请用 StartCPU.cmd。浏览器会自动打开本机页面。
3　点击“P3 整机”“抓取复测”和“T9 就地耗能”。再看“失电防坠”“量测复核”和“断电复位”。单击“视觉配送”进入虚拟房间。
　 “公差配组”可查看建议读数和关联量。“磨损维护”可比较量测误差与换件费用。
　 “国内采购”可查境内进口件和订单门槛。每个型号的交期和小额成交条件待核。
　 “回灌保护”可选三轮试验、器件与故障。“国内采购”可比较换型费用。安全、功能与性能优先，等效时选总成本较低者，不设总价上限。
4　保持控制台运行，结束时按 Ctrl+C。此启动器仅监听 127.0.0.1，不使用云端配置。
5　离线核验原始包可运行 python -X utf8 tools/sim24/verify.py。请在副本中复算与改价。

评审手册　docs/SIM24耐久性定型.md
图文报告　output/pdf/XL650-24-review.pdf
预算、称重与选配　outputs/01a2b2a3-9a89-7db1-8746-1b41fc095e0c/XL650-24.xlsx
进口件境内渠道　docs/SIM24/imports.csv
渠道规则　docs/SIM24/vendor-orders.csv
独立复演　python -X utf8 tools/sim24/recheck.py --short　需要 Node.js
P3 数字样机　docs/SIM24/BR/damper/tube/XL650-24D-P3.step
历史总装　docs/SIM24/XL650-24C.step
T6 试验目录　docs/SIM24/stable　含背面镜像定位图、试验用料和 310 组记录。替换差额另核。
T7 试验目录　docs/SIM24/triple　含 380 组记录和等效类。四路信号在 docs/SIM24/observer。
独立试验板 T4、T5、T6、T7 使用相同内部项目名。请分别查看，不得覆盖主表或用于制板。
三板项目　docs/SIM24/control、dist、power 中的 .kicad_pro
复查目录　docs/SIM24/manifest.csv
风险条件　docs/SIM24/risks.csv
P3.1 为当前模拟试配。T9 只用于仿真，未集成于实物主板。历史图纸、对照试验与旧版锁舌不能混用。

## 版本核对

原始压缩包 SHA-256 为 `d05c79527d86190a7a27ec7bb8766b5a3d9c6ee1d098c20bdfff30e9dc480b48`。Git 分支另附本说明、忽略规则和换行保留规则。仅供软件验证，未放行制造。
