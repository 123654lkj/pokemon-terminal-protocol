/**
 * OpenClaw PTP 集成模块
 * 让 OpenClaw 主控制面板也作为神奇宝贝注册到协调者
 */

const { PokemonClient, getOpenClawPort, getOpenClawPersonaName } = require('pokemon-terminal-protocol');
const fs = require('fs');
const path = require('path');

/**
 * 创建 OpenClaw 专用的 PTP 客户端
 */
function createOpenClawPTPClient() {
    // 读取 OpenClaw 配置
    const port = getOpenClawPort();  // 自动读取 17897
    const name = getOpenClawPersonaName();  // 自动读取人设名称
    
    const client = new PokemonClient({
        id: `openclaw-${port}`,
        name: name || 'OpenClaw 主控',
        port: port,
        workspace: process.env.OPENCLAW_WORKSPACE || './workspace',
        hostWorkspace: process.env.OPENCLAW_HOST_WORKSPACE,
        coordinatorUrl: process.env.PTP_COORDINATOR_URL || 'http://localhost:3001',
        role: 'master',  // OpenClaw 作为 master 角色
        capabilities: ['control', 'coordination', 'admin'],
        enableLanDiscovery: true
    });
    
    return client;
}

/**
 * 启动 OpenClaw 并集成 PTP
 */
async function startOpenClawWithPTP() {
    console.log('🌟 启动 OpenClaw + PTP 集成模式');
    
    // 1. 启动正常的 OpenClaw 服务（端口 17897）
    // ... 你的 OpenClaw 启动代码 ...
    
    // 2. 启动 PTP 客户端，向妙蛙种子注册
    const ptpClient = createOpenClawPTPClient();
    await ptpClient.start();
    
    console.log('✅ OpenClaw 已向妙蛙种子注册');
    console.log(`🔗 协调者: ${ptpClient.coordinatorUrl}`);
    
    // 3. 监听发现的节点（通过局域网广播）
    setInterval(() => {
        const nodes = ptpClient.getLanNodes();
        if (nodes.length > 0) {
            console.log('🔍 发现的节点:', nodes.map(n => n.name).join(', '));
        }
    }, 10000);
    
    return { ptpClient };
}

// 如果直接运行此文件
if (require.main === module) {
    startOpenClawWithPTP().catch(err => {
        console.error('💥 启动失败:', err);
        process.exit(1);
    });
}

module.exports = { createOpenClawPTPClient, startOpenClawWithPTP };
