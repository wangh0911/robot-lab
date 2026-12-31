# 小砾 SIM 34 · 全屋连续取送

本分支从 `SIM34-XL650.zip` 恢复，保留当时随包发布的文件。提交日期是导入时间。完整开发源码、其他版本索引及测试说明见 [main](https://github.com/wangh0911/robot-lab/tree/main)。

## 启动

小砾 SIM 34 · 全屋连续取送 / 未放行制造
请先完整解压。需要 Python 3.10+，Windows 双击 Start34.cmd。无 WebGL 时选 Start34CPU.cmd。
其他平台运行 python -X utf8 Start34.py。仅本机服务。文本授权无需联网。
云端视觉为可选功能。在互联网视觉模型与授权中临时输入密钥，或将 vision.example.json 复制成 vision.local.json 后配置。详见 docs/SIM34/设计评审.md，选型与国内采购渠道见 docs/SIM25/评审.md。

## 版本核对

原始压缩包 SHA-256 为 `a5c77141fc0d2abf0c281004b1a5e3522e8a0ca5f7bb86bf7eeb47b565174b9f`。Git 分支另附本说明、忽略规则和换行保留规则。仅供软件验证，未放行制造。
