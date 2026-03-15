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
const { getOpenClawPort, getOpenClawWorkspace, getOpenClawPersonaName } = require('./openclaw-config');
const { LanDiscovery } = require('./lan-discovery');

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
        this.coordinatorUrl = config.coordinatorUrl || 'http://localhost:3000';
        this.capabilities = config.capabilities || ['chat'];
        this.role = config.role || 'worker';
        this.hostWorkspace = config.hostWorkspace;
        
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
        
        // 启动局域网发现（如果启用）
        if (this.lanDiscovery) {
            this.lanDiscovery.start();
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
     * 停止客户端
     */
    stop() {
        console.log(`👋 ${this.name} 断开连接`);
        if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
        if (this.watchTimer) clearInterval(this.watchTimer);
        
        // 停止局域网发现
        if (this.lanDiscovery) {
            this.lanDiscovery.stop();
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
        coordinatorUrl: process.env.POKEMON_COORDINATOR_URL || 'http://localhost:3000',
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
