/**
 * Pokemon Terminal Protocol v1.0
 * 神奇宝贝终端协议 - 客户端（Client）
 * 
 * 功能：
 * 1. 向协调者注册
 * 2. 定期发送心跳
 * 3. 接收并监听 peers.json 变更
 * 4. 自动读取 OpenClaw 配置
 */

const fs = require('fs').promises;
const path = require('path');
const dgram = require('dgram');
const os = require('os');
const { getOpenClawPort, getOpenClawWorkspace, getOpenClawPersonaName } = require('./openclaw-config');
const { LanDiscovery } = require('./lan-discovery');
const { PTPWebDashboard } = require('./web-dashboard');

// 广播配置
const BROADCAST_ADDR = '255.255.255.255';
const BROADCAST_PORT = 12345;
const BROADCAST_INTERVAL = 30000; // 30秒广播一次

class PokemonClient {
    constructor(config) {
        // 自动读取 OpenClaw 配置（如果没有手动指定）
        const openclawPort = getOpenClawPort();
        const openclawWorkspace = getOpenClawWorkspace();
        const openclawName = getOpenClawPersonaName();
        
        this.id = config.id || `pokemon-${Date.now()}`;
        // 优先使用传入的名称，否则使用 OpenClaw 人设名称，最后使用默认
        this.name = config.name || openclawName || '神奇宝贝';
        // 优先使用传入的端口，否则使用 OpenClaw 端口，最后使用默认
        this.port = config.port || openclawPort || 18001;
        this.workspace = config.workspace || openclawWorkspace || '/app/workspace';
        // 默认连接到 Docker 里的妙蛙种子协调者
        this.coordinatorUrl = config.coordinatorUrl || process.env.COORDINATOR_URL || 'http://172.21.0.1:3001';
        this.capabilities = config.capabilities || ['chat'];
        this.role = config.role || 'worker';
        this.hostWorkspace = config.hostWorkspace;
        
        // 广播配置
        this.enableBroadcast = config.enableBroadcast !== false;
        this.broadcastSocket = null;
        this.broadcastTimer = null;
        
        this.peersFile = path.join(this.workspace, 'peers.json');
        this.isRegistered = false;
        this.heartbeatTimer = null;
        this.watchTimer = null;
        
        // 局域网发现（可选）
        this.lanDiscovery = null;
        if (config.enableLanDiscovery !== false) {
            this.lanDiscovery = new LanDiscovery({
                id: this.id,
                name: this.name,
                port: this.port,
                role: this.role,
                capabilities: this.capabilities
            });
            
            // 当发现新节点时的回调
            this.lanDiscovery.onNodeDiscovered = (node) => {
                console.log(`🎯 通过 LAN 发现: ${node.name} (${node.ip}:${node.port})`);
            };
        }
    }

    /**
     * 启动客户端
     */
    async start() {
        console.log(`⚡ ${this.name} (${this.id}) 启动...`);
        console.log(`🔌 工作目录: ${this.workspace}`);
        console.log(`🎯 协调中心: ${this.coordinatorUrl}`);
        
        // 启动 Web 控制面板
        this.webDashboard = new PTPWebDashboard(this, this.port);
        this.webDashboard.start();
        
        // 启动局域网发现（如果启用）
        if (this.lanDiscovery) {
            this.lanDiscovery.start();
        }
        
        // 启动广播发送（如果启用）
        if (this.enableBroadcast) {
            this.startBroadcast();
        }

        await this.ensureWorkspace();
        await this.register();
        this.startHeartbeat();
        this.watchPeersFile();
    }

    /**
     * 确保工作目录存在
     */
    async ensureWorkspace() {
        await fs.mkdir(this.workspace, { recursive: true });
    }

