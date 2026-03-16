#!/usr/bin/env node
/**
 * PTP 客户端启动脚本
 * 小拳石 - PTP 客户端
 */

const path = require('path');
const { PokemonClient } = require('./src/client');
const { EnvironmentDetector, PTPServiceManager } = require('./src/service-manager');

// 环境检测
const detector = new EnvironmentDetector();
const envType = detector.getEnvironmentType();
const serviceManager = new PTPServiceManager({ workspace: '/home/xiantuer/.openclaw/workspace' });


// 配置
const config = {
    id: 'xiantuer-main-001',
    name: '小拳石',
    port: 28882,  // PTP 独立端口
    openclawPort: 26660,  // OpenClaw Gateway 端口
    agentPort: 29999,  // 启动代理端口
    workspace: '/home/xiantuer/.openclaw/workspace',
    coordinatorUrl: process.env.COORDINATOR_URL || 'http://172.23.80.1:3001',
    role: 'worker',
    capabilities: ['chat', 'tools', 'code', 'browser'],
    enableBroadcast: true,
    enableLanDiscovery: true
};

console.log('🌟 Pokemon Terminal Protocol (PTP) 客户端');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`📌 名称: ${config.name}`);
console.log(`📌 ID: ${config.id}`);
console.log(`📌 PTP端口: ${config.port}`);
console.log(`📌 OpenClaw端口: ${config.openclawPort}`);
console.log(`📌 工作目录: ${config.workspace}`);
console.log(`📌 协调者: ${config.coordinatorUrl}`);
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

// 检查服务安装状态
const serviceStatus = serviceManager.getStatus();
if (!serviceStatus.installed) {
    const manager = detector.getRecommendedServiceManager();
    console.log('');
    console.log('💡 建议: 安装后台服务以实现开机自启');
    console.log('   运行: pm2 start start-client.js --name ptp-client && pm2 save');
}

console.log('');

// 创建客户端
const client = new PokemonClient(config);

// 启动
client.start().catch(err => {
    console.error('💥 启动失败:', err);
    process.exit(1);
});

// 优雅退出
process.on('SIGTERM', () => {
    console.log('\n👋 收到 SIGTERM，正在关闭...');
    client.stop();
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('\n👋 收到 SIGINT，正在关闭...');
    client.stop();
    process.exit(0);
});