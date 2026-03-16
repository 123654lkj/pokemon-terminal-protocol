# PTP Windows 系统托盘

Windows 系统托盘应用，一键管理 PTP 客户端服务。

## 功能

- 🟢 **状态显示** - 实时显示服务运行状态
- ▶️ **一键启动** - 启动 PTP 客户端服务
- ⏹️ **一键停止** - 停止 PTP 客户端服务
- 🔄 **重启服务** - 重启 PTP 客户端服务
- 🌐 **Web 控制面板** - 打开 http://localhost:28882
- 📡 **协调中心** - 打开 http://localhost:8080
- 📋 **查看日志** - 打开服务日志文件
- 💻 **打开终端** - 打开 WSL 终端
- 🚀 **开机自启** - 自动启动托盘和服务

## 安装

### 方式 1: 双击安装（推荐）

1. 双击 `install.ps1`
2. 点击"是"允许执行
3. 完成！

### 方式 2: 右键运行

1. 右键点击 `install.ps1`
2. 选择"使用 PowerShell 运行"

### 方式 3: 命令行

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
```

## 使用

1. 双击桌面上的 **"PTP 客户端托盘"** 图标
2. 右键系统托盘图标管理服务

## 托盘菜单

```
┌─────────────────────────┐
│ 状态: 🟢 运行中          │
├─────────────────────────┤
│ ⏹️ 停止服务              │
│ 🔄 重启服务              │
├─────────────────────────┤
│ 🌐 Web 控制面板          │
│ 📡 协调中心              │
├─────────────────────────┤
│ 📋 查看日志              │
│ 💻 打开终端              │
├─────────────────────────┤
│ ❌ 退出                  │
└─────────────────────────┘
```

## 卸载

双击 `uninstall.ps1` 或运行：

```powershell
powershell -ExecutionPolicy Bypass -File uninstall.ps1
```

## 文件说明

```
tray/
├── ptp-tray.ps1     # 托盘主程序 (PowerShell)
├── ptp-tray.bat     # 启动器 (双击运行)
├── install.ps1      # 安装脚本
├── uninstall.ps1    # 卸载脚本
├── tray.js          # Node.js 版本 (可选)
└── package.json     # Node.js 依赖
```

## 系统要求

- Windows 10/11
- WSL 2 (Ubuntu)
- Node.js (用于 PTP 服务)

## Node.js 版本 (可选)

如果你安装了 Node.js，可以使用功能更丰富的版本：

```bash
cd tray
npm install
npm start
```

打包成 exe：

```bash
npm run build
```

## 故障排除

### 托盘图标不显示？

1. 检查 PowerShell 执行策略：
   ```powershell
   Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```

### 服务无法启动？

1. 检查 WSL 是否运行：
   ```powershell
   wsl -l -v
   ```

2. 检查 pm2 是否安装：
   ```bash
   wsl -d Ubuntu -- npm install -g pm2
   ```

### 端口冲突？

PTP 客户端会自动检测并切换可用端口：
- Web 面板: 28882-28999
- 启动代理: 29999-30099
- UDP 发现: 12345-12499