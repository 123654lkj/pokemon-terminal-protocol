@echo off
chcp 65001 > nul
title 🔍 UDP 广播监听工具

echo.
echo ╔════════════════════════════════════════════════════════╗
echo ║         🔍 UDP Broadcast Sniffer 广播监听工具          ║
echo ╚════════════════════════════════════════════════════════╝
echo.
echo 用法: broadcast-sniffer.bat [选项]
echo.
echo 选项:
echo   -p 端口号    监听特定端口 (默认: 所有端口)
echo   -f 字符串    过滤包含特定字符串的内容
echo   -j           以 JSON 格式输出
echo   -s           静默模式，只显示统计
echo.
echo 示例:
echo   broadcast-sniffer.bat              监听所有广播
echo   broadcast-sniffer.bat -p 12345     只监听端口 12345
echo   broadcast-sniffer.bat -f PTP       只显示包含 PTP 的包
echo.

:: 解析参数
set PORT=
set FILTER=
set JSON=
set SILENT=

:parse_args
if "%~1"=="" goto run
if "%~1"=="-p" (
    set PORT=-p %~2
    shift
    shift
    goto parse_args
)
if "%~1"=="-f" (
    set FILTER=-f %~2
    shift
    shift
    goto parse_args
)
if "%~1"=="-j" (
    set JSON=-j
    shift
    goto parse_args
)
if "%~1"=="-s" (
    set SILENT=-s
    shift
    goto parse_args
)
shift
goto parse_args

:run
echo 正在启动监听...
echo.

node "%~dp0broadcast-sniffer.js" %PORT% %FILTER% %JSON% %SILENT%

pause
