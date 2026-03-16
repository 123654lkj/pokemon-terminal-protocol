# Pokemon Terminal Protocol 更新日志

## v2.4.0 (2026-03-16)

### 新增功能

#### 多实例架构
- 一个 PTP 代理管理多个 OpenClaw 实例
- 支持 Windows/Linux/WSL/Docker/macOS
- 自动发现并注册实例

#### 服务端IP自动发现
- 优先级: 环境变量 > 配置文件 > UDP广播 > 默认值
- 自动检测 Docker 网桥 IP

#### 端口智能避让
- Web 面板: 28882-28999
- 启动代理: 29999-30099
- UDP 发现: 12345-12499
- 支持 100+ 实例

#### 环境智能检测
- 自动识别 Windows/Linux/WSL/Docker/macOS
- 根据系统类型选择合适的后台服务

#### Windows 系统托盘
- 精灵球图标
- 中文菜单
- 一键启动/停止/重启服务

#### 无窗口启动
- VBS 脚本无窗口启动
- pm2 后台服务
- 完全隐藏命令窗口

### 文件结构

```
ptp/
├── start.js              # 统一启动脚本
├── install-agent.js      # 系统服务安装
├── README.md             # 完整文档
├── MULTI-INSTANCE.md     # 多实例文档
├── package.json
├── src/
│   ├── client.js         # PTP 客户端核心
│   ├── web-dashboard.js  # Web 面板
│   ├── launch-agent.js   # 启动代理
│   ├── lan-discovery.js  # UDP 发现
│   ├── service-manager.js# 环境检测
│   ├── instance-manager.js   # 实例管理
│   ├── instance-discovery.js # 实例发现
│   ├── multi-instance-broadcast.js # 多实例广播
│   ├── coordinator-discovery.js # 协调中心发现
│   └── ptp-agent.js      # PTP 代理主程序
├── tray/                 # Windows 托盘
│   ├── ptp-tray.ps1      # 托盘主程序
│   ├── ptp-tray.bat      # 启动器
│   ├── ptp-agent-silent.vbs # 无窗口启动
│   ├── install.ps1       # 安装脚本
│   └── uninstall.ps1     # 卸载脚本
└── versions/             # 版本历史
    └── v2.4.0/           # 当前版本
```

### 使用方式

```bash
# 安装服务
node install-agent.js

# 启动客户端
node start.js

# 启动代理模式
node start.js --agent

# Windows 托盘
双击 PTP-Tray 图标
```

---

## v2.3.0 (2026-03-16)

- Windows 系统托盘支持
- 精灵球图标
- 中文菜单

## v2.2.0 (2026-03-16)

- 智能环境检测
- 端口自动避让
- 开机自启脚本

## v2.1.0 (2026-03-16)

- 端口冲突自动检测

## v2.0.0 (2026-03-16)

- API 配置广播