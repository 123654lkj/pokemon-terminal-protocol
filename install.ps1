# PTP Windows 一键安装脚本
# 使用方式：在 PowerShell 中运行
# iwr -useb https://gitee.com/xiantuer/pokemon-terminal-protocol/raw/main/install.ps1 | iex

Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "  Pokemon Terminal Protocol (PTP) 安装器" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""

# 检测 Node.js
Write-Host "📌 检查 Node.js..."
try {
    $nodeVersion = node -v
    Write-Host "✅ Node.js: $nodeVersion" -ForegroundColor Green
} catch {
    Write-Host "❌ 未检测到 Node.js，请先安装 Node.js" -ForegroundColor Red
    Write-Host "下载地址：https://nodejs.org/"
    exit 1
}

# 检测 pm2
Write-Host ""
Write-Host "📌 检查 PM2..."
try {
    $pm2Version = pm2 -v
    Write-Host "✅ PM2: $pm2Version" -ForegroundColor Green
} catch {
    Write-Host "📦 安装 PM2..." -ForegroundColor Yellow
    npm install -g pm2
}

# 创建目录
$PTP_DIR = "$env:USERPROFILE\.openclaw\ptp"
Write-Host ""
Write-Host "📁 安装目录：$PTP_DIR" -ForegroundColor Cyan

if (Test-Path $PTP_DIR) {
    Write-Host "⚠️  目录已存在，清理旧文件..." -ForegroundColor Yellow
    Remove-Item $PTP_DIR\* -Recurse -Force -ErrorAction SilentlyContinue
} else {
    New-Item -ItemType Directory -Path $PTP_DIR | Out-Null
}

# 下载 PTP 代码
Write-Host ""
Write-Host "📥 下载 PTP 代码..." -ForegroundColor Cyan
Set-Location $PTP_DIR

try {
    # 从 Gitee 下载
    $zipUrl = "https://gitee.com/xiantuer/pokemon-terminal-protocol/archive/main.zip"
    $zipFile = "$PTP_DIR\ptp.zip"
    
    Invoke-WebRequest -Uri $zipUrl -OutFile $zipFile -UseBasicParsing
    
    Write-Host "📦 解压文件..." -ForegroundColor Cyan
    Expand-Archive -Path $zipFile -DestinationPath $PTP_DIR -Force
    
    # 移动文件
    Move-Item -Path "$PTP_DIR\pokemon-terminal-protocol-main\*" -Destination $PTP_DIR -Force
    Remove-Item -Path "$PTP_DIR\pokemon-terminal-protocol-main" -Recurse -Force
    Remove-Item -Path $zipFile -Force
    
    Write-Host "✅ 下载完成" -ForegroundColor Green
} catch {
    Write-Host "❌ 下载失败：$_" -ForegroundColor Red
    exit 1
}

# 创建配置文件
if (-not (Test-Path "$PTP_DIR\ptp-agent-config.json")) {
    Write-Host ""
    Write-Host "📝 创建配置文件..." -ForegroundColor Cyan
    
    $config = @{
        agent = @{
            id = "ptp-agent-main"
            name = "PTP 代理"
            systemType = "windows"
            port = 29999
        }
        coordinator = @{
            url = "http://172.23.80.1:3001"
            reconnectInterval = 5000
            heartbeatInterval = 30000
        }
        instances = @()
        discovery = @{
            autoDiscover = $true
            scanInterval = 60000
            portRange = @{
                start = 26660
                end = 26700
            }
        }
        service = @{
            autoStart = $true
            showProcess = $true
            logLevel = "info"
        }
    }
    
    $config | ConvertTo-Json -Depth 10 | Set-Content "$PTP_DIR\ptp-agent-config.json" -Encoding UTF8
}

# 安装为系统服务
Write-Host ""
Write-Host "🚀 安装系统服务..." -ForegroundColor Cyan
Set-Location $PTP_DIR
node install-agent.js

Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "  ✅ PTP 安装完成！" -ForegroundColor Green
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 管理命令:" -ForegroundColor Yellow
Write-Host "   pm2 list              查看状态"
Write-Host "   pm2 logs ptp-agent    查看日志"
Write-Host "   pm2 restart ptp-agent 重启服务"
Write-Host ""
Write-Host "🌐 Web 面板:" -ForegroundColor Yellow
Write-Host "   http://localhost:29999"
Write-Host ""
Write-Host "📡 协调中心:" -ForegroundColor Yellow
Write-Host "   http://localhost:8080"
Write-Host ""