/**
 * UDP Broadcast Listener
 * UDP 广播监听模块 - 被动发现客户端
 * 
 * 功能：
 * 1. 监听客户端的 UDP 广播
 * 2. 收集广播中的端口和名字信息
 * 3. 反向建立连接
 */

const dgram = require('dgram');
const EventEmitter = require('events');

const BROADCAST_PORT = 12345;  // 客户端广播端口
const LISTENER_PORT = 12346;   // 协调者监听端口（可选）

class BroadcastListener extends EventEmitter {
    constructor() {
        super();
        this.socket = null;
        this.discoveredClients = new Map();  // 发现的客户端
        this.isRunning = false;
    }

    /**
     * 启动广播监听
     */
    start() {
        if (this.isRunning) return;
        
        this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        
        this.socket.on('error', (err) => {
            console.error('❌ 广播监听错误:', err.message);
        });

        this.socket.on('message', (msg, rinfo) => {
            this.handleBroadcast(msg, rinfo);
        });

        // 绑定到广播端口，监听所有客户端广播
        this.socket.bind(BROADCAST_PORT, () => {
            // 加入多播组（如果客户端使用多播）
            try {
                this.socket.addMembership('239.255.255.250');
            } catch (err) {
                // 如果不是多播，忽略错误
            }
            
            console.log(`📡 广播监听启动，端口 ${BROADCAST_PORT}`);
            console.log('👂 等待客户端广播...');
        });

        this.isRunning = true;
        
        // 定期清理过期客户端
        setInterval(() => this.cleanup(), 60000);
    }

    /**
     * 处理收到的广播
     */
    handleBroadcast(msg, rinfo) {
        try {
            const data = JSON.parse(msg.toString());
            
            // 处理API配置广播
            if (data.type === 'PTP_API_CONFIG') {
                this.handleApiConfig(data, rinfo);
                return;
            }
            
            // 只处理客户端广播
            if (data.type !== 'PTP_BROADCAST' && data.type !== 'PTP_HELLO') return;
            
            const clientInfo = {
                id: data.id,
                name: data.name,
                port: data.port,
                ip: rinfo.address,
                broadcastPort: rinfo.port,
                role: data.role || 'worker',
                capabilities: data.capabilities || [],
                hostname: data.hostname,
                lastSeen: Date.now()
            };
            
            // 检查是否是新客户端
            const isNew = !this.discoveredClients.has(data.id);
            
            // 更新客户端信息
            this.discoveredClients.set(data.id, clientInfo);
            
            if (isNew) {
                console.log(`🔔 发现新客户端: ${data.name} @ ${rinfo.address}:${data.port}`);
                
                // 触发新客户端发现事件
                this.emit('clientDiscovered', clientInfo);
                
                // 反向发送确认（告诉客户端我已收到）
                this.sendAck(clientInfo);
            } else {
                console.log(`💓 收到心跳: ${data.name}`);
            }
            
        } catch (err) {
            // 忽略非 JSON 消息
        }
    }

    /**
     * 处理API配置广播
     */
    handleApiConfig(data, rinfo) {
        console.log(`📦 收到API配置广播 from ${data.sender?.name || 'unknown'} (${data.apis?.length || 0}个API)`);
        
        // 触发API配置接收事件
        this.emit('apiConfigReceived', {
            sender: data.sender,
            apis: data.apis,
            timestamp: data.timestamp,
            sourceIp: rinfo.address
        });
    }

    /**
     * 反向发送确认给客户端，并请求API配置
     */
    sendAck(clientInfo) {
        const ackMessage = JSON.stringify({
            type: 'PTP_ACK',
            coordinator: '妙蛙种子',
            coordinatorPort: 3001,
            message: '收到广播，已加入集群',
            requestApiConfig: true,  // 请求客户端发送API配置
            timestamp: Date.now()
        });
        
        const buffer = Buffer.from(ackMessage);
        
        // 发送确认到客户端的广播端口
        this.socket.send(buffer, clientInfo.broadcastPort, clientInfo.ip, (err) => {
            if (err) {
                console.error(`❌ 发送确认到 ${clientInfo.name} 失败:`, err.message);
            } else {
                console.log(`✅ 已确认: ${clientInfo.name}，等待API配置...`);
            }
        });
    }

    /**
     * 主动查询客户端（反向连接）
     */
    async queryClient(clientInfo) {
        try {
            // 这里可以通过 HTTP 主动连接客户端获取更多信息
            const http = require('http');
            
            return new Promise((resolve, reject) => {
                const req = http.get(`http://${clientInfo.ip}:${clientInfo.port}/api/status`, (res) => {
                    let data = '';
                    res.on('data', chunk => data += chunk);
                    res.on('end', () => {
                        try {
                            const status = JSON.parse(data);
                            resolve(status);
                        } catch (err) {
                            reject(err);
                        }
                    });
                });
                
                req.on('error', reject);
                req.setTimeout(5000, () => {
                    req.destroy();
                    reject(new Error('Timeout'));
                });
            });
        } catch (err) {
            console.error(`❌ 查询 ${clientInfo.name} 失败:`, err.message);
            return null;
        }
    }

    /**
     * 获取所有发现的客户端
     */
    getDiscoveredClients() {
        return Array.from(this.discoveredClients.values());
    }

    /**
     * 清理过期客户端
     */
    cleanup() {
        const now = Date.now();
        for (const [id, client] of this.discoveredClients) {
            if (now - client.lastSeen > 120000) {  // 2分钟无响应
                console.log(`💀 客户端离线: ${client.name}`);
                this.discoveredClients.delete(id);
                this.emit('clientOffline', client);
            }
        }
    }

    /**
     * 停止监听
     */
    stop() {
        if (!this.isRunning) return;
        
        if (this.socket) {
            this.socket.close();
        }
        
        this.isRunning = false;
        console.log('📡 广播监听已停止');
    }
}

module.exports = { BroadcastListener, BROADCAST_PORT };
