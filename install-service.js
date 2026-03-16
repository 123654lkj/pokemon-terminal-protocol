#!/usr/bin/env node
/**
 * PTP 服务安装脚本
 * 根据环境自动安装后台服务
 */

const { EnvironmentDetector, PTPServiceManager } = require('./src/service-manager');

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  PTP 后台服务安装器');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('');

// 环境检测
const detector = new EnvironmentDetector();
const envType = detector.getEnvironmentType();

// 获取推荐的服务管理方式
const manager = detector.getRecommendedServiceManager();

console.log('');
console.log('📦 推荐的服务管理方式:');
console.log(`   类型: ${manager.type}`);
console.log(`   原因: ${manager.reason}`);
console.log('');

if (manager.type === 'none') {
    console.log('✅ 容器环境，无需安装后台服务');
    process.exit(0);
}

// 创建服务管理器
const serviceManager = new PTPServiceManager({
    workspace: process.env.HOME + '/.openclaw/workspace'
});

// 安装服务
serviceManager.install().then(success => {
    if (success) {
        console.log('');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('  ✅ 安装完成');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('');
        console.log('📋 管理命令:');
        console.log('   查看状态: pm2 list');
        console.log('   查看日志: pm2 logs ptp-client');
        console.log('   重启服务: pm2 restart ptp-client');
        console.log('   停止服务: pm2 stop ptp-client');
        
        if (envType === 'wsl') {
            console.log('');
            console.log('⚠️  WSL 开机自启说明:');
            console.log('   1. 已生成 Windows 启动脚本');
            console.log('   2. 按 Win+R 输入 shell:startup');
            console.log('   3. 将启动脚本快捷方式放入该文件夹');
        }
    }
});