/**
 * PTP Windows 系统托盘应用
 * 提供一键启动/停止 PTP 客户端服务
 */

const { spawn, exec, execSync } = require('child_process');
const path = require('path');
const os = require('os');
const fs = require('fs');

// 检测是否安装了 systray
let SysTray;
try {
    SysTray = require('systray');
} catch (err) {
    console.log('❌ 请先安装依赖: npm install');
    console.log('或使用 PowerShell 版本: ptp-tray.ps1');
    process.exit(1);
}

// 配置
const PTP_DIR = path.join(os.homedir(), '.openclaw', 'ptp');
const PTP_SCRIPT = path.join(PTP_DIR, 'start-client.js');
const SERVICE_NAME = 'ptp-client';

// 状态
let isRunning = false;
let systray = null;

/**
 * 检查 PTP 服务状态
 */
function checkStatus() {
    try {
        const result = execSync('pm2 show ptp-client --no-color 2>/dev/null', { 
            encoding: 'utf-8',
            cwd: PTP_DIR
        });
        isRunning = result.includes('online');
    } catch (err) {
        isRunning = false;
    }
    return isRunning;
}

/**
 * 启动 PTP 服务
 */
function startPTP() {
    console.log('🚀 启动 PTP 服务...');
    
    try {
        // 先尝试恢复已保存的服务
        execSync('pm2 resurrect 2>/dev/null', { cwd: PTP_DIR });
        
        // 检查是否成功
        const status = checkStatus();
        if (status) {
            console.log('✅ PTP 服务已启动');
            return true;
        }
        
        // 如果恢复失败，直接启动
        execSync(`pm2 start ${PTP_SCRIPT} --name ${SERVICE_NAME}`, { 
            cwd: PTP_DIR,
            stdio: 'inherit'
        });
        execSync('pm2 save', { cwd: PTP_DIR });
        
        console.log('✅ PTP 服务已启动');
        return true;
    } catch (err) {
        console.error('❌ 启动失败:', err.message);
        return false;
    }
}

/**
 * 停止 PTP 服务
 */
function stopPTP() {
    console.log('🛑 停止 PTP 服务...');
    
    try {
        execSync(`pm2 stop ${SERVICE_NAME}`, { cwd: PTP_DIR });
        console.log('✅ PTP 服务已停止');
        return true;
    } catch (err) {
        console.error('❌ 停止失败:', err.message);
        return false;
    }
}

/**
 * 重启 PTP 服务
 */
function restartPTP() {
    console.log('🔄 重启 PTP 服务...');
    
    try {
        execSync(`pm2 restart ${SERVICE_NAME}`, { cwd: PTP_DIR });
        console.log('✅ PTP 服务已重启');
        return true;
    } catch (err) {
        console.error('❌ 重启失败:', err.message);
        return false;
    }
}

/**
 * 打开 Web 控制面板
 */
function openWebPanel() {
    const url = 'http://localhost:28882';
    console.log(`🌐 打开 Web 控制面板: ${url}`);
    
    // Windows
    if (os.platform() === 'win32') {
        exec(`start ${url}`);
    } 
    // macOS
    else if (os.platform() === 'darwin') {
        exec(`open ${url}`);
    }
    // Linux
    else {
        exec(`xdg-open ${url}`);
    }
}

/**
 * 打开协调中心
 */
function openCoordinator() {
    const url = 'http://localhost:8080';
    console.log(`🌐 打开协调中心: ${url}`);
    
    if (os.platform() === 'win32') {
        exec(`start ${url}`);
    } else if (os.platform() === 'darwin') {
        exec(`open ${url}`);
    } else {
        exec(`xdg-open ${url}`);
    }
}

/**
 * 查看日志
 */
function openLogs() {
    const logPath = path.join(os.homedir(), '.pm2', 'logs', 'ptp-client-out.log');
    
    if (os.platform() === 'win32') {
        exec(`notepad "${logPath}"`);
    } else {
        exec(`cat ${logPath}`);
    }
}

/**
 * 创建托盘菜单
 */
function createMenu() {
    const running = checkStatus();
    
    return {
        title: running ? '🟢 PTP 客户端 - 运行中' : '🔴 PTP 客户端 - 已停止',
        tooltip: 'PTP 客户端服务管理',
        items: [
            {
                title: running ? '⏹️ 停止服务' : '▶️ 启动服务',
                tooltip: running ? '停止 PTP 服务' : '启动 PTP 服务',
                checked: false,
                enabled: true
            },
            {
                title: '🔄 重启服务',
                tooltip: '重启 PTP 服务',
                checked: false,
                enabled: running
            },
            SysTray.separator,
            {
                title: '🌐 Web 控制面板',
                tooltip: '打开 PTP Web 控制面板 (localhost:28882)',
                checked: false,
                enabled: true
            },
            {
                title: '📡 协调中心',
                tooltip: '打开宝可梦终端协调中心 (localhost:8080)',
                checked: false,
                enabled: true
            },
            SysTray.separator,
            {
                title: '📋 查看日志',
                tooltip: '查看 PTP 服务日志',
                checked: false,
                enabled: true
            },
            {
                title: '💻 打开终端',
                tooltip: '打开 WSL 终端',
                checked: false,
                enabled: true
            },
            SysTray.separator,
            {
                title: '❌ 退出',
                tooltip: '退出托盘应用',
                checked: false,
                enabled: true
            }
        ]
    };
}

/**
 * 初始化系统托盘
 */
async function initTray() {
    systray = new SysTray({
        menu: createMenu()
    });

    // 点击事件处理
    systray.onClick(action => {
        switch (action.item.title) {
            case '▶️ 启动服务':
                startPTP();
                setTimeout(() => updateMenu(), 1000);
                break;
            case '⏹️ 停止服务':
                stopPTP();
                setTimeout(() => updateMenu(), 1000);
                break;
            case '🔄 重启服务':
                restartPTP();
                setTimeout(() => updateMenu(), 1000);
                break;
            case '🌐 Web 控制面板':
                openWebPanel();
                break;
            case '📡 协调中心':
                openCoordinator();
                break;
            case '📋 查看日志':
                openLogs();
                break;
            case '💻 打开终端':
                // Windows: 打开 Windows Terminal 或 PowerShell
                if (os.platform() === 'win32') {
                    exec('wt.exe wsl -d Ubuntu 2>nul || powershell.exe wsl');
                }
                break;
            case '❌ 退出':
                systray.kill();
                process.exit(0);
                break;
        }
    });

    // 定期更新状态
    setInterval(() => {
        updateMenu();
    }, 10000);

    console.log('✅ PTP 系统托盘已启动');
    console.log('   右键托盘图标管理服务');
}

/**
 * 更新托盘菜单
 */
function updateMenu() {
    if (systray) {
        systray.setMenu(createMenu());
    }
}

// 启动
initTray().catch(err => {
    console.error('❌ 托盘启动失败:', err);
    process.exit(1);
});

// 优雅退出
process.on('SIGTERM', () => {
    if (systray) systray.kill();
    process.exit(0);
});

process.on('SIGINT', () => {
    if (systray) systray.kill();
    process.exit(0);
});