    /**
     * 向协调者注册
     */
    async register() {
        try {
            const response = await fetch(`${this.coordinatorUrl}/api/cluster/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    instance_id: this.id,
                    name: this.name,
                    port: this.port,
                    workspace: this.workspace,
                    host_workspace: this.hostWorkspace,
                    role: this.role,
                    capabilities: this.capabilities
                })
            });
            
            const result = await response.json();
            if (result.success) {
                this.isRegistered = true;
                console.log(`🎉 注册成功！${result.coordinator}`);
                console.log(`👥 集群伙伴: ${result.peers.length} 个`);
            }
        } catch (err) {
            console.error('❌ 注册失败:', err.message);
            setTimeout(() => this.register(), 5000);
        }
    }

    /**
     * 启动心跳
     */
    startHeartbeat() {
        this.heartbeatTimer = setInterval(async () => {
            if (!this.isRegistered) return;

            try {
                const response = await fetch(`${this.coordinatorUrl}/api/cluster/heartbeat`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ instance_id: this.id })
                });
                
                const result = await response.json();
                if (!result.success) {
                    console.warn('⚠️ 心跳失败，重新注册...');
                    this.isRegistered = false;
                    await this.register();
                }
            } catch (err) {
                console.error('💔 心跳失败:', err.message);
            }
        }, 30000);
    }

    /**
     * 监听 peers.json 变更
     */
    watchPeersFile() {
        let lastMtime = 0;
        
        this.watchTimer = setInterval(async () => {
            try {
                const stat = await fs.stat(this.peersFile);
                if (stat.mtimeMs > lastMtime) {
                    lastMtime = stat.mtimeMs;
                    const data = await fs.readFile(this.peersFile, 'utf8');
                    const peers = JSON.parse(data);
                    console.log(`🔄 集群更新: ${peers.instances.length} 个实例`);
                }
            } catch (err) {
                // 文件不存在，忽略
            }
        }, 5000);
    }

    /**
     * 获取当前同伴列表
     */
    async getPeers() {
        try {
            const data = await fs.readFile(this.peersFile, 'utf8');
            return JSON.parse(data);
        } catch (err) {
            return null;
        }
    }

    /**
     * 启动 UDP 广播发送
     */
    startBroadcast() {
        this.broadcastSocket = dgram.createSocket('udp4');
        
        this.broadcastSocket.on('error', (err) => {
            console.error('❌ 广播发送错误:', err.message);
        });
        
        // 绑定到一个随机端口
        this.broadcastSocket.bind(() => {
            // 设置广播权限
            this.broadcastSocket.setBroadcast(true);
            
            console.log(`📢 UDP 广播发送已启动`);
            
            // 立即广播一次
            this.sendBroadcast();
            
            // 定期广播
            this.broadcastTimer = setInterval(() => {
                this.sendBroadcast();
            }, BROADCAST_INTERVAL);
        });
    }

    /**
     * 发送广播包 - 同时发送到容器网络和宿主机
     */
    sendBroadcast() {
        const message = JSON.stringify({
            type: 'PTP_BROADCAST',
            id: this.id,
            name: this.name,
            port: this.port,
            role: this.role,
            capabilities: this.capabilities,
            timestamp: Date.now(),
            hostname: os.hostname(),
            addresses: this.getLocalAddresses()
        });
        
        const buffer = Buffer.from(message);
        
        // 1. 发送到容器网络的多播地址
        this.broadcastSocket.send(buffer, BROADCAST_PORT, BROADCAST_ADDR, (err) => {
            if (err) {
                console.error('❌ 容器广播失败:', err.message);
            }
        });
        
        // 2. 发送到宿主机的广播地址（让宿主机也能收到）
        // 注意：Docker Desktop for Windows 使用虚拟机，广播无法穿透
        // 这里尝试发送到宿主机的子网广播地址
        const hostTargets = [
            'host.docker.internal',  // Docker Desktop (Windows/Mac)
            '192.168.65.254',        // Docker Desktop Windows 宿主机 IP
            '192.168.31.255',        // 宿主机以太网广播地址
            '172.19.83.255',         // 宿主机 WiFi 广播地址
            '255.255.255.255'        // 全局广播
        ];
        
        hostTargets.forEach(target => {
            this.broadcastSocket.send(buffer, BROADCAST_PORT, target, (err) => {
                // 忽略错误，因为某些地址可能不可达
            });
        });
        
        console.log(`📢 广播: ${this.name} (${this.port})`);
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
     * 停止客户端
     */
    stop() {
        console.log(`👋 ${this.name} 断开连接`);
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        if (this.watchTimer) clearInterval(this.watchTimer);
        
        // 停止广播
        if (this.broadcastTimer) {
            clearInterval(this.broadcastTimer);
        }
        if (this.broadcastSocket) {
            this.broadcastSocket.close();
        }
        
        // 停止局域网发现
        if (this.lanDiscovery) {
            this.lanDiscovery.stop();
        }
        
        // 停止 Web 控制面板
        if (this.webDashboard) {
            this.webDashboard.stop();
        }
    }

    /**
     * 获取局域网发现的节点列表
     */
    getLanNodes() {
        if (this.lanDiscovery) {
            return this.lanDiscovery.getDiscoveredNodes();
        }
        return [];
    }

    /**
     * 通过名称查找局域网节点
     */
    findLanNode(name) {
        if (this.lanDiscovery) {
            return this.lanDiscovery.findNodeByName(name);
        }
        return null;
    }
}

// 从环境变量或 OpenClaw 配置读取
function createClientFromEnv() {
    // 自动检测 OpenClaw 配置
    const openclawPort = getOpenClawPort();
    const openclawWorkspace = getOpenClawWorkspace();
    const openclawName = getOpenClawPersonaName();
    
    return new PokemonClient({
        id: process.env.POKEMON_ID,
        // 优先级：环境变量 > OpenClaw 人设 > 默认值
        name: process.env.POKEMON_NAME || openclawName || '皮卡丘',
        // 优先级：环境变量 > OpenClaw 自动检测 > 默认值
        port: parseInt(process.env.POKEMON_PORT) || openclawPort || 18001,
        workspace: process.env.POKEMON_WORKSPACE || openclawWorkspace || '/app/workspace',
        hostWorkspace: process.env.POKEMON_HOST_WORKSPACE,
        coordinatorUrl: process.env.POKEMON_COORDINATOR_URL || process.env.COORDINATOR_URL || 'http://172.21.0.1:3001',
        role: process.env.POKEMON_ROLE || 'worker',
        capabilities: process.env.POKEMON_CAPABILITIES?.split(',') || ['chat']
    });
}

// 导出
module.exports = { PokemonClient, createClientFromEnv };

// 直接运行
if (require.main === module) {
    const client = createClientFromEnv();
    
    client.start().catch(err => {
        console.error('💥 启动失败:', err);
        process.exit(1);
    });

    process.on('SIGTERM', () => client.stop());
    process.on('SIGINT', () => client.stop());
}
