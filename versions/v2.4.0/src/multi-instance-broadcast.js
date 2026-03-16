/**
 * PTP 多实例广播服务
 * 广播本代理管理的所有 OpenClaw 实例
 */

const dgram = require('dgram');
const os = require('os');

const MULTICAST_ADDR = '239.255.255.250';
const DEFAULT_PORT = 12345;
const BROADCAST_INTERVAL = 30000;

class MultiInstanceBroadcast {
    constructor(instanceManager, options = {}) {
        this.instanceManager = instanceManager;
        this.port = options.port || DEFAULT_PORT;
        this.socket = null;
        this.timer = null;
        this.running = false;
    }

    /**
     * 启动广播
     */
    async start() {
        if (this.running) return;
        
        // 找可用端口
        this.port = await this.findAvailablePort(this.port);
        
        this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        
        this.socket.on('error', (err) => {
            console.error('❌ 广播错误:', err.message);
        });
        
        this.socket.bind(this.port, () => {
            this.socket.addMembership(MULTICAST_ADDR);
            this.socket.setBroadcast(true);
            console.log(`📡 多实例广播启动: ${MULTICAST_ADDR}:${this.port}`);
            
            // 立即广播一次
            this.broadcast();
            
            // 定期广播
            this.timer = setInterval(() => this.broadcast(), BROADCAST_INTERVAL);
        });
        
        this.running = true;
    }

    /**
     * 停止广播
     */
    stop() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        if (this.socket) {
            this.socket.close();
            this.socket = null;
        }
        this.running = false;
        console.log('📡 多实例广播已停止');
    }

    /**
     * 发送广播
     */
    broadcast() {
        const agentInfo = this.instanceManager.getAgentInfo();
        
        const message = JSON.stringify({
            type: 'PTP_MULTI_INSTANCE',
            version: '2.4.0',
            
            // 代理信息
            agent: {
                id: agentInfo.id,
                name: agentInfo.name,
                systemType: agentInfo.systemType,
                hostname: agentInfo.hostname,
                port: agentInfo.port
            },
            
            // 实例列表
            instances: agentInfo.instances,
            
            // 统计
            stats: {
                total: agentInfo.instanceCount,
                running: agentInfo.runningCount
            },
            
            // 元数据
            timestamp: Date.now(),
            addresses: this.getLocalAddresses()
        });
        
        const buffer = Buffer.from(message);
        
        this.socket.send(buffer, this.port, MULTICAST_ADDR, (err) => {
            if (err) {
                console.error('❌ 广播发送失败:', err.message);
            } else {
                console.log(`📡 广播: ${agentInfo.name} (${agentInfo.runningCount}/${agentInfo.instanceCount} 运行中)`);
            }
        });
    }

    /**
     * 找可用端口
     */
    async findAvailablePort(startPort) {
        for (let port = startPort; port < startPort + 100; port++) {
            const available = await this.checkPort(port);
            if (available) return port;
        }
        return startPort + Math.floor(Math.random() * 1000);
    }

    /**
     * 检查端口可用
     */
    checkPort(port) {
        return new Promise((resolve) => {
            const testSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
            testSocket.on('error', () => resolve(false));
            testSocket.bind(port, () => {
                testSocket.close();
                resolve(true);
            });
        });
    }

    /**
     * 获取本地地址
     */
    getLocalAddresses() {
        const addresses = [];
        const interfaces = os.networkInterfaces();
        
        for (const name of Object.keys(interfaces)) {
            for (const iface of interfaces[name]) {
                if (iface.family === 'IPv4' && !iface.internal) {
                    addresses.push(iface.address);
                }
            }
        }
        
        return addresses;
    }

    /**
     * 手动触发广播
     */
    broadcastNow() {
        if (this.running) {
            this.broadcast();
        }
    }
}

module.exports = { MultiInstanceBroadcast };