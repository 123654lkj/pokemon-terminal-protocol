#!/usr/bin/env node
/**
 * PTP Agent 系统服务安装脚本
 * 支持 Windows/Linux/WSL/macOS
 * 
 * 使用方式:
 *   node install-agent.js        # 安装服务
 *   node install-agent.js --uninstall  # 卸载服务
 */

const { execSync, spawn } = require('child_process');
const os = require('os');
const fs = require('fs');
const path = require('path');

const PLATFORM = os.platform();
const HOME = os.homedir();
const PTP_DIR = path.join(HOME, '.openclaw/ptp');
const SERVICE_NAME = 'ptp-agent';
const isUninstall = process.argv.includes('--uninstall');

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  PTP Agent 系统服务安装器');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

// 检测系统类型
function detectSystem() {
    if (PLATFORM === 'win32') return 'Windows';
    if (PLATFORM === 'darwin') return 'macOS';
    
    if (PLATFORM === 'linux') {
        try {
            if (fs.existsSync('/proc/version')) {
                const v = fs.readFileSync('/proc/version', 'utf-8');
                if (v.toLowerCase().includes('microsoft') || v.toLowerCase().includes('wsl')) {
                    return 'WSL';
                }
            }
            if (fs.existsSync('/.dockerenv')) return 'Docker';
        } catch (e) {}
        return 'Linux';
    }
    
    return '未知';
}

const system = detectSystem();
console.log(`📌 系统类型: ${system}`);

if (isUninstall) {
    uninstall();
} else {
    install();
}

function install() {
    console.log('\n🚀 开始安装...');
    
    // 检查 pm2
    if (!checkCommand('pm2')) {
        console.log('📦 安装 pm2...');
        run('npm install -g pm2');
    }
    
    if (system === 'Windows') {
        installWindows();
    } else {
        installUnix();
    }
}

function installWindows() {
    console.log('\n🪟 Windows 安装模式');
    
    // 方式1: 使用 pm2-windows-service（推荐）
    if (!checkCommand('pm2-service-install')) {
        console.log('📦 安装 pm2-windows-service...');
        run('npm install -g pm2-windows-service');
    }
    
    // 启动服务
    console.log('🚀 启动 PTP Agent...');
    run(`pm2 start ${PTP_DIR}/start.js --name ${SERVICE_NAME} --node-args="--agent"`, PTP_DIR);
    
    // 保存
    run('pm2 save');
    
    console.log('\n✅ 安装完成！');
    console.log('\n📋 管理命令:');
    console.log('   pm2 list              查看状态');
    console.log('   pm2 logs ptp-agent    查看日志');
    console.log('   pm2 stop ptp-agent    停止服务');
    console.log('   pm2 restart ptp-agent 重启服务');
    console.log('\n💡 提示: 如需开机自启，运行:');
    console.log('   pm2-startup');
}

function installUnix() {
    console.log(`\n🐧 ${system} 安装模式`);
    
    // 启动服务
    console.log('🚀 启动 PTP Agent...');
    run(`pm2 start ${PTP_DIR}/start.js --name ${SERVICE_NAME} --node-args="--agent"`, PTP_DIR);
    
    // 保存
    run('pm2 save');
    
    // 生成 startup 命令
    console.log('\n⚙️ 设置开机自启...');
    try {
        const result = execSync('pm2 startup', { encoding: 'utf-8' });
        const cmdLine = result.split('\n').find(l => l.includes('sudo') || l.includes('startup'));
        if (cmdLine) {
            console.log('\n⚠️ 请运行以下命令完成开机自启:');
            console.log(cmdLine);
        }
    } catch (e) {
        console.log('💡 运行 "pm2 startup" 设置开机自启');
    }
    
    console.log('\n✅ 安装完成！');
    console.log('\n📋 管理命令:');
    console.log('   pm2 list              查看状态');
    console.log('   pm2 logs ptp-agent    查看日志');
    console.log('   pm2 stop ptp-agent    停止服务');
    console.log('   pm2 restart ptp-agent 重启服务');
    console.log('   pm2 monit             实时监控');
}

function uninstall() {
    console.log('\n🗑️ 卸载服务...');
    
    try {
        run(`pm2 delete ${SERVICE_NAME}`);
        run('pm2 save');
        console.log('\n✅ 卸载完成！');
    } catch (e) {
        console.log('⚠️ 服务可能未安装');
    }
}

function checkCommand(cmd) {
    try {
        execSync(`which ${cmd} 2>/dev/null || where ${cmd} 2>nul`, { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

function run(cmd, cwd) {
    try {
        execSync(cmd, { 
            stdio: 'inherit',
            cwd: cwd || process.cwd()
        });
    } catch (e) {
        // 忽略错误继续执行
    }
}