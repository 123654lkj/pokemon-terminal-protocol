# PTP Windows 系统托盘应用 (PowerShell 版本)
# 无需安装 Node.js，使用 Windows 内置功能

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# 配置
$PTP_DIR = "$env:USERPROFILE\.openclaw\ptp"
$SERVICE_NAME = "ptp-client"

# 创建托盘图标
function Create-TrayIcon {
    # 创建图标 (使用系统图标)
    $icon = [System.Drawing.SystemIcons]::Application
    
    # 创建 NotifyIcon
    $tray = New-Object System.Windows.Forms.NotifyIcon
    $tray.Icon = $icon
    $tray.Text = "PTP 客户端服务管理"
    $tray.Visible = $true
    
    return $tray
}

# 检查服务状态
function Check-Status {
    try {
        $result = wsl -d Ubuntu -u $env:USERNAME -- pm2 show $SERVICE_NAME 2>$null
        return $result -match "online"
    } catch {
        return $false
    }
}

# 启动服务
function Start-PTP {
    Write-Host "启动 PTP 服务..."
    
    # 检查 WSL 中是否有 pm2
    $hasPm2 = wsl -d Ubuntu -u $env:USERNAME -- which pm2 2>$null
    
    if (-not $hasPm2) {
        Write-Host "正在安装 pm2..."
        wsl -d Ubuntu -u $env:USERNAME -- npm install -g pm2
    }
    
    # 尝试恢复服务
    wsl -d Ubuntu -u $env:USERNAME -- pm2 resurrect 2>$null
    
    # 检查状态
    $status = Check-Status
    if (-not $status) {
        # 直接启动
        wsl -d Ubuntu -u $env:USERNAME -- pm2 start $PTP_DIR/start-client.js --name $SERVICE_NAME
        wsl -d Ubuntu -u $env:USERNAME -- pm2 save
    }
    
    Update-TrayMenu
    Show-Balloon "PTP 服务已启动"
}

# 停止服务
function Stop-PTP {
    Write-Host "停止 PTP 服务..."
    wsl -d Ubuntu -u $env:USERNAME -- pm2 stop $SERVICE_NAME
    Update-TrayMenu
    Show-Balloon "PTP 服务已停止"
}

# 重启服务
function Restart-PTP {
    Write-Host "重启 PTP 服务..."
    wsl -d Ubuntu -u $env:USERNAME -- pm2 restart $SERVICE_NAME
    Update-TrayMenu
    Show-Balloon "PTP 服务已重启"
}

# 打开 Web 控制面板
function Open-WebPanel {
    Start-Process "http://localhost:28882"
}

# 打开协调中心
function Open-Coordinator {
    Start-Process "http://localhost:8080"
}

# 打开日志
function Open-Logs {
    $logFile = "\\wsl$\Ubuntu\home\$env:USERNAME\.pm2\logs\ptp-client-out.log"
    if (Test-Path $logFile) {
        notepad $logFile
    } else {
        [System.Windows.Forms.MessageBox]::Show("日志文件不存在", "PTP 托盘")
    }
}

# 打开终端
function Open-Terminal {
    Start-Process "wt.exe" -ArgumentList "wsl -d Ubuntu"
}

# 显示气泡提示
function Show-Balloon {
    param([string]$message)
    
    $script:tray.BalloonTipTitle = "PTP 客户端"
    $script:tray.BalloonTipText = $message
    $script:tray.ShowBalloonTip(3000)
}

# 更新托盘菜单
function Update-TrayMenu {
    $isRunning = Check-Status
    
    # 创建上下文菜单
    $menu = New-Object System.Windows.Forms.ContextMenuStrip
    
    # 状态显示
    $statusItem = $menu.Items.Add("状态: " + $(if ($isRunning) { "🟢 运行中" } else { "🔴 已停止" }))
    $statusItem.Enabled = $false
    
    $menu.Items.Add("-") | Out-Null
    
    # 启动/停止
    if ($isRunning) {
        $stopItem = $menu.Items.Add("⏹️ 停止服务")
        $stopItem.Add_Click({ Stop-PTP }) | Out-Null
    } else {
        $startItem = $menu.Items.Add("▶️ 启动服务")
        $startItem.Add_Click({ Start-PTP }) | Out-Null
    }
    
    # 重启
    if ($isRunning) {
        $restartItem = $menu.Items.Add("🔄 重启服务")
        $restartItem.Add_Click({ Restart-PTP }) | Out-Null
    }
    
    $menu.Items.Add("-") | Out-Null
    
    # Web 控制面板
    $webItem = $menu.Items.Add("🌐 Web 控制面板")
    $webItem.Add_Click({ Open-WebPanel }) | Out-Null
    
    # 协调中心
    $coordItem = $menu.Items.Add("📡 协调中心")
    $coordItem.Add_Click({ Open-Coordinator }) | Out-Null
    
    $menu.Items.Add("-") | Out-Null
    
    # 查看日志
    $logItem = $menu.Items.Add("📋 查看日志")
    $logItem.Add_Click({ Open-Logs }) | Out-Null
    
    # 打开终端
    $termItem = $menu.Items.Add("💻 打开终端")
    $termItem.Add_Click({ Open-Terminal }) | Out-Null
    
    $menu.Items.Add("-") | Out-Null
    
    # 退出
    $exitItem = $menu.Items.Add("❌ 退出")
    $exitItem.Add_Click({ 
        $script:tray.Visible = $false
        $script:tray.Dispose()
        [System.Windows.Forms.Application]::Exit()
    }) | Out-Null
    
    $script:tray.ContextMenuStrip = $menu
    
    # 更新图标文字
    $script:tray.Text = "PTP 客户端 - " + $(if ($isRunning) { "运行中" } else { "已停止" })
}

# 主函数
function Main {
    # 创建托盘图标
    $script:tray = Create-TrayIcon
    
    # 初始化菜单
    Update-TrayMenu
    
    # 定时更新状态
    $timer = New-Object System.Windows.Forms.Timer
    $timer.Interval = 10000
    $timer.Add_Tick({ Update-TrayMenu })
    $timer.Start()
    
    # 显示启动提示
    Show-Balloon "PTP 托盘已启动，右键管理服务"
    
    # 运行消息循环
    [System.Windows.Forms.Application]::Run()
}

# 启动
Main