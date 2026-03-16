@echo off
:: PTP Agent 无窗口启动器
:: 使用 VBS 脚本启动，完全不显示命令窗口

cd /d "%~dp0"

:: 使用 VBS 无窗口启动
cscript //nologo "%~dp0ptp-agent-silent.vbs"