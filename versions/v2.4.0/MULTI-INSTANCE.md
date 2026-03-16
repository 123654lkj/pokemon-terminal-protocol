# PTP 多实例架构文档

## 概述

PTP (Pokemon Terminal Protocol) 支持一个系统运行多个 OpenClaw 实例，通过一个 PTP Agent 代理统一管理。

## 架构

```
┌─────────────────────────────────────────────┐
│                PTP 服务端                    │
│           (协调中心 - 端口 3001)             │
└────────────────────┬────────────────────────┘
                     │
         ┌───────────┼───────────┐
         │           │           │
         ▼           ▼           ▼
    ┌─────────┐ ┌─────────┐ ┌─────────┐
    │Windows  │ │  Linux  │ │   WSL   │
    │ PTP Agent│ │ PTP Agent│ │ PTP Agent│
    │ (29999) │ │ (29999) │ │ (29999) │
    └────┬────┘ └────┬────┘ └────┬────┘
         │           │           │
    ┌────┴────┐     │      ┌────┴────┐
    │         │     │      │         │
    ▼         ▼     ▼      ▼         ▼
 OpenClaw  OpenClaw     OpenClaw  OpenClaw
 (26660)   (26661)      (26660)   (26661)
 小拳石     皮卡丘       杰尼龟    小火龙
```

## 核心组件

### 1. PTP Agent (代理)

每个系统运行一个 PTP Agent，负责：
- 管理本机所有 OpenClaw 实例
- 自动发现新实例
- 向服务端广播实例状态
- 提供本地管理 API

### 2. Instance Manager (实例管理器)

管理 OpenClaw 实例：
- 添加/删除实例
- 启动/停止实例
- 监控实例状态

### 3. Instance Discovery (实例发现)

自动发现本机 OpenClaw 实例：
- 扫描端口范围 (26660-26700)
- 读取配置文件
- 自动注册新实例

### 4. Multi-Instance Broadcast (多实例广播)

向服务端广播：
- 代理信息
- 所有实例状态
- 统计数据

## 配置文件

位置: `~/.openclaw/ptp/ptp-agent-config.json`

```json
{
  "agent": {
    "id": "ptp-agent-main",
    "name": "Windows主机",
    "systemType": "windows",
    "port": 29999
  },
  "instances": [
    {
      "id": "openclaw-001",
      "name": "小拳石",
      "emoji": "🐰",
      "port": 26660,
      "ptpPort": 28882,
      "status": "running"
    }
  ]
}
```

## 安装

```bash
cd ~/.openclaw/ptp
node install-agent.js
```

## 管理命令

```bash
# 查看状态
pm2 list

# 查看日志
pm2 logs ptp-agent

# 停止服务
pm2 stop ptp-agent

# 重启服务
pm2 restart ptp-agent

# Web 面板
http://localhost:29999
```

## API

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/status` | GET | 代理状态 |
| `/api/instances` | GET | 实例列表 |
| `/api/instances` | POST | 添加实例 |
| `/api/instances/:id/start` | POST | 启动实例 |
| `/api/instances/:id/stop` | POST | 停止实例 |
| `/api/scan` | POST | 扫描实例 |

## 场景

### 场景1: 一系统多实例

```
Windows 系统
├── OpenClaw 实例 A (小拳石) - 端口 26660
├── OpenClaw 实例 B (皮卡丘) - 端口 26661
└── OpenClaw 实例 C (杰尼龟) - 端口 26662
        │
        ▼
    PTP Agent (端口 29999)
        │
        ▼ 广播所有实例
    PTP 服务端
```

### 场景2: 多系统各一实例

```
Windows          Linux           WSL
├── 小拳石       ├── 杰尼龟      ├── 小火龙
│   (26660)      │   (26660)     │   (26660)
│                │               │
▼                ▼               ▼
PTP Agent       PTP Agent       PTP Agent
(29999)         (29999)         (29999)
│                │               │
└────────────────┼───────────────┘
                 ▼
         PTP 服务端
    (显示所有系统的实例)
```

## 版本

- **v2.4.0** - 多实例架构支持