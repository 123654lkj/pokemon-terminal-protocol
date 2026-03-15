/**
 * Pokemon Terminal Protocol v1.0
 * 神奇宝贝终端协议 - 协调者（Coordinator）
 * 
 * 功能：
 * 1. 接收神奇宝贝注册
 * 2. 维护集群状态
 * 3. 推送 peers.json 到所有节点
 * 4. 故障检测与清理
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = process.env.PTP_PORT || 3000;
const DATA_DIR = process.env.PTP_DATA_DIR || './data';

// 工作目录映射配置
const WORKSPACE_MAP = JSON.parse(process.env.PTP_WORKSPACE_MAP || '{}');

app.use(cors());
app.use(express.json());

/**
 * 标准化路径（将反斜杠转为正斜杠）
 */
function normalizePath(p) {
    if (!p) return p;
    return p.replace(/\\/g, '/');
}

/**
 * 集群协调器类
 */
class PokemonCoordinator {
    constructor() {
        this.instances = new Map();
        this.stateFile = path.join(DATA_DIR, 'cluster.json');
        this.initCleanupTask();
    }

    /**
     * 注册新神奇宝贝
     */
    async register(instanceInfo) {
        const { instance_id, host_workspace } = instanceInfo;
        
        this.instances.set(instance_id, {
            ...instanceInfo,
            registered_at: new Date().toISOString(),
            last_heartbeat: Date.now()
        });

        console.log(`🆕 新神奇宝贝加入: ${instance_id}`);

        await this.saveState();
        await this.pushToAll();

        return {
            success: true,
            coordinator: 'Pokemon Terminal Protocol',
            peers: this.getPeersList(),
            message: '注册成功，已同步到所有节点'
        };
    }

    /**
     * 心跳续约
     */
    heartbeat(instanceId) {
        const instance = this.instances.get(instanceId);
        if (instance) {
            instance.last_heartbeat = Date.now();
            return { success: true };
        }
        return { success: false, error: '实例未注册' };
    }

    /**
     * 推送 peers.json 到所有实例
     */
    async pushToAll() {
        const peersData = {
            coordinator: {
                name: 'PTP Coordinator',
                url: `http://localhost:${PORT}`,
                type: 'coordinator'
            },
            updated_at: new Date().toISOString(),
            instances: Array.from(this.instances.values()).map(i => ({
                id: i.instance_id,
                name: i.name,
                port: i.port,
                workspace: i.workspace,
                host_workspace: i.host_workspace,
                role: i.role,
                capabilities: i.capabilities,
                status: this.isAlive(i) ? 'online' : 'offline',
                registered_at: i.registered_at
            }))
        };

        const writes = [];
        for (const [id, info] of this.instances) {
            let workspacePath = normalizePath(info.host_workspace);
            
            // 应用路径映射
            for (const [hostPath, containerPath] of Object.entries(WORKSPACE_MAP)) {
                const normalizedHostPath = normalizePath(hostPath);
                if (workspacePath && workspacePath.startsWith(normalizedHostPath)) {
                    workspacePath = containerPath;
                    break;
                }
            }
            
            if (workspacePath) {
                const peersFile = path.join(workspacePath, 'peers.json');
                writes.push(
                    fs.writeFile(peersFile, JSON.stringify(peersData, null, 2))
                        .then(() => console.log(`📤 已推送到 ${id}`))
                        .catch(err => console.error(`❌ 推送到 ${id} 失败:`, err.message))
                );
            }
        }
        
        await Promise.all(writes);
    }

    /**
     * 检查实例是否存活（90秒超时）
     */
    isAlive(instance) {
        return Date.now() - instance.last_heartbeat < 90000;
    }

    /**
     * 获取在线实例列表
     */
    getPeersList() {
        return Array.from(this.instances.values())
            .filter(i => this.isAlive(i))
            .map(i => ({
                id: i.instance_id,
                name: i.name,
                port: i.port,
                workspace: i.workspace,
                role: i.role,
                status: 'online'
            }));
    }

    /**
     * 保存集群状态
     */
    async saveState() {
        await fs.mkdir(DATA_DIR, { recursive: true });
        await fs.writeFile(
            this.stateFile,
            JSON.stringify({
                updated_at: new Date().toISOString(),
                instances: Array.from(this.instances.entries())
            }, null, 2)
        );
    }

    /**
     * 加载集群状态
     */
    async loadState() {
        try {
            const data = await fs.readFile(this.stateFile, 'utf8');
            const parsed = JSON.parse(data);
            this.instances = new Map(parsed.instances || []);
            console.log(`🔄 恢复 ${this.instances.size} 个实例`);
        } catch (err) {
            console.log('🆕 新集群');
        }
    }

    /**
     * 清理离线实例
     */
    async cleanup() {
        let changed = false;
        for (const [id, info] of this.instances) {
            if (!this.isAlive(info)) {
                console.log(`💀 ${id} 离线`);
                this.instances.delete(id);
                changed = true;
            }
        }
        if (changed) {
            await this.saveState();
            await this.pushToAll();
        }
    }

    /**
     * 启动定时清理任务
     */
    initCleanupTask() {
        setInterval(() => this.cleanup(), 30000);
    }

    /**
     * 获取集群状态
     */
    getStatus() {
        return {
            coordinator: 'PTP v1.0',
            instance_count: this.instances.size,
            online_count: this.getPeersList().length,
            instances: this.getPeersList()
        };
    }
}

// 创建协调器实例
const coordinator = new PokemonCoordinator();

// API 路由
app.post('/api/cluster/register', async (req, res) => {
    try {
        const result = await coordinator.register(req.body);
        res.json(result);
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/cluster/heartbeat', (req, res) => {
    const result = coordinator.heartbeat(req.body.instance_id);
    res.json(result);
});

app.get('/api/cluster/status', (req, res) => {
    res.json({ success: true, data: coordinator.getStatus() });
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'pokemon-terminal-protocol' });
});

// 启动服务
async function start() {
    await coordinator.loadState();
    
    app.listen(PORT, () => {
        console.log('🌟 Pokemon Terminal Protocol v1.0');
        console.log(`📡 Coordinator: http://localhost:${PORT}`);
        console.log('🔗 等待神奇宝贝连接...');
    });
}

start().catch(console.error);
