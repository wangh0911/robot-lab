# 小砾 SIM 31 · 开放词汇视觉

本分支从 `SIM31-XL650.zip` 恢复，保留当时随包发布的文件。提交日期是导入时间。完整开发源码、其他版本索引及测试说明见 [main](https://github.com/wangh0911/robot-lab/tree/main)。

## 启动

小砾 SIM 31 · 全屋视觉及双臂重载实验室 / 未放行制造
请先完整解压。需要 Python 3.10+，Windows 双击 Start31.cmd。无 WebGL 时选 Start31CPU.cmd。
其他平台运行 python -X utf8 Start31.py。仅本机服务。文本授权无需联网。
云端视觉为可选功能。用模型设置临时输入密钥，或将 vision.example.json 复制成 vision.local.json 后配置。详见 docs/SIM31/设计评审.md，选型与国内采购渠道见 docs/SIM25/评审.md。

## 版本核对

原始压缩包 SHA-256 为 `85c3f634da595ef3d8587cd2eb91204baa44165927304a624426b3a838c9c21f`。Git 分支另附本说明、忽略规则和换行保留规则。仅供软件验证，未放行制造。
