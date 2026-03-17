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
const { CoordinatorDashboard } = require('./coordinator-dashboard');
const { BidirectionalBroadcastListener } = require('./bidirectional-listener');
const { findAvailablePort, findAvailableTcpPort, PORT_CONFIGS } = require('./port-utils');

const app = express();
let PORT = null; // 将在启动时动态分配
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

// 创建仪表盘实例（高级功能）
let dashboard = null;

// 创建广播监听器（被动发现客户端）
let broadcastListener = null;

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

// ========== 广播发现的客户端 API ==========

// 获取通过广播发现的客户端
app.get('/api/discovery/broadcast', (req, res) => {
    if (!broadcastListener) {
        return res.status(503).json({ error: 'Broadcast listener not initialized' });
    }
    const clients = broadcastListener.getDiscoveredClients();
    res.json({ 
        success: true, 
        count: clients.length,
        data: clients 
    });
});

// 手动触发查询某个广播发现的客户端
app.post('/api/discovery/query/:clientId', async (req, res) => {
    if (!broadcastListener) {
        return res.status(503).json({ error: 'Broadcast listener not initialized' });
    }
    
    const client = broadcastListener.discoveredClients.get(req.params.clientId);
    if (!client) {
        return res.status(404).json({ error: 'Client not found' });
    }
    
    const status = await broadcastListener.queryClient(client);
    res.json({ success: true, data: status });
});

// ========== 广播日志 API ==========

// 获取广播日志
app.get('/api/broadcast/logs', (req, res) => {
    if (!broadcastListener) {
        return res.status(503).json({ error: 'Broadcast listener not initialized' });
    }
    
    const options = {
        direction: req.query.direction,
        sourceType: req.query.sourceType,
        type: req.query.type,
        limit: parseInt(req.query.limit) || 100,
        offset: parseInt(req.query.offset) || 0
    };
    
    const result = broadcastListener.getLogs(options);
    res.json({ success: true, data: result });
});

// 获取广播统计
app.get('/api/broadcast/stats', (req, res) => {
    if (!broadcastListener) {
        return res.status(503).json({ error: 'Broadcast listener not initialized' });
    }
    
    const stats = broadcastListener.getStats();
    res.json({ success: true, data: stats });
});

// 清空广播日志
app.post('/api/broadcast/logs/clear', (req, res) => {
    if (!broadcastListener) {
        return res.status(503).json({ error: 'Broadcast listener not initialized' });
    }
    
    broadcastListener.logger.clear();
    res.json({ success: true, message: 'Logs cleared' });
});

// ========== 协调者高级功能 API ==========

// 1. 仪表盘数据
app.get('/api/dashboard', (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    res.json({ success: true, data: dashboard.getDashboard() });
});

// 2. 全局配置管理
app.get('/api/config/global', (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    res.json({ success: true, data: dashboard.getAllGlobalConfig() });
});

app.post('/api/config/global', async (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    try {
        const { key, value } = req.body;
        const result = await dashboard.setGlobalConfig(key, value);
        res.json(result);
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// 3. 任务调度
app.post('/api/tasks', async (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    try {
        const result = await dashboard.submitTask(req.body);
        res.json({ success: true, data: result });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.get('/api/tasks', (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    res.json({ 
        success: true, 
        data: dashboard.taskQueue 
    });
});

// 4. API 聚合网关
app.post('/api/gateway/*', async (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    const path = req.params[0];
    const result = await dashboard.routeApiRequest(path, req.body);
    res.json(result);
});

// 5. 日志查询
app.get('/api/logs', (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    const options = {
        level: req.query.level,
        instanceId: req.query.instanceId,
        limit: parseInt(req.query.limit) || 100
    };
    res.json({ 
        success: true, 
        data: dashboard.getLogs(options) 
    });
});

// 6. 健康检查
app.get('/api/health/detailed', (req, res) => {
    if (!dashboard) {
        return res.status(503).json({ error: 'Dashboard not initialized' });
    }
    const instances = Array.from(coordinator.instances.values());
    const healthReport = instances.map(i => ({
        id: i.instance_id,
        name: i.name,
        healthy: dashboard.checkInstanceHealth(i),
        lastHeartbeat: i.last_heartbeat,
        status: i.status
    }));
    
    res.json({ 
        success: true, 
        data: healthReport 
    });
});

app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        service: 'pokemon-terminal-protocol',
        timestamp: new Date().toISOString()
    });
});

// 启动服务
async function start() {
    // ========== 端口避让启动 ==========
    
    // 1. 分配 HTTP API 端口
    PORT = await findAvailablePort('COORDINATOR_HTTP');
    console.log(`🔌 HTTP API 端口: ${PORT}`);
    
    // 2. 加载集群状态
    await coordinator.loadState();
    
    // 初始化仪表盘
    dashboard = new CoordinatorDashboard(coordinator);
    console.log('📊 Dashboard 仪表盘已启动');
    
    // 3. 初始化双向广播监听器（带端口避让）
    broadcastListener = new BidirectionalBroadcastListener();
    const broadcastPorts = await broadcastListener.startWithPortAvoidance();
    
    // 监听广播发现的事件
    broadcastListener.on('clientDiscovered', (client) => {
        console.log(`🔔 广播发现新客户端: ${client.name} (${client.ip}:${client.port}, 来源: ${client.sourceType})`);
        
        // 标记为广播发现并保存来源
        coordinator.instances.set(client.id, {
            instance_id: client.id,
            name: client.name,
            port: client.port,
            workspace: '/app/workspace',
            host_workspace: null,
            role: client.role,
            capabilities: client.capabilities,
            registered_at: new Date().toISOString(),
            last_heartbeat: Date.now(),
            discoveredVia: 'broadcast',
            sourceType: client.sourceType  // 标记来源（container/host）
        });
        
        // 推送更新到所有节点
        coordinator.pushToAllInstances();
    });
    
    broadcastListener.on('clientOffline', (client) => {
        console.log(`💀 广播客户端离线: ${client.name}`);
    });
    
    // 监听广播日志事件（实时推送）
    broadcastListener.logger.on('log', (logEntry) => {
        // 可以在这里添加 WebSocket 推送
        console.log(`📝 广播日志 [${logEntry.direction}]: ${logEntry.type} from ${logEntry.sourceType}`);
    });
    
    console.log(`📡 双向广播监听已启动（容器 UDP ${broadcastPorts.container}, 宿主机 UDP ${broadcastPorts.host}）`);
    
    // 监听仪表盘事件
    dashboard.on('configChanged', ({ key, value }) => {
        console.log(`🌍 全局配置变更: ${key} = ${JSON.stringify(value)}`);
    });
    
    dashboard.on('failover', ({ from, to }) => {
        console.log(`🔄 故障转移: ${from.name} → ${to.name}`);
    });
    
    dashboard.on('taskAssigned', ({ task, instance }) => {
        console.log(`🎯 任务已分配: ${task.id} → ${instance.name}`);
    });
    
    // 4. 启动 HTTP 服务
    app.listen(PORT, () => {
        console.log('🌟 Pokemon Terminal Protocol v2.5.0');
        console.log(`📡 Coordinator: http://localhost:${PORT}`);
        console.log(`📊 Dashboard: http://localhost:${PORT}/api/dashboard`);
        console.log(`📡 Broadcast: Container UDP ${broadcastPorts.container}, Host UDP ${broadcastPorts.host}`);
        console.log(`📝 Broadcast Logs: http://localhost:${PORT}/api/broadcast/logs`);
        console.log('🔗 等待神奇宝贝连接（主动注册 + 被动广播发现 + 双向监听）...');
    });
}

start().catch(console.error);
