# 🌟 Pokemon Terminal Protocol (PTP)

神奇宝贝终端协议 - OpenClaw 集群协调插件

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)

## 📖 简介

Pokemon Terminal Protocol (PTP) 是一个轻量级的集群协调协议，让多个 OpenClaw 实例可以自动发现彼此并同步配置。

```
┌─────────────────────────────────────────┐
│        妙蛙种子 (Coordinator)            │
│         端口: 3000                       │
└──────────────┬──────────────────────────┘
               │
    ┌──────────┼──────────┐
    │          │          │
┌───▼───┐  ┌───▼───┐  ┌───▼───┐
│皮卡丘  │  │杰尼龟 │  │小火龙 │
│:18001  │  │:18002 │  │:18003 │
└───────┘  └───────┘  └───────┘
```

## ✨ 特性

- 🔄 **自动发现** - 启动即自动注册到协调中心
- 💓 **心跳保活** - 30秒心跳，90秒超时检测
- 📂 **配置同步** - 通过 peers.json 实时同步集群状态
- 📡 **局域网广播** - UDP 多播自动发现局域网内的神奇宝贝（无需协调者）
- 📢 **API配置广播** - 通过PTP协议广播API密钥配置到整个集群
- 🔌 **零依赖** - 纯 Node.js 实现，无需额外服务
- 🐳 **Docker 友好** - 完美支持容器化部署
- 🎭 **自动人设** - 自动读取 OpenClaw 的 SOUL.md 获取名称

## 🚀 快速开始

### 安装

```bash
npm install pokemon-terminal-protocol
```

### 1. 启动协调者（妙蛙种子）

```javascript
// coordinator.js
const express = require('express');
const { createCoordinator } = require('pokemon-terminal-protocol/coordinator');

const app = createCoordinator();
app.listen(3000, () => {
    console.log('🌟 Coordinator started on port 3000');
});
```

```bash
node coordinator.js
```

### 2. 启动客户端（皮卡丘）

```javascript
// client.js
const { PokemonClient } = require('pokemon-terminal-protocol');

const client = new PokemonClient({
    id: 'pikachu-001',
    name: '皮卡丘',
    port: 18001,
    workspace: '/app/workspace',
    hostWorkspace: '/host/data/pikachu',
    coordinatorUrl: 'http://localhost:3000',
    role: 'worker',
    capabilities: ['chat', 'tools']
});

client.start();
```

```bash
node client.js
```

## 🔧 配置

### 环境变量

#### 协调者

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PTP_PORT` | 3000 | 服务端口 |
| `PTP_DATA_DIR` | ./data | 数据目录 |
| `PTP_WORKSPACE_MAP` | {} | 路径映射配置 |

#### 局域网广播发现（无需协调者）

PTP 支持 UDP 多播广播，让神奇宝贝们在局域网内自动发现彼此，无需协调者：

```javascript
const { PokemonClient } = require('pokemon-terminal-protocol');

const client = new PokemonClient({
    id: 'pikachu-001',
    name: '皮卡丘',
    port: 18001,
    enableLanDiscovery: true  // 启用局域网发现（默认启用）
});

// 启动后会自动广播自己的存在
client.start();

// 获取局域网发现的节点
setInterval(() => {
    const nodes = client.getLanNodes();
    console.log('局域网节点:', nodes);
}, 10000);
```

**工作原理：**
1. 客户端启动时加入多播组 `239.255.255.250:12345`
2. 每 30 秒广播一次自己的信息（名称、端口、能力）
3. 接收其他节点的广播，维护本地节点列表
4. 90 秒未收到广播则标记为离线

**查看发现的节点：**
```javascript
// 获取所有局域网节点
const nodes = client.getLanNodes();

// 通过名称查找节点
const pikachu = client.findLanNode('皮卡丘');
console.log(`皮卡丘在: ${pikachu.ip}:${pikachu.port}`);
```

PTP 可以自动读取 OpenClaw 的配置文件获取端口号，以及从 SOUL.md/IDENTITY.md 读取人设名称：

```javascript
const { getOpenClawPort, getOpenClawPersonaName } = require('pokemon-terminal-protocol');

const port = getOpenClawPort();           // 自动读取 OpenClaw 端口
const name = getOpenClawPersonaName();    // 自动读取人设名称

console.log(`OpenClaw: ${name} 运行在端口: ${port}`);
```

**配置优先级：**
1. 环境变量 `POKEMON_PORT` / `POKEMON_NAME`
2. OpenClaw 配置文件自动检测
3. 默认值 (`18001` / `神奇宝贝`)

**人设名称读取来源：**
- SOUL.md (优先)
- IDENTITY.md (其次)
- 环境变量 `OPENCLAW_PERSONA_NAME`

**OpenClaw 配置文件位置：**
- Windows: `%APPDATA%\OpenClaw\config.yaml`
- Linux/Mac: `~/.config/openclaw/config.yaml`
- 或环境变量 `OPENCLAW_CONFIG_PATH` 指定

### 客户端

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `POKEMON_ID` | - | 实例唯一ID |
| `POKEMON_NAME` | 自动检测 | 实例名称（自动读取 OpenClaw 人设） |
| `POKEMON_PORT` | 自动检测 | 服务端口（自动读取 OpenClaw 配置） |
| `POKEMON_WORKSPACE` | 自动检测 | 容器内工作目录 |
| `POKEMON_HOST_WORKSPACE` | - | 宿主机工作目录 |
| `POKEMON_COORDINATOR_URL` | http://localhost:3000 | 协调者地址 |
| `POKEMON_ROLE` | worker | 角色 (master/worker/edge) |
| `POKEMON_CAPABILITIES` | chat | 能力列表，逗号分隔 |

## 📡 API 接口

### 协调者 API

#### POST /api/cluster/register
注册新实例

```json
{
    "instance_id": "pikachu-001",
    "name": "皮卡丘",
    "port": 18001,
    "workspace": "/app/workspace",
    "host_workspace": "/host/data/pikachu",
    "role": "worker",
    "capabilities": ["chat", "tools"]
}
```

#### POST /api/cluster/heartbeat
心跳续约

```json
{
    "instance_id": "pikachu-001"
}
```

#### GET /api/cluster/status
获取集群状态

```json
{
    "success": true,
    "data": {
        "coordinator": "PTP v1.0",
        "instance_count": 3,
        "online_count": 3,
        "instances": [...]
    }
}
```

## 🐳 Docker 部署

### docker-compose.yml

```yaml
version: '3.8'

