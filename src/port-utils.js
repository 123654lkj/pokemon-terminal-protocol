/**
 * 端口避让工具
 * 统一的端口检测和避让逻辑
 */

const net = require('net');
const dgram = require('dgram');

/**
 * 检查 TCP 端口是否可用
 * @param {number} port - 端口号
 * @param {string} host - 绑定地址，默认 '0.0.0.0'
 * @returns {Promise<boolean>}
 */
function isTcpPortAvailable(port, host = '0.0.0.0') {
    return new Promise((resolve) => {
        const server = net.createServer();
        
        server.once('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                resolve(false);
            } else {
                resolve(false);
            }
        });
        
        server.once('listening', () => {
            server.close();
            resolve(true);
        });
        
        server.listen(port, host);
    });
}

/**
 * 检查 UDP 端口是否可用
 * @param {number} port - 端口号
 * @param {string} host - 绑定地址，默认 '0.0.0.0'
 * @returns {Promise<boolean>}
 */
function isUdpPortAvailable(port, host = '0.0.0.0') {
    return new Promise((resolve) => {
        const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        
        socket.once('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                resolve(false);
            } else {
                resolve(false);
            }
        });
        
        socket.once('listening', () => {
            socket.close();
            resolve(true);
        });
        
        socket.bind(port, host);
    });
}

/**
 * 查找可用的 TCP 端口
 * @param {number} startPort - 起始端口
 * @param {number} maxAttempts - 最大尝试次数，默认 100
 * @param {string} host - 绑定地址
 * @returns {Promise<number>} - 返回可用端口号
 */
async function findAvailableTcpPort(startPort, maxAttempts = 100, host = '0.0.0.0') {
    for (let port = startPort; port < startPort + maxAttempts; port++) {
        const available = await isTcpPortAvailable(port, host);
        if (available) {
            return port;
        }
    }
    // 如果都不可用，返回一个随机端口
    return startPort + Math.floor(Math.random() * 10000);
}

/**
 * 查找可用的 UDP 端口
 * @param {number} startPort - 起始端口
 * @param {number} maxAttempts - 最大尝试次数，默认 100
 * @param {string} host - 绑定地址
 * @returns {Promise<number>} - 返回可用端口号
 */
async function findAvailableUdpPort(startPort, maxAttempts = 100, host = '0.0.0.0') {
    for (let port = startPort; port < startPort + maxAttempts; port++) {
        const available = await isUdpPortAvailable(port, host);
        if (available) {
            return port;
        }
    }
    // 如果都不可用，返回一个随机端口
    return startPort + Math.floor(Math.random() * 10000);
}

/**
 * 端口避让配置
 */
const PORT_CONFIGS = {
    // 协调者 HTTP 服务
    COORDINATOR_HTTP: {
        start: 3000,
        maxAttempts: 20,
        env: 'PTP_PORT',
        type: 'tcp',
        description: '协调者 HTTP API'
    },
    
    // 协调者 UDP 广播监听
    COORDINATOR_UDP: {
        start: 12345,
        maxAttempts: 20,
        env: 'PTP_UDP_PORT',
        type: 'udp',
        description: '协调者 UDP 广播监听'
    },
    
    // 协调者 UDP 响应端口
    COORDINATOR_UDP_RESPONSE: {
        start: 12347,
        maxAttempts: 20,
        env: 'PTP_UDP_RESPONSE_PORT',
        type: 'udp',
        description: '协调者 UDP 响应端口'
    },
    
    // PTP Agent HTTP 服务
    AGENT_HTTP: {
        start: 28882,
        maxAttempts: 100,
        env: 'PTP_AGENT_PORT',
        type: 'tcp',
        description: 'PTP Agent HTTP 服务'
    },
    
    // PTP Agent UDP 广播
    AGENT_UDP: {
        start: 12345,
        maxAttempts: 100,
        env: 'PTP_AGENT_UDP_PORT',
        type: 'udp',
        description: 'PTP Agent UDP 广播'
    },
    
    // OpenClaw 网关端口范围
    OPENCLAW_GATEWAY: {
        start: 26660,
        maxAttempts: 100,
        env: 'OPENCLAW_PORT',
        type: 'tcp',
        description: 'OpenClaw Gateway'
    },
    
    // PTP 客户端端口范围
    PTP_CLIENT: {
        start: 28880,
        maxAttempts: 120,
        env: 'PTP_CLIENT_PORT',
        type: 'tcp',
        description: 'PTP 客户端'
    }
};

/**
 * 获取端口配置
 * @param {string} configName - 配置名称
 * @returns {object}
 */
function getPortConfig(configName) {
    return PORT_CONFIGS[configName] || null;
}

/**
 * 自动查找可用端口
 * @param {string} configName - 配置名称
 * @returns {Promise<number>}
 */
async function findAvailablePort(configName) {
    const config = PORT_CONFIGS[configName];
    if (!config) {
        throw new Error(`未知的端口配置: ${configName}`);
    }
    
    // 如果有环境变量，优先使用
    const envPort = process.env[config.env];
    if (envPort) {
        const port = parseInt(envPort, 10);
        if (!isNaN(port)) {
            const available = config.type === 'tcp' 
                ? await isTcpPortAvailable(port)
                : await isUdpPortAvailable(port);
            if (available) {
                return port;
            }
            console.warn(`⚠️ 环境变量 ${config.env}=${port} 端口被占用，尝试自动避让`);
        }
    }
    
    // 自动查找
    const finder = config.type === 'tcp' ? findAvailableTcpPort : findAvailableUdpPort;
    return finder(config.start, config.maxAttempts);
}

module.exports = {
    isTcpPortAvailable,
    isUdpPortAvailable,
    findAvailableTcpPort,
    findAvailableUdpPort,
    findAvailablePort,
    getPortConfig,
    PORT_CONFIGS
};