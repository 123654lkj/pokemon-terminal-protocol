/**
 * 协调中心自动发现模块
 * 通过 UDP 广播自动发现 PTP 协调中心
 * 
 * 使用方式:
 *   const { discoverCoordinator } = require('./coordinator-discovery');
 *   const url = await discoverCoordinator();
 */

const dgram = require('dgram');
const http = require('http');

const MULTICAST_ADDR = '239.255.255.250';
const DEFAULT_PORT = 12345;
const DEFAULT_TIMEOUT = 3000;

/**
 * 发现协调中心
 * @param {Object} options - 配置选项
 * @param {number} options.timeout - 超时时间(毫秒)
 * @param {number} options.port - UDP端口
 * @returns {Promise<{url: string, ip: string, port: number}>}
 */
function discoverCoordinator(options = {}) {
    const timeout = options.timeout || DEFAULT_TIMEOUT;
    const port = options.port || DEFAULT_PORT;
    
    return new Promise((resolve, reject) => {
        const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        const timer = setTimeout(() => {
            socket.close();
            reject(new Error(`发现超时 (${timeout}ms)`));
        }, timeout);

        socket.on('message', (msg, rinfo) => {
            try {
                const data = JSON.parse(msg.toString());
                
                // 检查是否是协调中心广播
                if (data.type === 'PTP_COORDINATOR_ANNOUNCE' || 
                    data.type === 'PTP_MULTI_INSTANCE' ||
                    data.type === 'PTP_HELLO') {
                    
                    clearTimeout(timer);
                    socket.close();
                    
                    // 从广播数据中提取协调中心端口
                    const coordinatorPort = data.coordinatorPort || 
                                           data.agent?.port || 
                                           data.port || 
                                           3001;
                    
                    resolve({
                        url: `http://${rinfo.address}:${coordinatorPort}`,
                        ip: rinfo.address,
                        port: coordinatorPort,
                        name: data.name || data.agent?.name || '未知'
                    });
                }
            } catch (e) {
                // 忽略非JSON消息
            }
        });

        socket.on('error', (err) => {
            clearTimeout(timer);
            socket.close();
            reject(err);
        });

        try {
            socket.bind(port, () => {
                socket.addMembership(MULTICAST_ADDR);
                
                // 发送发现请求
                const request = JSON.stringify({
                    type: 'PTP_DISCOVER_COORDINATOR',
                    timestamp: Date.now()
                });
                socket.send(Buffer.from(request), port, MULTICAST_ADDR);
            });
        } catch (err) {
            clearTimeout(timer);
            reject(err);
        }
    });
}

/**
 * 尝试连接协调中心
 * @param {string} url - 协调中心URL
 * @param {number} timeout - 超时时间(毫秒)
 * @returns {Promise<boolean>}
 */
function pingCoordinator(url, timeout = 2000) {
    return new Promise((resolve) => {
        const urlObj = new URL(url);
        
        const req = http.request({
            hostname: urlObj.hostname,
            port: urlObj.port || 3001,
            path: '/api/health',
            method: 'GET',
            timeout
        }, (res) => {
            resolve(res.statusCode === 200);
        });
        
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
        
        req.end();
    });
}

/**
 * 获取协调中心URL（带自动发现）
 * 优先级: 环境变量 > 配置文件 > 自动发现 > 默认值
 * @returns {Promise<string>}
 */
async function getCoordinatorUrl() {
    const path = require('path');
    const fs = require('fs');
    const os = require('os');
    
    // 1. 环境变量（最高优先级）
    if (process.env.COORDINATOR_URL) {
        console.log(`📌 协调中心(环境变量): ${process.env.COORDINATOR_URL}`);
        return process.env.COORDINATOR_URL;
    }
    
    // 2. 配置文件
    const configPath = path.join(os.homedir(), '.openclaw/ptp/ptp-agent-config.json');
    try {
        if (fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
            if (config.coordinator?.url) {
                console.log(`📌 协调中心(配置文件): ${config.coordinator.url}`);
                return config.coordinator.url;
            }
        }
    } catch (e) {}
    
    // 3. 自动发现
    console.log('🔍 正在发现协调中心...');
    try {
        const discovered = await discoverCoordinator({ timeout: 3000 });
        console.log(`✅ 发现协调中心: ${discovered.url} (${discovered.name})`);
        return discovered.url;
    } catch (e) {
        console.log(`⚠️ 自动发现失败: ${e.message}`);
    }
    
    // 4. 默认值（Docker网桥IP）
    const defaultUrl = 'http://172.23.80.1:3001';
    console.log(`📌 协调中心(默认值): ${defaultUrl}`);
    return defaultUrl;
}

/**
 * 从网络接口获取可能的协调中心IP
 * @returns {string[]}
 */
function getPossibleCoordinatorIPs() {
    const os = require('os');
    const addresses = [];
    const interfaces = os.networkInterfaces();
    
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                // 添加网段.1（通常是网关/Docker网桥）
                const parts = iface.address.split('.');
                if (parts.length === 4) {
                    addresses.push(`${parts[0]}.${parts[1]}.${parts[2]}.1`);
                }
                addresses.push(iface.address);
            }
        }
    }
    
    // 添加常见的Docker网桥IP
    addresses.unshift('172.23.80.1');
    addresses.unshift('172.17.0.1');
    addresses.unshift('192.168.65.1'); // Docker Desktop Mac
    
    return [...new Set(addresses)];
}

/**
 * 扫描可能的协调中心
 * @param {number} port - 协调中心端口
 * @param {number} timeout - 每个IP的超时时间
 * @returns {Promise<string|null>}
 */
async function scanCoordinator(port = 3001, timeout = 500) {
    const ips = getPossibleCoordinatorIPs();
    
    for (const ip of ips) {
        const url = `http://${ip}:${port}`;
        if (await pingCoordinator(url, timeout)) {
            return url;
        }
    }
    
    return null;
}

module.exports = {
    discoverCoordinator,
    pingCoordinator,
    getCoordinatorUrl,
    getPossibleCoordinatorIPs,
    scanCoordinator
};