# 小砾 SIM 10 · 闭环调速

本分支从 `SIM10-M1-kit.zip` 恢复，保留当时随包发布的文件。提交日期是导入时间。完整开发源码、其他版本索引及测试说明见 [main](https://github.com/wangh0911/robot-lab/tree/main)。

## 启动

小砾 SIM 10　单电机台架
完整解压后先读 firmware/sim10/README.md 和 output/pdf/SIM09-M1.pdf。
StartDesk.cmd 需要 Python 3。默认软件演练，实板串口需桌面 Chrome 或 Edge。
烧录助手在 firmware/sim10/Flash.cmd。先按说明安装工具，断电隔离负载，备份开发板，首刷 INSPECT。
两份合并镜像任选其一，地址 0x0，不要同时写入。实体板尚未实测。

## 版本核对

原始压缩包 SHA-256 为 `47923058a08c2dde605d813a383b6d84a5c36ef31000de82ac4ce329dea24138`。Git 分支另附本说明、忽略规则和换行保留规则。仅供软件验证，未放行制造。
