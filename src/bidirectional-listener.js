/**
 * Bidirectional Broadcast Listener
 * 双向广播监听模块
 * 
 * 功能：
 * 1. 监听容器网络的广播
 * 2. 通过端口映射监听宿主机网络的广播
 * 3. 记录所有广播日志
 */

const dgram = require('dgram');
const EventEmitter = require('events');
const { BroadcastLogger } = require('./broadcast-logger');

const BROADCAST_PORT = 12345;
const HOST_LISTEN_PORT = 12347;  // 宿主机监听端口

class BidirectionalBroadcastListener extends EventEmitter {
    constructor() {
        super();
        
        // 容器网络监听
        this.containerSocket = null;
        
        // 宿主机网络监听（通过端口映射）
        this.hostSocket = null;
        
        // 日志记录器
        this.logger = new BroadcastLogger();
        
        this.isRunning = false;
        this.discoveredClients = new Map();
    }

    /**
     * 启动双向监听
     */
    start() {
        if (this.isRunning) return;
        
        this.startContainerListener();
        this.startHostListener();
        
        this.isRunning = true;
        
        // 定期清理过期客户端
        setInterval(() => this.cleanup(), 60000);
        
        console.log('📡 双向广播监听已启动');
        console.log(`   容器网络: 端口 ${BROADCAST_PORT}`);
        console.log(`   宿主机网络: 端口 ${HOST_LISTEN_PORT}`);
    }

    /**
     * 启动容器网络监听
     */
    startContainerListener() {
        this.containerSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        
        this.containerSocket.on('error', (err) => {
            console.error('❌ 容器监听错误:', err.message);
        });

        this.containerSocket.on('message', (msg, rinfo) => {
            this.handleMessage(msg, rinfo, 'container');
        });

        this.containerSocket.bind(BROADCAST_PORT, () => {
            try {
                this.containerSocket.addMembership('239.255.255.250');
            } catch (err) {}
            
            console.log(`👂 容器网络监听: 端口 ${BROADCAST_PORT}`);
        });
    }

    /**
     * 启动宿主机网络监听
     */
    startHostListener() {
        this.hostSocket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        
        this.hostSocket.on('error', (err) => {
            console.error('❌ 宿主机监听错误:', err.message);
        });

        this.hostSocket.on('message', (msg, rinfo) => {
            this.handleMessage(msg, rinfo, 'host');
        });

        // 绑定到不同端口，通过 Docker 端口映射接收宿主机广播
        this.hostSocket.bind(HOST_LISTEN_PORT, () => {
            console.log(`👂 宿主机网络监听: 端口 ${HOST_LISTEN_PORT}`);
        });
    }

    /**
     * 处理收到的消息
     */
    handleMessage(msg, rinfo, sourceType) {
        try {
            const data = JSON.parse(msg.toString());
            
            // 记录日志
            this.logger.logReceived(data, {
                ip: rinfo.address,
                port: rinfo.port
            }, sourceType);
            
            // 触发事件
            this.emit('broadcast', {
                data,
                source: rinfo,
                sourceType,
                timestamp: Date.now()
            });

            // 处理客户端广播
            if (data.type === 'PTP_BROADCAST' || data.type === 'PTP_HELLO') {
                this.handleClientBroadcast(data, rinfo, sourceType);
            }
            
        } catch (err) {
            // 记录非 JSON 消息
            this.logger.logReceived({
                type: 'raw',
                raw: msg.toString('hex').substring(0, 100)
            }, {
                ip: rinfo.address,
                port: rinfo.port
            }, sourceType);
        }
    }

    /**
     * 处理客户端广播
     */
    handleClientBroadcast(data, rinfo, sourceType) {
        const clientInfo = {
            id: data.id,
            name: data.name,
            port: data.port,
            ip: rinfo.address,
            broadcastPort: rinfo.port,
            role: data.role || 'worker',
            capabilities: data.capabilities || [],
            hostname: data.hostname,
            sourceType: sourceType,
            lastSeen: Date.now()
        };
        
        const isNew = !this.discoveredClients.has(data.id);
        this.discoveredClients.set(data.id, clientInfo);
        
        if (isNew) {
            console.log(`🔔 [${sourceType}] 发现客户端: ${data.name} @ ${rinfo.address}:${data.port}`);
            this.emit('clientDiscovered', clientInfo);
            this.sendAck(clientInfo, sourceType);
        }
    }

    /**
     * 发送确认
     */
    sendAck(clientInfo, sourceType) {
        const ackMessage = JSON.stringify({
            type: 'PTP_ACK',
            coordinator: '妙蛙种子',
            coordinatorPort: 3001,
            message: '收到广播，已加入集群',
            timestamp: Date.now()
        });

        const buffer = Buffer.from(ackMessage);
        
        // 根据来源选择 socket
        const socket = sourceType === 'host' ? this.hostSocket : this.containerSocket;
        
        socket.send(buffer, clientInfo.broadcastPort, clientInfo.ip, (err) => {
            if (!err) {
                console.log(`✅ 已确认: ${clientInfo.name}`);
            }
        });
    }

    /**
     * 获取日志
     */
    getLogs(options) {
        return this.logger.getLogs(options);
    }

    /**
     * 获取统计
     */
    getStats() {
        return this.logger.getStats();
    }

    /**
     * 获取发现的客户端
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
            if (now - client.lastSeen > 120000) {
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
        if (this.containerSocket) {
            this.containerSocket.close();
        }
        if (this.hostSocket) {
            this.hostSocket.close();
        }
        this.isRunning = false;
        console.log('📡 双向广播监听已停止');
    }
}

module.exports = { BidirectionalBroadcastListener, BROADCAST_PORT, HOST_LISTEN_PORT };
