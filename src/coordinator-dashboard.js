/**
 * Coordinator Dashboard & Advanced Features
 * 协调者高级功能模块
 * 
 * 功能：
 * 1. 集群状态监控仪表盘
 * 2. 全局配置管理
 * 3. 健康检查与故障转移
 * 4. API 聚合网关
 * 5. 任务调度分发
 * 6. 日志聚合分析
 */

const EventEmitter = require('events');

class CoordinatorDashboard extends EventEmitter {
    constructor(coordinator) {
        super();
        this.coordinator = coordinator;
        this.metrics = {
            startTime: Date.now(),
            totalRequests: 0,
            failedRequests: 0,
            heartbeatCount: 0
        };
        this.globalConfig = {};  // 全局配置
        this.taskQueue = [];     // 任务队列
        this.apiRoutes = new Map(); // API 路由表
        this.logs = [];          // 聚合日志
        
        this.initHealthCheck();
        this.initMetricsCollection();
    }

    /**
     * 1. 获取集群仪表盘数据
     */
    getDashboard() {
        const instances = Array.from(this.coordinator.instances.values());
        const onlineInstances = instances.filter(i => this.coordinator.isAlive(i));
        
        // 计算系统负载
        const avgLoad = onlineInstances.reduce((sum, i) => sum + (i.load || 0), 0) / onlineInstances.length || 0;
        
        return {
            system: {
                coordinator: '妙蛙种子',
                version: '1.3.0',
                uptime: Date.now() - this.metrics.startTime,
                startTime: new Date(this.metrics.startTime).toISOString()
            },
            cluster: {
                total: instances.length,
                online: onlineInstances.length,
                offline: instances.length - onlineInstances.length,
                avgLoad: Math.round(avgLoad * 100) / 100
            },
            instances: onlineInstances.map(i => ({
                id: i.instance_id,
                name: i.name,
                port: i.openclawPort || i.port,  // 优先显示 OpenClaw 端口
                ptpPort: i.port,  // PTP 端口
                role: i.role,
                status: 'online',
                lastHeartbeat: new Date(i.last_heartbeat).toISOString(),
                capabilities: i.capabilities,
                load: i.load || 0
            })),
            metrics: {
                totalRequests: this.metrics.totalRequests,
                failedRequests: this.metrics.failedRequests,
                successRate: this.calculateSuccessRate(),
                heartbeatCount: this.metrics.heartbeatCount
            },
            tasks: {
                pending: this.taskQueue.filter(t => t.status === 'pending').length,
                running: this.taskQueue.filter(t => t.status === 'running').length,
                completed: this.taskQueue.filter(t => t.status === 'completed').length
            }
        };
    }

    /**
     * 2. 全局配置管理
     * 一键同步配置到所有客户端
     */
    async setGlobalConfig(key, value) {
        this.globalConfig[key] = {
            value,
            updatedAt: new Date().toISOString(),
            version: Date.now()
        };
        
        console.log(`🌍 全局配置更新: ${key}`);
        
        // 触发配置变更事件
        this.emit('configChanged', { key, value });
        
        // 推送到所有客户端
        await this.pushConfigToAll(key, value);
        
        return { success: true, key, value };
    }

    getGlobalConfig(key) {
        return this.globalConfig[key]?.value;
    }

    getAllGlobalConfig() {
        const config = {};
        for (const [key, data] of Object.entries(this.globalConfig)) {
            config[key] = data.value;
        }
        return config;
    }

    /**
     * 推送配置到所有客户端
     */
    async pushConfigToAll(key, value) {
        const instances = this.coordinator.getPeersList();
        
        for (const instance of instances) {
            try {
                // 在实际实现中，这里可以通过 WebSocket 或 HTTP 推送
                console.log(`📤 推送配置到 ${instance.name}: ${key}`);
            } catch (err) {
                console.error(`❌ 推送到 ${instance.name} 失败:`, err.message);
            }
        }
    }

    /**
     * 3. 健康检查与故障转移
     */
    initHealthCheck() {
        setInterval(() => {
            this.performHealthCheck();
        }, 60000); // 每分钟检查一次
    }

    performHealthCheck() {
        const instances = Array.from(this.coordinator.instances.values());
        
        for (const instance of instances) {
            const isHealthy = this.checkInstanceHealth(instance);
            
            if (!isHealthy && instance.status !== 'unhealthy') {
                console.warn(`⚠️  实例 ${instance.name} 健康检查失败`);
                instance.status = 'unhealthy';
                
                // 触发故障转移
                this.handleFailover(instance);
            }
        }
    }

    checkInstanceHealth(instance) {
        // 检查最近心跳时间
        const lastHeartbeat = instance.last_heartbeat || 0;
        const timeSinceLastHeartbeat = Date.now() - lastHeartbeat;
        
        // 超过90秒没有心跳视为不健康
        if (timeSinceLastHeartbeat > 90000) {
            return false;
        }
        
        // 检查负载（如果提供了）
        if (instance.load && instance.load > 90) {
            return false; // 负载过高
        }
        
        return true;
    }

