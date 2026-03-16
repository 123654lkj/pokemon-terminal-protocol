/**
 * LAN Discovery Module
 * 局域网广播发现模块
 * 
 * 功能：
 * 1. UDP 多播广播自己的存在
 * 2. 接收其他节点的广播
 * 3. 维护局域网节点列表
 * 4. 自动检测端口占用并灵活切换
 */

const dgram = require('dgram');
const os = require('os');

// 多播配置
const MULTICAST_ADDR = '239.255.255.250';  // SSDP 标准多播地址
const DEFAULT_PORT = 12345;                // PTP 默认端口
const PORT_RANGE_START = 12345;            // 端口范围起始
const PORT_RANGE_END = 12499;  // 支持 100+ 实例              // 端口范围结束
const BROADCAST_INTERVAL = 30000;          // 30秒广播一次
const NODE_TIMEOUT = 90000;                // 90秒无响应视为离线

class LanDiscovery {
    constructor(nodeInfo) {
        this.id = nodeInfo.id;
        this.name = nodeInfo.name;
        this.port = nodeInfo.port;
        this.role = nodeInfo.role || 'worker';
        this.capabilities = nodeInfo.capabilities || ['chat'];
        
        this.socket = null;
        this.nodes = new Map();  // 发现的节点列表
        this.broadcastTimer = null;
        this.cleanupTimer = null;
        this.isRunning = false;
        this.actualPort = DEFAULT_PORT;  // 实际使用的端口
    }

    /**
     * 检测端口是否可用
     */
    async checkPortAvailable(port) {
        return new Promise((resolve) => {
            const testSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
            
            testSocket.on('error', (err) => {
                if (err.code === 'EADDRINUSE') {
                    resolve(false);
                } else {
                    resolve(false);
                }
            });
            
            testSocket.bind(port, () => {
                testSocket.close();
                resolve(true);
            });
        });
    }

    /**
     * 查找可用端口
     */
    async findAvailablePort() {
        // 首先尝试默认端口
        if (await this.checkPortAvailable(DEFAULT_PORT)) {
            return DEFAULT_PORT;
        }
        
        console.log(`⚠️ 端口 ${DEFAULT_PORT} 已被占用，尝试其他端口...`);
        
        // 尝试端口范围内的其他端口
        for (let port = PORT_RANGE_START + 1; port <= PORT_RANGE_END; port++) {
            if (await this.checkPortAvailable(port)) {
                console.log(`✅ 找到可用端口: ${port}`);
                return port;
            }
        }
        
        // 如果范围内都被占用，随机选择一个
        const randomPort = PORT_RANGE_END + Math.floor(Math.random() * 1000);
        console.log(`⚠️ 常用端口都被占用，使用随机端口: ${randomPort}`);
        return randomPort;
    }

    /**
     * 启动局域网发现
     */
    async start() {
        if (this.isRunning) return;
        
        // 检测并选择可用端口
        this.actualPort = await this.findAvailablePort();
        
        this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        
        this.socket.on('error', (err) => {
            console.error('❌ LAN Discovery 错误:', err.message);
            // 如果还是失败，尝试重新绑定其他端口
            if (err.code === 'EADDRINUSE') {
                this.restartWithNewPort();
            }
        });

        this.socket.on('message', (msg, rinfo) => {
            this.handleMessage(msg, rinfo);
        });

        this.socket.bind(this.actualPort, () => {
            // 加入多播组
            this.socket.addMembership(MULTICAST_ADDR);
            
            // 设置广播权限
            this.socket.setBroadcast(true);
            
            console.log(`📡 LAN Discovery 启动，监听 ${MULTICAST_ADDR}:${this.actualPort}`);
            
            // 立即广播一次
            this.broadcast();
            
            // 定期广播
            this.broadcastTimer = setInterval(() => this.broadcast(), BROADCAST_INTERVAL);
            
            // 定期清理离线节点
            this.cleanupTimer = setInterval(() => this.cleanup(), 30000);
        });

        this.isRunning = true;
    }

