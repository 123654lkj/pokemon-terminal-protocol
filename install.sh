#!/bin/bash
# PTP 一键安装脚本
# 使用方式: curl -fsSL https://gitee.com/xiantuer/pokemon-terminal-protocol/raw/main/install.sh | bash

set -e

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Pokemon Terminal Protocol (PTP) 安装器"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# 检测系统
SYSTEM=$(uname -s)
echo "📌 系统: $SYSTEM"

# 检测 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 未检测到 Node.js，请先安装 Node.js"
    exit 1
fi

NODE_VERSION=$(node -v)
echo "✅ Node.js: $NODE_VERSION"

# 检测 pm2
if ! command -v pm2 &> /dev/null; then
    echo "📦 安装 pm2..."
    npm install -g pm2
fi

PM2_VERSION=$(pm2 -v)
echo "✅ PM2: $PM2_VERSION"

# 创建目录
PTP_DIR="$HOME/.openclaw/ptp"
echo ""
echo "📁 安装目录: $PTP_DIR"
mkdir -p "$PTP_DIR"

# 下载 PTP 代码
echo ""
echo "📥 下载 PTP 代码..."
cd "$PTP_DIR"

# 从 Gitee 下载
git clone https://gitee.com/xiantuer/pokemon-terminal-protocol.git temp 2>/dev/null || {
    echo "⚠️ Git 克隆失败，尝试直接下载..."
    curl -fsSL https://gitee.com/xiantuer/pokemon-terminal-protocol/archive/main.zip -o ptp.zip
    unzip -o ptp.zip
    mv pokemon-terminal-protocol-main/* .
    rm -rf pokemon-terminal-protocol-main ptp.zip
}

# 移动文件
if [ -d "temp" ]; then
    cp -r temp/* .
    rm -rf temp
fi

# 安装依赖
echo ""
echo "📦 安装依赖..."
cd "$PTP_DIR"

# 创建配置文件
if [ ! -f "ptp-agent-config.json" ]; then
    echo "📝 创建配置文件..."
    cat > ptp-agent-config.json << 'EOF'
{
  "agent": {
    "id": "ptp-agent-main",
    "name": "PTP 代理",
    "systemType": "auto",
    "port": 29999
  },
  "coordinator": {
    "url": "http://172.23.80.1:3001",
    "reconnectInterval": 5000,
    "heartbeatInterval": 30000
  },
  "instances": [],
  "discovery": {
    "autoDiscover": true,
    "scanInterval": 60000,
    "portRange": {
      "start": 26660,
      "end": 26700
    }
  },
  "service": {
    "autoStart": true,
    "showProcess": true,
    "logLevel": "info"
  }
}
EOF
fi

# 安装为系统服务
echo ""
echo "🚀 安装系统服务..."
node install-agent.js

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  ✅ PTP 安装完成！"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "📋 管理命令:"
echo "   pm2 list              查看状态"
echo "   pm2 logs ptp-agent    查看日志"
echo "   pm2 restart ptp-agent 重启服务"
echo "   pm2 stop ptp-agent    停止服务"
echo ""
echo "🌐 Web 面板:"
echo "   http://localhost:29999"
echo ""
echo "📡 协调中心:"
echo "   http://localhost:8080"
echo ""