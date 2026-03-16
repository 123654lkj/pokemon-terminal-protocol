#!/usr/bin/env node
/**
 * PTP 统一启动脚本 v2.4.0
 * 整合所有功能：单实例/多实例模式、端口避让、环境检测、启动代理
 * 
 * 使用方式:
 *   node start.js          # 单实例客户端模式
 *   node start.js --agent  # 多实例代理模式
 */

const path = require('path');
const os = require('os');
const fs = require('fs');

// ==================== 配置 ====================
const CONFIG = {
    // 默认配置
    default: {
        id: 'openclaw-001',
        name: '小拳石',
        emoji: '🐰',
        ptpPort: 28882,
        openclawPort: 26660,
        agentPort: 29999,
        coordinatorUrl: 'http://172.23.80.1:3001'
    },
    
    // 端口范围
    ports: {
        ptp: { start: 28882, end: 28999 },
        agent: { start: 29999, end: 30099 },
        udp: { start: 12345, end: 12499 }
    }
};

// ==================== 工具函数 ====================

/**
 * 打印中文标题
 */
function printHeader(title) {
    console.log('');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`  ${title}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

/**
 * 打印状态
 */
function printStatus(items) {
    for (const [key, value] of Object.entries(items)) {
        console.log(`📌 ${key}: ${value}`);
    }
}

/**
 * 检测系统类型
 */
function detectSystem() {
    const platform = os.platform();
    
    if (platform === 'win32') return 'Windows';
    if (platform === 'darwin') return 'macOS';
    
    if (platform === 'linux') {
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

// ==================== 主程序 ====================

const isAgentMode = process.argv.includes('--agent');

if (isAgentMode) {
    runAgentMode();
} else {
    runClientMode();
}

// ==================== 多实例代理模式 ====================

async function runAgentMode() {
    printHeader('PTP Agent - 多实例代理服务');
    
    try {
        const { PTPAgent } = require('./src/ptp-agent');
        
        const configPath = path.join(os.homedir(), '.openclaw/ptp/ptp-agent-config.json');
        const agent = new PTPAgent(configPath);
        
        await agent.start();
        
        // 优雅退出
        process.on('SIGTERM', () => {
            console.log('\n👋 收到停止信号...');
            agent.stop();
            process.exit(0);
        });
        
        process.on('SIGINT', () => {
            console.log('\n👋 收到停止信号...');
            agent.stop();
            process.exit(0);
        });
        
    } catch (err) {
        console.error('❌ 启动失败:', err.message);
        process.exit(1);
    }
}

// ==================== 单实例客户端模式 ====================

async function runClientMode() {
    printHeader('PTP 客户端 v2.4.0');
    
    try {
        const { PokemonClient } = require('./src/client');
        const { EnvironmentDetector } = require('./src/service-manager');
        const { getCoordinatorUrl } = require('./src/coordinator-discovery');
        
        // 环境检测
        const detector = new EnvironmentDetector();
        const system = detectSystem();
        
        // 自动获取协调中心URL（环境变量 > 配置文件 > 自动发现 > 默认值）
        const coordinatorUrl = await getCoordinatorUrl();
        
        // 配置（优先使用环境变量）
        const config = {
            id: process.env.PTP_INSTANCE_ID || CONFIG.default.id,
            name: process.env.PTP_INSTANCE_NAME || CONFIG.default.name,
            emoji: process.env.PTP_INSTANCE_EMOJI || CONFIG.default.emoji,
            port: parseInt(process.env.PTP_PORT) || CONFIG.default.ptpPort,
            openclawPort: parseInt(process.env.OPENCLAW_PORT) || CONFIG.default.openclawPort,
            agentPort: parseInt(process.env.PTP_AGENT_PORT) || CONFIG.default.agentPort,
            workspace: process.env.PTP_WORKSPACE || path.join(os.homedir(), '.openclaw/workspace'),
            coordinatorUrl: coordinatorUrl,
            role: 'worker',
            capabilities: ['chat', 'tools', 'code', 'browser'],
            enableBroadcast: true,
            enableLanDiscovery: true
        };
        
        // 显示配置
        printStatus({
            '名称': config.name,
            'ID': config.id,
            '系统': system,
            'PTP端口': config.port,
            'OpenClaw端口': config.openclawPort,
            '协调中心': config.coordinatorUrl
        });
        
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        // 创建并启动客户端
        const client = new PokemonClient(config);
        await client.start();
        
        // 优雅退出
        process.on('SIGTERM', () => {
            console.log('\n👋 收到停止信号...');
            client.stop();
            process.exit(0);
        });
        
        process.on('SIGINT', () => {
            console.log('\n👋 收到停止信号...');
            client.stop();
            process.exit(0);
        });
        
    } catch (err) {
        console.error('❌ 启动失败:', err.message);
        console.error(err.stack);
        process.exit(1);
    }
}