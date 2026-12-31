# 小砾 SIM 33 · 家庭场景抓取

本分支从 `SIM33-XL650.zip` 恢复，保留当时随包发布的文件。提交日期是导入时间。完整开发源码、其他版本索引及测试说明见 [main](https://github.com/wangh0911/robot-lab/tree/main)。

## 启动

小砾 SIM 33 · 家庭取物实验室 / 未放行制造
请先完整解压。需要 Python 3.10+，Windows 双击 Start33.cmd。无 WebGL 时选 Start33CPU.cmd。
其他平台运行 python -X utf8 Start33.py。仅本机服务。文本授权无需联网。
云端视觉为可选功能。在互联网视觉模型与授权中临时输入密钥，或将 vision.example.json 复制成 vision.local.json 后配置。详见 docs/SIM33/设计评审.md，选型与国内采购渠道见 docs/SIM25/评审.md。

## 版本核对

原始压缩包 SHA-256 为 `8f5009fa3e7311824c7e8e2e928786732796d5289f4a4e665d7f922f520614b1`。Git 分支另附本说明、忽略规则和换行保留规则。仅供软件验证，未放行制造。
