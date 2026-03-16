# PTP 系统托盘卸载脚本

$WshShell = New-Object -ComObject WScript.Shell
$Desktop = [System.Environment]::GetFolderPath("Desktop")
$Startup = [System.Environment]::GetFolderPath("Startup")

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  PTP 系统托盘卸载程序" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

# 删除桌面快捷方式
$DesktopShortcut = Join-Path $Desktop "PTP 客户端托盘.lnk"
if (Test-Path $DesktopShortcut) {
    Remove-Item $DesktopShortcut -Force
    Write-Host "✅ 已删除桌面快捷方式" -ForegroundColor Green
}

# 删除开机自启快捷方式
$StartupShortcut = Join-Path $Startup "PTP 客户端托盘.lnk"
if (Test-Path $StartupShortcut) {
    Remove-Item $StartupShortcut -Force
    Write-Host "✅ 已移除开机自启" -ForegroundColor Green
}

Write-Host ""
Write-Host "✅ 卸载完成！" -ForegroundColor Green
Write-Host ""
Write-Host "按任意键退出..." -ForegroundColor Gray
$null = $Host.UI.RawUI.ReadKey("NoEcho,IncludeKeyDown")