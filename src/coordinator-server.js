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
const { BroadcastListener, BROADCAST_PORT } = require('./broadcast-listener');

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
        this.apiConfigs = new Map();  // 存储接收到的API配置
        this.stateFile = path.join(DATA_DIR, 'cluster.json');
        this.apiConfigFile = path.join(DATA_DIR, 'api-configs.json');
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
        
        // 保存API配置
        const apiConfigsObj = {};
        for (const [key, value] of this.apiConfigs) {
            apiConfigsObj[key] = value;
        }
        await fs.writeFile(
            this.apiConfigFile,
            JSON.stringify({
                updated_at: new Date().toISOString(),
                configs: apiConfigsObj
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
        
        // 加载API配置
        try {
            const apiData = await fs.readFile(this.apiConfigFile, 'utf8');
            const parsed = JSON.parse(apiData);
            if (parsed.configs) {
                this.apiConfigs = new Map(Object.entries(parsed.configs));
                console.log(`🔄 恢复 ${this.apiConfigs.size} 个API配置`);
            }
        } catch (err) {
            // 没有API配置文件，忽略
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

// 删除实例
app.delete('/api/cluster/instance/:instanceId', async (req, res) => {
    const { instanceId } = req.params;
    
    try {
        // 检查实例是否存在
        if (!coordinator.instances.has(instanceId)) {
            return res.status(404).json({ 
                success: false, 
                error: 'Instance not found' 
            });
        }
        
        // 获取实例信息（用于日志）
        const instance = coordinator.instances.get(instanceId);
        
        // 从协调器中删除
        coordinator.instances.delete(instanceId);
        
        // 同步到其他节点
        await coordinator.pushToAllInstances();
        
        console.log(`🗑️ 已删除实例: ${instance.name} (${instanceId})`);
        
        res.json({ 
            success: true, 
            message: `Instance ${instanceId} deleted`,
            data: { id: instanceId, name: instance.name }
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// 删除 Docker 容器
app.post('/api/docker/container/:containerName/delete', async (req, res) => {
    const { containerName } = req.params;
    
    try {
        const { exec } = require('child_process');
        const util = require('util');
        const execPromise = util.promisify(exec);
        
        // 先停止容器
        console.log(`🛑 停止容器: ${containerName}`);
        await execPromise(`docker stop ${containerName}`);
        
        // 再删除容器
        console.log(`🗑️ 删除容器: ${containerName}`);
        await execPromise(`docker rm ${containerName}`);
        
        res.json({ 
            success: true, 
            message: `Container ${containerName} deleted` 
        });
    } catch (err) {
        console.error(`❌ 删除容器 ${containerName} 失败:`, err.message);
        res.status(500).json({ 
            success: false, 
            error: err.message 
        });
    }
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

// 广播日志存储（内存中）
const broadcastLogs = [];
const MAX_LOGS = 1000;

// 获取广播日志
app.get('/api/broadcast/logs', (req, res) => {
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;
    const sourceType = req.query.sourceType;  // 'container', 'host', or undefined
    
    let logs = [...broadcastLogs];
    
    // 过滤
    if (sourceType) {
        logs = logs.filter(l => l.sourceType === sourceType || l.targetType === sourceType);
    }
    
    res.json({
        success: true,
        data: {
            logs: logs.slice(offset, offset + limit),
            total: logs.length,
            limit,
            offset
        }
    });
});

// 获取广播统计
app.get('/api/broadcast/stats', (req, res) => {
    const stats = {
        totalLogs: broadcastLogs.length,
        containerLogs: broadcastLogs.filter(l => l.sourceType === 'container' || l.targetType === 'container').length,
        hostLogs: broadcastLogs.filter(l => l.sourceType === 'host' || l.targetType === 'host').length
    };
    res.json({ success: true, data: stats });
});

// 清空广播日志
app.post('/api/broadcast/logs/clear', (req, res) => {
    broadcastLogs.length = 0;
    res.json({ success: true, message: 'Logs cleared' });
});

// 添加广播日志（内部使用）
app.post('/api/broadcast/logs', (req, res) => {
    const logEntry = {
        id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: Date.now(),
        ...req.body
    };
    
    broadcastLogs.unshift(logEntry);
    if (broadcastLogs.length > MAX_LOGS) {
        broadcastLogs.pop();
    }
    
    res.json({ success: true, data: logEntry });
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

// 4. API配置接收和分发
app.get('/api/apis/received', (req, res) => {
    const configs = {};
    for (const [key, value] of coordinator.apiConfigs) {
        configs[key] = value;
    }
    res.json({ 
        success: true, 
        data: configs,
        total: coordinator.apiConfigs.size
    });
});

app.post('/api/apis/broadcast', async (req, res) => {
    const { apis } = req.body;
    if (!apis || !Array.isArray(apis)) {
        return res.status(400).json({ success: false, error: 'apis must be an array' });
    }
    
    coordinator.apiConfigs.set('manual', {
        sender: { name: '手动推送', id: 'manual' },
        apis: apis,
        receivedAt: Date.now(),
        sourceIp: req.ip
    });
    
    await coordinator.saveState();
    
    res.json({ 
        success: true, 
        message: `已接收并存储 ${apis.length} 个API配置`,
        total: coordinator.apiConfigs.size
    });
});

// 5. 客户端私下提交API配置（安全通道）
app.post('/api/client/:instanceId/apis', async (req, res) => {
    const { instanceId } = req.params;
    const { apis, sender } = req.body;
    
    if (!apis || !Array.isArray(apis)) {
        return res.status(400).json({ success: false, error: 'apis must be an array' });
    }
    
    // 验证客户端是否已注册
    const instance = coordinator.instances.get(instanceId);
    if (!instance) {
        return res.status(404).json({ success: false, error: 'Instance not registered' });
    }
    
    // 存储API配置
    coordinator.apiConfigs.set(instanceId, {
        sender: sender || { id: instanceId, name: instance.name },
        apis: apis,
        receivedAt: Date.now(),
        sourceIp: req.ip,
        instancePort: instance.port
    });
    
    await coordinator.saveState();
    
    console.log(`🔐 收到 ${instance.name}(${instanceId}) 私下发送的API配置: ${apis.length}个API`);
    
    res.json({ 
        success: true, 
        message: `API配置已安全接收 (${apis.length}个)`,
        instance: instance.name
    });
});

// 6. API 聚合网关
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
    await coordinator.loadState();
    
    // 初始化仪表盘
    dashboard = new CoordinatorDashboard(coordinator);
    console.log('📊 Dashboard 仪表盘已启动');
    
    // 初始化广播监听器（被动发现客户端）
    broadcastListener = new BroadcastListener();
    
    // 监听广播发现的事件
    broadcastListener.on('clientDiscovered', (client) => {
        console.log(`🔔 广播发现新客户端: ${client.name} (${client.ip}:${client.port})`);
        
        // 可以选择自动注册到协调者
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
            discoveredVia: 'broadcast'  // 标记为广播发现
        });
        
        // 推送更新到所有节点
        coordinator.pushToAllInstances();
    });
    
    broadcastListener.on('clientOffline', (client) => {
        console.log(`💀 广播客户端离线: ${client.name}`);
    });
    
    // 监听API配置广播
    broadcastListener.on('apiConfigReceived', ({ sender, apis, timestamp, sourceIp }) => {
        console.log(`📦 收到API配置广播: ${sender?.name || 'unknown'} 推送了 ${apis?.length || 0} 个API`);
        
        // 存储API配置到协调者
        coordinator.apiConfigs = coordinator.apiConfigs || new Map();
        coordinator.apiConfigs.set(sender?.id || 'unknown', {
            sender: sender,
            apis: apis,
            receivedAt: timestamp,
            sourceIp: sourceIp
        });
        
        // 广播给其他客户端（可选）
        // coordinator.broadcastApiConfigToAll(apis, sender);
    });
    
    broadcastListener.start();
    console.log('📡 广播监听已启动（被动发现模式）');
    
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
    
    app.listen(PORT, () => {
        console.log('🌟 Pokemon Terminal Protocol v1.4.0');
        console.log(`📡 Coordinator: http://localhost:${PORT}`);
        console.log(`📊 Dashboard: http://localhost:${PORT}/api/dashboard`);
        console.log(`📡 Broadcast Listener: UDP port ${BROADCAST_PORT}`);
        console.log('🔗 等待神奇宝贝连接（主动注册 + 被动广播发现）...');
    });
}

start().catch(console.error);
