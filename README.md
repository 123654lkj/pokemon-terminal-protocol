# PTP (Pokemon Terminal Protocol) v2.4.0

宝可梦终端协议 - 多实例代理服务

## 功能特性

### ✅ 已实现功能

| 功能 | 说明 |
|------|------|
| **多实例管理** | 一个PTP代理管理多个OpenClaw实例 |
| **端口自动避让** | 所有端口冲突自动切换可用端口 |
| **环境智能检测** | 自动识别Windows/Linux/WSL/Docker/macOS |
| **实例自动发现** | 扫描端口自动发现OpenClaw实例 |
| **多实例广播** | 向协调中心广播所有实例状态 |
| **系统托盘** | Windows系统托盘管理服务 |
| **开机自启** | pm2系统服务，开机自动启动 |
| **中文界面** | 全中文显示 |

### 端口范围

| 服务 | 默认端口 | 范围 | 实例数 |
|------|----------|------|--------|
| Web面板 | 28882 | 28882-28999 | 118个 |
| 启动代理 | 29999 | 29999-30099 | 101个 |
| UDP发现 | 12345 | 12345-12499 | 155个 |

## 快速开始

### 单实例模式

```bash
# 启动单个OpenClaw实例的PTP客户端
cd ~/.openclaw/ptp
node start.js

# 或使用pm2管理
pm2 start start.js --name ptp-client
pm2 save
```

### 多实例代理模式

```bash
# 启动PTP代理（管理多个OpenClaw实例）
cd ~/.openclaw/ptp
node start.js --agent

# 或安装为系统服务
node install-agent.js
```

### Windows系统托盘

```powershell
# 在Windows上运行
cd G:\OpenClaw\.openclaw\ptp\tray
.\install.ps1

# 然后双击桌面上的 "PTP-Tray" 图标
```

## 文件结构

```
~/.openclaw/ptp/
├── start.js              # 统一启动脚本
├── start-client.js       # 客户端启动（兼容旧版）
├── start-agent.js        # 代理启动
├── install-agent.js      # 系统服务安装
├── ptp-agent-config.json # 代理配置
├── package.json          # 包信息
│
├── src/
│   ├── client.js         # PTP客户端核心
│   ├── web-dashboard.js  # Web面板
│   ├── launch-agent.js   # 启动代理
│   ├── lan-discovery.js  # UDP发现
│   ├── service-manager.js# 环境检测与服务管理
│   ├── instance-manager.js   # 实例管理器
│   ├── instance-discovery.js # 实例发现
│   ├── multi-instance-broadcast.js # 多实例广播
│   └── ptp-agent.js      # PTP代理主程序
│
├── tray/                 # Windows系统托盘
│   ├── ptp-tray.ps1      # 托盘主程序
│   ├── ptp-tray.bat      # 启动器
│   ├── install.ps1       # 安装脚本
│   └── uninstall.ps1     # 卸载脚本
│
└── data/                 # 数据目录
    └── instance-configs.json # 实例配置
```

## 配置

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| PTP_INSTANCE_ID | 实例ID | openclaw-001 |
| PTP_INSTANCE_NAME | 实例名称 | 小拳石 |
| PTP_PORT | PTP端口 | 28882 |
| OPENCLAW_PORT | OpenClaw端口 | 26660 |
| COORDINATOR_URL | 协调中心URL | http://172.23.80.1:3001 |

### 配置文件

位置: `~/.openclaw/ptp/ptp-agent-config.json`

```json
{
  "agent": {
    "id": "ptp-agent-main",
    "name": "PTP代理",
    "systemType": "wsl",
    "port": 29999
  },
  "instances": [
    {
      "id": "openclaw-001",
      "name": "小拳石",
      "emoji": "🐰",
      "port": 26660,
      "ptpPort": 28882
    }
  ]
}
```

## 命令

```bash
# 启动
node start.js              # 单实例模式
node start.js --agent      # 多实例代理模式

# pm2管理
pm2 start start.js --name ptp-client
pm2 list
pm2 logs ptp-client
pm2 restart ptp-client
pm2 stop ptp-client

# 安装系统服务
node install-agent.js
```

## Web面板

| 地址 | 说明 |
|------|------|
| http://localhost:28882 | PTP客户端面板 |
| http://localhost:29999 | PTP代理面板 |
| http://localhost:8080 | 协调中心 |

## 架构

```
单系统多实例:
┌─────────────────────────────┐
│ Windows/Linux/WSL           │
│  ┌─────────────────────┐    │
│  │ PTP Agent (29999)   │    │
│  └──────────┬──────────┘    │
│             │               │
│  ┌──────────┼──────────┐    │
│  ▼          ▼          ▼    │
│ 小拳石    皮卡丘     杰尼龟  │
│ (26660)   (26661)    (26662)│
└─────────────────────────────┘
           │
           ▼ 广播所有实例
┌─────────────────────────────┐
│ PTP服务端 (协调中心)         │
└─────────────────────────────┘

多系统:
┌─────────┐ ┌─────────┐ ┌─────────┐
│Windows  │ │ Linux   │ │  WSL    │
│PTP Agent│ │PTP Agent│ │PTP Agent│
└────┬────┘ └────┬────┘ └────┬────┘
     │           │           │
     └───────────┼───────────┘
                 ▼
         ┌─────────────┐
         │ PTP服务端    │
         │ (聚合展示)   │
         └─────────────┘
```

## 版本历史

| 版本 | 更新 |
|------|------|
| v2.4.0 | 多实例架构、统一启动脚本 |
| v2.3.0 | Windows系统托盘 |
| v2.2.0 | 智能环境检测、端口避让 |
| v2.1.0 | 端口冲突自动检测 |
| v2.0.0 | API配置广播 |

## 作者

小拳石 🐰
## 协调中心自动发现

### 发现优先级

| 优先级 | 来源 | 说明 |
|-------|------|------|
| 1 | 环境变量 `COORDINATOR_URL` | 最高优先级 |
| 2 | 配置文件 `ptp-agent-config.json` | 手动配置 |
| 3 | UDP广播自动发现 | 需要协调中心广播 |
| 4 | 默认值 `http://172.23.80.1:3001` | Docker网桥IP |

### 手动指定协调中心

```bash
# 方式1: 环境变量
export COORDINATOR_URL="http://你的IP:3001"
node start.js

# 方式2: 配置文件
# 编辑 ~/.openclaw/ptp/ptp-agent-config.json
{
  "coordinator": {
    "url": "http://你的IP:3001"
  }
}
```

### 自动发现原理

1. 监听 UDP 多播地址 `239.255.255.250:12345`
2. 等待协调中心广播
3. 3秒超时后使用默认值

如需启用自动发现，协调中心需要广播 `PTP_COORDINATOR_ANNOUNCE` 消息。
