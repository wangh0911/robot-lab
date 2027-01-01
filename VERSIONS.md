# 小砾版本索引

## SIM 39

[sim/39](https://github.com/wangh0911/robot-lab/tree/sim/39) 从 `v38.0.0` 创建。[v39.0.0](https://github.com/wangh0911/robot-lab/tree/v39.0.0) 为家庭感知与自主决策软件仿真稳定版。[使用与验证](docs/SIM39/设计评审.md) · [平台评估](docs/SIM39/平台评估.md)

```sh
git fetch origin --tags
git switch sim/39
npm ci
node Start39.mjs
```

进入 [SIM 39](http://127.0.0.1:8802/lab39.html)。模拟状态与 SIM 38 分库存储，默认仅监听本机。

## SIM 38

[sim/38](https://github.com/wangh0911/robot-lab/tree/sim/38) 从 `v37.0.0` 创建。[v38.0.0](https://github.com/wangh0911/robot-lab/tree/v38.0.0) 为家庭服务软件仿真稳定版。[实验指南、结果与限制](docs/SIM38/设计评审.md)

```sh
git fetch origin --tags
git switch sim/38
npm ci
node Start38.mjs
```

打开 [SIM 38](http://127.0.0.1:8800/lab38.html)。首次打开为待授权状态，断点与地图使用单独的本地数据库。

## SIM 37

[sim/37](https://github.com/wangh0911/robot-lab/tree/sim/37) 从 `v36.0.0` 创建。使用 [v37.0.0](https://github.com/wangh0911/robot-lab/tree/v37.0.0) 核对家庭长期运行软件稳定版。[操作指南与故障试验](docs/SIM37/设计评审.md)

```sh
git fetch origin --tags
git switch sim/37
npm ci
node Start37.mjs
```

需要 Node.js 24。默认本机端口 8798，断点保存在 `state/sim37.sqlite`。切换版本前请先停止服务，保留断点。SIM 36 的页面和启动脚本仍可独立使用。

## SIM 36

[sim/36](https://github.com/wangh0911/robot-lab/tree/sim/36) 从 `v35.0.0` 创建。使用 [v36.0.0](https://github.com/wangh0911/robot-lab/tree/v36.0.0) 核对自主充电软件稳定版。[设计、试验及复现](docs/SIM36/设计评审.md)

```sh
git fetch origin --tags
git switch sim/36
python -X utf8 Start36.py
```

SIM 35 与 SIM 36 的房间、记忆和回放各自保存。切换分支前请先退出实验室服务并保存本地改动。

## SIM 35

[sim/35](https://github.com/wangh0911/robot-lab/tree/sim/35) 从完整开发分支直接开发，保留 34 和早期源码。稳定版标签为 `v35.0.0`。本分支不是从离线包重建的历史快照。[设计评审和复现](docs/SIM35/设计评审.md)

```sh
git fetch origin --tags
git switch sim/35
python -X utf8 Start35.py
```

使用 `git switch --detach v35.0.0` 核对稳定版本。首次运行建议保留默认的本地模式。

## SIM 09 至 34 的切换与运行

`main` 保存当前完整开发版，包括仿真、单片机源码、机械和电气资料、测试及工具。09 至 34 的各 `sim/NN` 分支保留对应离线包内容，另附 README 和 Git 规则。部分离线包仅含该阶段的功能。SIM 01 到 08 缺少独立版本包，相关文件随开发版保留。

首次克隆后可以直接切换。已有工作目录请先检查 `git status` 并保存本地修改。

```sh
git clone https://github.com/wangh0911/robot-lab.git
cd robot-lab
git switch sim/33
python -X utf8 Start33.py
```

停止服务后执行 `git switch main` 回到开发版。要同时查看多个版本，可在开发版根目录执行以下命令，新目录不会覆盖当前文件。

```sh
git fetch origin --tags
git worktree add --detach ../xiaoli-stable v34.0.0
cd ../xiaoli-stable
python -X utf8 Start34.py --cpu
```

## 版本与验证

- `v34.0.0` 标记 SIM 34 软件仿真发行快照。版本号以 SIM 代次为准，独立于 npm 包版本。软件通过测试不代表硬件实测或制造放行。
- 单独检查 SIM 34 可运行 `node --test tests/lab34.test.mjs`。开发版完整 Node 回归命令（PowerShell）为 `node --test (Get-ChildItem tests/*.test.mjs).FullName`。
- 迭代开发在 `main` 进行。发布时建立相应的 `sim/NN` 分支，复测通过后创建带说明的标签。修复版使用新的补丁号，不移动已发布标签。
- 09 至 34 的 Git 提交记录按版本顺序从离线包重建，提交时间表示导入时间。开发版在 34 的基础上补回完整代码、历史文档和脚本。压缩包中的专用启动文件请在对应发行分支查看。
- 原始 ZIP、外部语音模型、工具链、临时文件、运行状态及本地密钥不随仓库发布。需要前一代 ZIP 输入的重新打包脚本须另备原始包。下表哈希仅对应原始 ZIP，GitHub 自动下载的 ZIP 封装不同。

## 原始包清单

分支 | 内容 | 来源 | 文件数 | SHA-256 核对 | 原包 SHA-256
---|---|---|---:|---|---
[sim/09](https://github.com/wangh0911/robot-lab/tree/sim/09) | 单电机台架 | `SIM09-M1-kit.zip` | 26 | 导入时计算 | `4c9a1e97cd69ac86158bf8064059b37d160ef61e5ab7aab31b08dcbe64f7b198`
[sim/10](https://github.com/wangh0911/robot-lab/tree/sim/10) | 闭环调速 | `SIM10-M1-kit.zip` | 30 | 导入时计算 | `47923058a08c2dde605d813a383b6d84a5c36ef31000de82ac4ce329dea24138`
[sim/11](https://github.com/wangh0911/robot-lab/tree/sim/11) | 双履带协同 | `SIM11-Tracks.zip` | 28 | 导入时计算 | `b43fc0a0aaf281f6096f948f8b6335545c37e01261e24f24f9c9f1b152c65d24`
[sim/12](https://github.com/wangh0911/robot-lab/tree/sim/12) | 精准运动 | `SIM12-Motion.zip` | 59 | 导入时计算 | `dcfa98feda1e028c801f12efd57f7e1997b4de927587a2f0006d270f1659d479`
[sim/13](https://github.com/wangh0911/robot-lab/tree/sim/13) | 全屋导航 | `SIM13-Home.zip` | 68 | 导入时计算 | `a4003530f58e7bd3251b9877fad413ac7365a44225d775cf57356a96dc02127d`
[sim/14](https://github.com/wangh0911/robot-lab/tree/sim/14) | 跨房取送 | `SIM14-Courier.zip` | 81 | 导入时计算 | `68138d2114d1a507f6407eab0b5bf4354d739fde30378200fd5af22cd690d101`
[sim/15](https://github.com/wangh0911/robot-lab/tree/sim/15) | 数字样机 | `SIM15-XL650.zip` | 112 | 导入时计算 | `f7cfcf0e69a3e72236e64a677d2355f50abdc7865abc00edaeb0e6caa43d7ef4`
[sim/16](https://github.com/wangh0911/robot-lab/tree/sim/16) | 底盘性能 | `SIM16-Performance.zip` | 135 | 导入时计算 | `83b2294ca7bb6e352038a18e07fe1cf26eb0fe8ff5e83d2bac05b5b95c44d6c9`
[sim/17](https://github.com/wangh0911/robot-lab/tree/sim/17) | B版装配 | `SIM17-XL650-B.zip` | 176 | 导入时计算 | `3deb0aef94d91cff66998561bc08208f531a43b276740939adad49264967c38e`
[sim/18](https://github.com/wangh0911/robot-lab/tree/sim/18) | 轻量化验证 | `SIM18-XL650-Validation.zip` | 231 | 导入时计算 | `2cddcdd10fa5818290f3b5df59ba6f9720c29823c32c58b818b6b73267e31988`
[sim/19](https://github.com/wangh0911/robot-lab/tree/sim/19) | 零件工程设计 | `SIM19-XL650-Engineering.zip` | 378 | 导入时计算 | `dabf9db478397817565c89b65d5351918f9d4c36247a74e11f823f9f54ce1679`
[sim/20](https://github.com/wangh0911/robot-lab/tree/sim/20) | 可制造性评审 | `SIM20-XL650-DFM.zip` | 485 | 导入时计算 | `aa90277032bb196e9cc79ea166d3c9982b675c7c081bd8b0edcd030e1af05364`
[sim/21](https://github.com/wangh0911/robot-lab/tree/sim/21) | 国产化与成本 | `SIM21-XL650.zip` | 678 | 导入时计算 | `8fff4b7252b52206a12f1d6b3e643cf5e01d526bd926f6027b9fb08d5909dd7f`
[sim/22](https://github.com/wangh0911/robot-lab/tree/sim/22) | 可靠性测试 | `SIM22-XL650.zip` | 873 | 导入时计算 | `13866705b6650b8cb798123c40f802517c4550f7d40d6a2e068d658e56a3fdbc`
[sim/23](https://github.com/wangh0911/robot-lab/tree/sim/23) | 制造前评审 | `SIM23-XL650.zip` | 1113 | 导入时计算 | `bd58d07de5656cddbe3e8442c8c2c3204f083f3e8122e785cd03210a41bfff7b`
[sim/24](https://github.com/wangh0911/robot-lab/tree/sim/24) | 耐久性验证 | `SIM24-XL650.zip` | 4502 | 已对照随包文件 | `d05c79527d86190a7a27ec7bb8766b5a3d9c6ee1d098c20bdfff30e9dc480b48`
[sim/25](https://github.com/wangh0911/robot-lab/tree/sim/25) | 性能优先选型 | `SIM25-XL650.zip` | 4554 | 已对照随包文件 | `f995557a583bbc8f00fa370842d7a74e3c736cd30915a367bf0f781aff1b5718`
[sim/26](https://github.com/wangh0911/robot-lab/tree/sim/26) | 工程塑料方案 | `SIM26-XL650.zip` | 4603 | 已对照随包文件 | `ea669c48a523f72130eddde716fd9e4e6676b69b53f6691d0f4398d836db5455`
[sim/27](https://github.com/wangh0911/robot-lab/tree/sim/27) | 混合结构 | `SIM27-XL650.zip` | 4728 | 已对照随包文件 | `9689320da1b0a95ba417e9dd3240c9adab9ae47ada092bfe0198ffc31036b3ce`
[sim/28](https://github.com/wangh0911/robot-lab/tree/sim/28) | 砾光设计室 | `SIM28-XL650.zip` | 4806 | 已对照随包文件 | `82b45c5556d3e39cf8f563acee0893e1826035dad40cb014c60bc29d0b79e858`
[sim/29](https://github.com/wangh0911/robot-lab/tree/sim/29) | 越障试验 | `SIM29-XL650.zip` | 4861 | 已对照随包文件 | `65b56d8f82f8da7243dad0bfbdea449a6bcf791d25a872a911b9a6e3d0a7592d`
[sim/30](https://github.com/wangh0911/robot-lab/tree/sim/30) | 柔性抓取 | `SIM30-XL650.zip` | 4908 | 已对照随包文件 | `1a82cbbd02dde53ff964c5aebb5e1608d80ffd83b897f0b75a2abc5f1c237142`
[sim/31](https://github.com/wangh0911/robot-lab/tree/sim/31) | 开放词汇视觉 | `SIM31-XL650.zip` | 4945 | 已对照随包文件 | `85c3f634da595ef3d8587cd2eb91204baa44165927304a624426b3a838c9c21f`
[sim/32](https://github.com/wangh0911/robot-lab/tree/sim/32) | 陌生物品测量 | `SIM32-XL650.zip` | 5003 | 已对照随包文件 | `391e16bc1330b4dfdb6f60468720ad020d73d681af9c91149f35c461b319dd09`
[sim/33](https://github.com/wangh0911/robot-lab/tree/sim/33) | 家庭场景抓取 | `SIM33-XL650.zip` | 5053 | 已对照随包文件 | `8f5009fa3e7311824c7e8e2e928786732796d5289f4a4e665d7f922f520614b1`
[sim/34](https://github.com/wangh0911/robot-lab/tree/sim/34) | 全屋连续取送 | `SIM34-XL650.zip` | 5095 | 已对照随包文件 | `a5c77141fc0d2abf0c281004b1a5e3522e8a0ca5f7bb86bf7eeb47b565174b9f`
