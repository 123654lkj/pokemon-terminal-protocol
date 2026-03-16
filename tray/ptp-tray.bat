@echo off
:: PTP 系统托盘启动器
:: 以管理员权限运行 PowerShell 脚本

cd /d "%~dp0"

:: 检查是否有管理员权限
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo 正在请求管理员权限...
    powershell -Command "Start-Process powershell -ArgumentList '-ExecutionPolicy Bypass -File \"%~dp0ptp-tray.ps1\"' -Verb RunAs"
) else (
    powershell -ExecutionPolicy Bypass -File "%~dp0ptp-tray.ps1"
)