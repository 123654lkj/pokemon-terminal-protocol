# PTP 系统托盘安装脚本
# 创建桌面快捷方式和开机自启

$WshShell = New-Object -ComObject WScript.Shell
$Desktop = [System.Environment]::GetFolderPath("Desktop")
$Startup = [System.Environment]::GetFolderPath("Startup")
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  PTP 系统托盘安装程序" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# 创建桌面快捷方式
$DesktopShortcut = Join-Path $Desktop "PTP 客户端托盘.lnk"
$WshShortcut = $WshShell.CreateShortcut($DesktopShortcut)
$WshShortcut.TargetPath = Join-Path $ScriptDir "ptp-tray.bat"
$WshShortcut.WorkingDirectory = $ScriptDir
$WshShortcut.Description = "PTP 客户端服务管理托盘"
$WshShortcut.Save()

Write-Host "✅ 已创建桌面快捷方式: $DesktopShortcut" -ForegroundColor Green

# 创建开机自启快捷方式
$StartupShortcut = Join-Path $Startup "PTP 客户端托盘.lnk"
$WshShortcut = $WshShell.CreateShortcut($StartupShortcut)
$WshShortcut.TargetPath = Join-Path $ScriptDir "ptp-tray.bat"
$WshShortcut.WorkingDirectory = $ScriptDir
$WshShortcut.Description = "PTP 客户端服务管理托盘"
$WshShortcut.Save()

Write-Host "✅ 已添加开机自启: $StartupShortcut" -ForegroundColor Green

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  安装完成！" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 使用方法:" -ForegroundColor Yellow
Write-Host "   1. 双击桌面上的 'PTP 客户端托盘' 启动" -ForegroundColor White
Write-Host "   2. 右键托盘图标管理服务" -ForegroundColor White
Write-Host "   3. 开机自动启动托盘" -ForegroundColor White
Write-Host ""
Write-Host "按任意键退出..." -ForegroundColor Gray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")