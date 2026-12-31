# 小砾 SIM 09 · 单电机台架

本分支从 `SIM09-M1-kit.zip` 恢复，保留当时随包发布的文件。提交日期是导入时间。完整开发源码、其他版本索引及测试说明见 [main](https://github.com/wangh0911/robot-lab/tree/main)。

## 启动

小砾 SIM 09　单电机台架
完整解压后先读 firmware/sim09/README.md 和 output/pdf/SIM09-M1.pdf。
StartDesk.cmd 需要 Python 3。默认软件演练，实板串口需桌面 Chrome 或 Edge。
烧录助手在 firmware/sim09/Flash.cmd。先按说明安装工具，断电隔离负载，备份开发板，首刷 INSPECT。
两份合并镜像任选其一，地址 0x0，不要同时写入。实体板尚未实测。

## 版本核对

原始压缩包 SHA-256 为 `4c9a1e97cd69ac86158bf8064059b37d160ef61e5ab7aab31b08dcbe64f7b198`。Git 分支另附本说明、忽略规则和换行保留规则。仅供软件验证，未放行制造。