services:
  # 协调者
  coordinator:
    image: node:18-alpine
    ports:
      - "3000:3000"
    volumes:
      - ./coordinator-data:/data
      - ./pikachu-data:/cluster-data/pikachu
      - ./squirtle-data:/cluster-data/squirtle
    environment:
      - PTP_PORT=3000
      - PTP_DATA_DIR=/data
      - PTP_WORKSPACE_MAP={"G:/data/pikachu":"/cluster-data/pikachu"}
    command: node src/coordinator.js

  # 皮卡丘
  pikachu:
    image: node:18-alpine
    ports:
      - "18001:18001"
    volumes:
      - ./pikachu-data:/app/workspace
    environment:
      - POKEMON_ID=pikachu-001
      - POKEMON_NAME=皮卡丘
      - POKEMON_PORT=18001
      - POKEMON_WORKSPACE=/app/workspace
      - POKEMON_HOST_WORKSPACE=/cluster-data/pikachu
      - POKEMON_COORDINATOR_URL=http://coordinator:3000
    command: node src/client.js
```

## 📁 peers.json 格式

协调者会自动推送到每个实例的工作目录：

```json
{
    "coordinator": {
        "name": "PTP Coordinator",
        "url": "http://localhost:3000",
        "type": "coordinator"
    },
    "updated_at": "2024-03-15T10:00:00Z",
    "instances": [
        {
            "id": "pikachu-001",
            "name": "皮卡丘",
            "port": 18001,
            "workspace": "/app/workspace",
            "role": "worker",
            "capabilities": ["chat", "tools"],
            "status": "online"
        }
    ]
}
```

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 🌟 协调者高级功能（仅服务端具备）

妙蛙种子作为协调者，具备以下客户端没有的高级功能：

### 📊 1. 集群仪表盘
```bash
GET http://localhost:3000/api/dashboard
```
返回完整的集群状态：
- 系统运行时间和版本
- 在线/离线实例统计
- 平均负载
- 请求成功率和指标

### 🌍 2. 全局配置管理
一键同步配置到所有客户端：
```bash
# 设置全局配置
POST http://localhost:3000/api/config/global
{ "key": "api_key", "value": "sk-xxx" }

# 获取所有全局配置
GET http://localhost:3000/api/config/global
```

### 🏥 3. 健康检查与故障转移
- 每分钟自动检查所有实例健康状态
- 自动检测离线节点并触发故障转移
- 将任务转移到备用实例

```bash
# 查看详细健康报告
GET http://localhost:3000/api/health/detailed
```

### 🎯 4. 任务调度分发
协调者可以将任务分发给最合适的客户端：
```bash
# 提交任务
POST http://localhost:3000/api/tasks
{
    "type": "image_processing",
    "data": { "image_url": "..." },
    "priority": "high"
}

# 查看任务队列
GET http://localhost:3000/api/tasks
```

协调者会自动选择：
- 具备相应能力的实例
- 负载最低的实例
- 追踪任务执行状态

### 🔗 5. API 聚合网关
将多个客户端的 API 聚合成统一入口：
```javascript
// 注册 API 路由（在协调者中）
dashboard.registerApiRoute('/tts', 'pikachu-001', 'POST');

// 通过网关访问（客户端无需知道具体实例）
POST http://localhost:3000/api/gateway/tts
{ "text": "你好世界" }
```

协调者会自动路由到拥有 TTS 能力的实例。

### 📝 6. 日志聚合分析
收集所有客户端的日志：
```bash
# 查询日志
GET http://localhost:3000/api/logs?level=error&limit=50

# 查询特定实例日志
GET http://localhost:3000/api/logs?instanceId=pikachu-001
```

### 📢 7. API配置广播同步（v1.2.0新增）
通过PTP协议广播API密钥配置到整个集群：

```bash
# 查看接收到的API配置
GET http://localhost:3000/api/apis/received

# 手动推送API配置
POST http://localhost:3000/api/apis/broadcast
{
    "apis": [
        {
            "id": "1",
            "name": "Anthropic Claude",
            "type": "LLM API",
            "url": "https://api.anthropic.com/v1",
            "key": "sk-ant-***",
            "status": "online",
            "color": "#d97757",
            "icon": "fa-brain",
            "description": "Claude 3.5 Sonnet"
        }
    ]
}
```

**客户端广播API配置：**
```javascript
// 在客户端调用广播方法
client.broadcastApis([
    { id: '1', name: 'Claude', url: 'https://api.anthropic.com/v1', ... }
]);
```

**Web面板接收：**
```javascript
// Web面板自动接收并合并API配置
// 每10秒轮询一次，自动去重并更新本地存储
```

## 📄 许可证

MIT License © OpenClaw Community
