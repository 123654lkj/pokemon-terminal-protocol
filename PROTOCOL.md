# PTP Protocol Specification v1.2.0

## 协议概述
Pokemon Terminal Protocol (PTP) 是一个轻量级的集群协调协议，支持节点发现、心跳保活、配置同步等功能。

## 协议版本
- **当前版本**: 1.7.0
- **更新日期**: 2026-03-16

## 消息类型

### 1. PTP_BROADCAST
**用途**: 客户端广播自身信息，用于节点发现
**频率**: 每30秒
**方向**: Client → Network

```json
{
    "type": "PTP_BROADCAST",
    "id": "pikachu-001",
    "name": "皮卡丘",
    "port": 18001,
    "role": "worker",
    "capabilities": ["chat", "tools"],
    "timestamp": 1710583200000,
    "hostname": "pikachu-host",
    "addresses": ["192.168.1.100"]
}
```

### 2. PTP_HELLO
**用途**: 客户端向协调者注册
**方向**: Client → Coordinator

```json
{
    "type": "PTP_HELLO",
    "id": "pikachu-001",
    "name": "皮卡丘",
    "port": 18001,
    "workspace": "/app/workspace",
    "host_workspace": "/host/data/pikachu",
    "role": "worker",
    "capabilities": ["chat", "tools"]
}
```

### 3. PTP_HEARTBEAT
**用途**: 心跳保活
**频率**: 每30秒
**方向**: Client → Coordinator

```json
{
    "type": "PTP_HEARTBEAT",
    "id": "pikachu-001",
    "timestamp": 1710583200000
}
```

### 4. PTP_ACK
**用途**: 确认收到广播
**方向**: Coordinator/Listener → Client

```json
{
    "type": "PTP_ACK",
    "coordinator": "妙蛙种子",
    "coordinatorPort": 3001,
    "message": "收到广播，已加入集群",
    "timestamp": 1710583200000
}
```

### 5. PTP_API_CONFIG (v1.2.0新增)
**用途**: 广播API配置到整个集群
**方向**: Client → Network

```json
{
    "type": "PTP_API_CONFIG",
    "sender": {
        "id": "pikachu-001",
        "name": "皮卡丘",
        "port": 18001
    },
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
    ],
    "timestamp": 1710583200000
}
```

## 字段说明

### API配置字段
| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| id | string | 是 | API唯一标识 |
| name | string | 是 | API提供商名称 |
| type | string | 否 | API类型（如"LLM API"） |
| url | string | 是 | API基础URL |
| key | string | 是 | API密钥（建议脱敏） |
| status | string | 否 | 状态（online/limited/offline） |
| color | string | 否 | 显示颜色（HEX格式） |
| icon | string | 否 | FontAwesome图标类名 |
| description | string | 否 | API描述 |

## 网络配置

### UDP广播
- **端口**: 12345
- **多播地址**: 239.255.255.250
- **全局广播**: 255.255.255.255

### HTTP服务
- **协调者默认端口**: 3000
- **客户端默认端口**: 18001+

## 超时配置
- **心跳间隔**: 30秒
- **超时时间**: 90秒
- **清理间隔**: 60秒

## 数据持久化
- **集群状态**: data/cluster.json
- **API配置**: data/api-configs.json
- **日志文件**: data/logs/

## 安全建议
1. API密钥在广播前应该脱敏处理（如 `sk-ant-api03-***`）
2. 建议使用HTTPS进行敏感数据传输
3. 内网部署时确保网络安全隔离
4. 定期轮换API密钥

## 版本兼容性
| 版本 | PTP_BROADCAST | PTP_HELLO | PTP_HEARTBEAT | PTP_API_CONFIG |
|------|---------------|-----------|---------------|----------------|
| 1.0.x | ✅ | ✅ | ✅ | ❌ |
| 1.1.x | ✅ | ✅ | ✅ | ❌ |
| 1.2.0 | ✅ | ✅ | ✅ | ✅ |

**注意**: 旧版本客户端会忽略未知消息类型（如PTP_API_CONFIG），不会影响正常运行。