    /**
     * 端口占用时重启
     */
    async restartWithNewPort() {
        console.log('🔄 尝试重新绑定新端口...');
        this.stop();
        await new Promise(resolve => setTimeout(resolve, 1000));
        this.start();
    }

    /**
     * 广播自己的存在
     */
    broadcast() {
        const message = JSON.stringify({
            type: 'PTP_HELLO',
            id: this.id,
            name: this.name,
            port: this.port,
            discoveryPort: this.actualPort,  // 告诉别人我们用的发现端口
            role: this.role,
            capabilities: this.capabilities,
            timestamp: Date.now(),
            hostname: os.hostname(),
            addresses: this.getLocalAddresses()
        });

        const buffer = Buffer.from(message);
        
        // 发送到多播地址
        this.socket.send(buffer, this.actualPort, MULTICAST_ADDR, (err) => {
            if (err) {
                console.error('❌ 广播失败:', err.message);
            }
        });
        
        // 同时发送到默认端口（以便与使用默认端口的节点通信）
        if (this.actualPort !== DEFAULT_PORT) {
            this.socket.send(buffer, DEFAULT_PORT, MULTICAST_ADDR, () => {});
        }
    }

    /**
     * 处理收到的消息
     */
    handleMessage(msg, rinfo) {
        try {
            const data = JSON.parse(msg.toString());
            
            // 只处理 PTP 协议消息
            if (data.type !== 'PTP_HELLO') return;
            
            // 忽略自己
            if (data.id === this.id) return;
            
            // 更新或添加节点
            this.nodes.set(data.id, {
                id: data.id,
                name: data.name,
                port: data.port,
                discoveryPort: data.discoveryPort || DEFAULT_PORT,
                role: data.role,
                capabilities: data.capabilities,
                hostname: data.hostname,
                addresses: data.addresses,
                ip: rinfo.address,
                lastSeen: Date.now()
            });
            
            console.log(`🔍 发现节点: ${data.name} @ ${rinfo.address}:${data.port}`);
            
            // 触发回调（如果有）
            if (this.onNodeDiscovered) {
                this.onNodeDiscovered(this.nodes.get(data.id));
            }
            
        } catch (err) {
            // 忽略非 JSON 消息
        }
    }

    /**
     * 获取本地 IP 地址列表
     */
    getLocalAddresses() {
        const addresses = [];
        const interfaces = os.networkInterfaces();
        
        for (const name of Object.keys(interfaces)) {
            for (const iface of interfaces[name]) {
                // 只获取 IPv4 且非内部地址
                if (iface.family === 'IPv4' && !iface.internal) {
                    addresses.push(iface.address);
                }
            }
        }
        
        return addresses;
    }

    /**
     * 清理离线节点
     */
    cleanup() {
        const now = Date.now();
        for (const [id, node] of this.nodes) {
            if (now - node.lastSeen > NODE_TIMEOUT) {
                console.log(`💀 节点离线: ${node.name}`);
                this.nodes.delete(id);
            }
        }
    }

    /**
     * 获取发现的节点列表
     */
    getDiscoveredNodes() {
        return Array.from(this.nodes.values());
    }

    /**
     * 查找特定节点
     */
    findNodeByName(name) {
        for (const node of this.nodes.values()) {
            if (node.name === name) {
                return node;
            }
        }
        return null;
    }

    /**
     * 获取实际使用的端口
     */
    getActualPort() {
        return this.actualPort;
    }

    /**
     * 停止发现服务
     */
    stop() {
        if (!this.isRunning) return;
        
        if (this.broadcastTimer) {
            clearInterval(this.broadcastTimer);
        }
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
        }
        if (this.socket) {
            this.socket.close();
        }
        
        this.isRunning = false;
        console.log('📡 LAN Discovery 已停止');
    }
}

module.exports = { LanDiscovery, MULTICAST_ADDR, DEFAULT_PORT, PORT_RANGE_START, PORT_RANGE_END };