#!/bin/bash
# 宝可梦终端协调中心一键安装脚本
# 使用方式：curl -fsSL https://gitee.com/xiantuer/pokemon-terminal-protocol/raw/main/install-coordinator.sh | bash

set -e

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  宝可梦终端协调中心 安装器"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# 检测系统
SYSTEM=$(uname -s)
echo "📌 系统：$SYSTEM"

# 检测 Docker
if ! command -v docker &> /dev/null; then
    echo "❌ 未检测到 Docker，请先安装 Docker"
    echo "安装指南：https://docs.docker.com/get-docker/"
    exit 1
fi

DOCKER_VERSION=$(docker --version)
echo "✅ Docker: $DOCKER_VERSION"

# 检测 Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "⚠️  未检测到 Docker Compose，尝试使用 docker compose..."
    COMPOSE_CMD="docker compose"
else
    COMPOSE_CMD="docker-compose"
    echo "✅ Docker Compose: $(docker-compose --version)"
fi

# 创建目录
COORDINATOR_DIR="$HOME/.openclaw/coordinator"
echo ""
echo "📁 安装目录：$COORDINATOR_DIR"
mkdir -p "$COORDINATOR_DIR"
cd "$COORDINATOR_DIR"

# 创建 docker-compose.yml
echo ""
echo "📝 创建 Docker Compose 配置..."
cat > docker-compose.yml << 'EOF'
version: '3.8'

services:
  coordinator:
    image: node:18-alpine
    container_name: ptp-coordinator
    working_dir: /app
    volumes:
      - ./data:/app/data
      - ./logs:/app/logs
    ports:
      - "3001:3001"   # API 端口
      - "8080:80"     # Web 面板端口
    environment:
      - NODE_ENV=production
      - COORDINATOR_PORT=3001
      - WEB_PORT=80
    command: >
      sh -c "
      npm install express cors &&
      node server.js
      "
    restart: unless-stopped
    networks:
      - ptp-network

networks:
  ptp-network:
    driver: bridge
EOF

# 创建服务端代码
echo ""
echo "📝 创建服务端代码..."
mkdir -p data logs

cat > server.js << 'EOF'
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.COORDINATOR_PORT || 3001;
const WEB_PORT = process.env.WEB_PORT || 80;

app.use(cors());
app.use(express.json());

// 存储实例信息
const instances = new Map();

// 健康检查
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'ptp-coordinator' });
});

// 集群状态
app.get('/api/cluster/status', (req, res) => {
    const instanceList = Array.from(instances.values()).map(i => ({
        id: i.instance_id,
        name: i.name,
        port: i.openclawPort || i.port,
        ptpPort: i.ptpPort || i.port,
        status: i.status || 'online',
        lastHeartbeat: i.last_heartbeat
    }));
    
    res.json({
        success: true,
        data: {
            pokemonCount: instanceList.length,
            onlineCount: instanceList.filter(i => i.status === 'online').length,
            instances: instanceList
        }
    });
});

// 注册实例
app.post('/api/cluster/register', (req, res) => {
    const { instance_id, name, port, ptpPort, openclawPort, workspace } = req.body;
    
    instances.set(instance_id, {
        instance_id,
        name,
        port,
        ptpPort,
        openclawPort,
        workspace,
        last_heartbeat: Date.now(),
        status: 'online'
    });
    
    console.log(`🎯 实例注册：${name} (${instance_id})`);
    res.json({ success: true, message: '注册成功' });
});

// 心跳
app.post('/api/cluster/heartbeat', (req, res) => {
    const { instance_id } = req.body;
    const instance = instances.get(instance_id);
    
    if (instance) {
        instance.last_heartbeat = Date.now();
        instance.status = 'online';
    }
    
    res.json({ success: true });
});

// 启动 Web 服务器
app.listen(PORT, '0.0.0.0', () => {
    console.log(`📡 协调中心 API: http://localhost:${PORT}`);
});

console.log('🚀 宝可梦终端协调中心已启动');
EOF

# 启动服务
echo ""
echo "🚀 启动服务..."
$COMPOSE_CMD up -d

# 等待启动
echo ""
echo "⏳ 等待服务启动..."
sleep 5

# 检查状态
echo ""
echo "=== 服务状态 ==="
$COMPOSE_CMD ps

# 测试 API
echo ""
echo "=== 测试 API ==="
curl -s "http://localhost:3001/api/health" | head -5 || echo "⚠️  API 未响应"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  ✅ 协调中心安装完成！"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "📋 管理命令:"
echo "   cd $COORDINATOR_DIR"
echo "   docker compose ps          查看状态"
echo "   docker compose logs -f     查看日志"
echo "   docker compose restart     重启服务"
echo "   docker compose stop        停止服务"
echo ""
echo "🌐 访问地址:"
echo "   API: http://localhost:3001"
echo "   Web: http://localhost:8080"
echo ""