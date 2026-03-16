/**
 * 获取协调中心URL
 * 优先级: 环境变量 > 配置文件 > 默认值
 * 
 * 注意: 自动发现功能需要协调中心主动广播
 */

function getCoordinatorUrl() {
    const path = require('path');
    const fs = require('fs');
    const os = require('os');
    
    // 1. 环境变量（最高优先级）
    if (process.env.COORDINATOR_URL) {
        return process.env.COORDINATOR_URL;
    }
    
    // 2. 配置文件
    const configPath = path.join(os.homedir(), '.openclaw/ptp/ptp-agent-config.json');
    try {
        if (fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
            if (config.coordinator?.url) {
                return config.coordinator.url;
            }
        }
    } catch (e) {}
    
    // 3. 默认值（Docker网桥IP）
    // 这个IP是Docker Desktop在Windows/Mac上创建的网桥地址
    // 如果协调中心在Docker中运行，使用这个地址可以访问
    return 'http://172.23.80.1:3001';
}

/**
 * 获取Docker网桥IP（用于自动检测）
 */
function getDockerBridgeIP() {
    const os = require('os');
    const interfaces = os.networkInterfaces();
    
    // 常见的Docker网桥名称
    const bridgeNames = ['docker0', 'br-0', 'bridge'];
    
    for (const name of bridgeNames) {
        if (interfaces[name]) {
            for (const iface of interfaces[name]) {
                if (iface.family === 'IPv4' && !iface.internal) {
                    return iface.address;
                }
            }
        }
    }
    
    // 如果找不到，尝试从默认路由获取
    // WSL/Docker Desktop 通常使用 172.x.x.1 作为网关
    return '172.23.80.1';
}

module.exports = { getCoordinatorUrl, getDockerBridgeIP };