    /**
     * 故障转移处理
     */
    handleFailover(failedInstance) {
        console.log(`🔄 启动故障转移: ${failedInstance.name}`);
        
        // 找到可以接管任务的备用实例
        const backupInstances = this.coordinator
            .getPeersList()
            .filter(i => i.role === 'worker' && i.id !== failedInstance.id);
        
        if (backupInstances.length > 0) {
            const backup = backupInstances[0];
            console.log(`✅ 故障转移完成: ${failedInstance.name} → ${backup.name}`);
            
            // 触发故障转移事件
            this.emit('failover', {
                from: failedInstance,
                to: backup
            });
        } else {
            console.error(`❌ 故障转移失败: 没有可用的备用实例`);
        }
    }

    /**
     * 4. API 聚合网关
     * 将多个客户端的 API 聚合成统一入口
     */
    registerApiRoute(path, instanceId, method = 'GET') {
        this.apiRoutes.set(path, {
            instanceId,
            method,
            registeredAt: Date.now()
        });
        console.log(`🔗 API 路由注册: ${method} ${path} -> ${instanceId}`);
    }

    async routeApiRequest(path, data) {
        const route = this.apiRoutes.get(path);
        if (!route) {
            return { error: 'API 路径未找到' };
        }
        
        const instance = this.coordinator.instances.get(route.instanceId);
        if (!instance || !this.coordinator.isAlive(instance)) {
            return { error: '服务实例不可用' };
        }
        
        // 转发请求到目标实例
        try {
            const response = await this.forwardRequest(instance, path, data);
            this.metrics.totalRequests++;
            return response;
        } catch (err) {
            this.metrics.failedRequests++;
            return { error: err.message };
        }
    }

    async forwardRequest(instance, path, data) {
        // 实际实现中，这里会转发 HTTP 请求
        console.log(`➡️  转发请求到 ${instance.name}: ${path}`);
        return { success: true, forwarded: true };
    }

    /**
     * 5. 任务调度分发
     */
    async submitTask(task) {
        const taskId = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        const taskObj = {
            id: taskId,
            type: task.type,
            data: task.data,
            priority: task.priority || 'normal',
            status: 'pending',
            createdAt: Date.now(),
            assignedTo: null
        };
        
        this.taskQueue.push(taskObj);
        console.log(`📋 任务提交: ${taskId} (${task.type})`);
        
        // 尝试立即分配
        await this.assignTask(taskObj);
        
        return { taskId, status: 'pending' };
    }

    async assignTask(task) {
        // 获取可用实例
        const availableInstances = this.coordinator
            .getPeersList()
            .filter(i => i.capabilities.includes(task.type) || i.capabilities.includes('all'));
        
        if (availableInstances.length === 0) {
            console.warn(`⚠️  没有可用的实例处理任务: ${task.type}`);
            return false;
        }
        
        // 选择负载最低的实例
        const selected = availableInstances.reduce((best, current) => {
            return (current.load || 0) < (best.load || 0) ? current : best;
        });
        
        task.assignedTo = selected.id;
        task.status = 'running';
        task.startedAt = Date.now();
        
        console.log(`🎯 任务分配: ${task.id} -> ${selected.name}`);
        
        // 触发任务分配事件
        this.emit('taskAssigned', { task, instance: selected });
        
        return true;
    }

    /**
     * 6. 日志聚合
     */
    collectLog(instanceId, level, message, metadata = {}) {
        const log = {
            timestamp: Date.now(),
            instanceId,
            level,
            message,
            metadata
        };
        
        this.logs.push(log);
        
        // 只保留最近 1000 条日志
        if (this.logs.length > 1000) {
            this.logs.shift();
        }
        
        // 触发日志事件
        this.emit('log', log);
    }

    getLogs(options = {}) {
        let logs = this.logs;
        
        // 过滤级别
        if (options.level) {
            logs = logs.filter(l => l.level === options.level);
        }
        
        // 过滤实例
        if (options.instanceId) {
            logs = logs.filter(l => l.instanceId === options.instanceId);
        }
        
        // 限制数量
        if (options.limit) {
            logs = logs.slice(-options.limit);
        }
        
        return logs;
    }

    /**
     * 指标收集
     */
    initMetricsCollection() {
        setInterval(() => {
            this.collectMetrics();
        }, 60000); // 每分钟收集一次
    }

    collectMetrics() {
        const instances = this.coordinator.getPeersList();
        
        for (const instance of instances) {
            // 在实际实现中，这里会调用客户端的指标接口
            instance.load = Math.random() * 100; // 模拟负载
        }
    }

    calculateSuccessRate() {
        const total = this.metrics.totalRequests;
        if (total === 0) return 100;
        return Math.round(((total - this.metrics.failedRequests) / total) * 100);
    }
}

module.exports = { CoordinatorDashboard };
