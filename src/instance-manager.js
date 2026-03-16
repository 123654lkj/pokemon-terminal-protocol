/**
 * PTP 多实例管理器
 * 管理一个系统中的多个 OpenClaw 实例
 */

const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
const http = require('http');
const os = require('os');

class InstanceManager {
    constructor(configPath) {
        this.configPath = configPath || path.join(os.homedir(), '.openclaw/ptp/ptp-agent-config.json');
        this.config = null;
        this.instances = new Map();
        this.loadConfig();
    }

    /**
     * 加载配置
     */
    loadConfig() {
        try {
            if (fs.existsSync(this.configPath)) {
                const data = fs.readFileSync(this.configPath, 'utf-8');
                this.config = JSON.parse(data);
                console.log(`📋 已加载配置: ${this.configPath}`);
                console.log(`   代理ID: ${this.config.agent.id}`);
                console.log(`   实例数: ${this.config.instances?.length || 0}`);
            } else {
                // 创建默认配置
                this.createDefaultConfig();
            }
        } catch (err) {
            console.error('❌ 加载配置失败:', err.message);
            this.createDefaultConfig();
        }
    }

    /**
     * 创建默认配置
     */
    createDefaultConfig() {
        const systemType = this.detectSystemType();
        this.config = {
            agent: {
                id: `ptp-agent-${Date.now().toString(36)}`,
                name: `${os.hostname()} PTP代理`,
                systemType: systemType,
                hostname: os.hostname(),
                port: 29999,
                version: '2.4.0'
            },
            coordinator: {
                url: process.env.COORDINATOR_URL || 'http://localhost:3001',
                reconnectInterval: 5000,
                heartbeatInterval: 30000
            },
            instances: [],
            discovery: {
                autoDiscover: true,
                scanInterval: 60000,
                portRange: { start: 26660, end: 26700 }
            },
            service: {
                autoStart: true,
                showProcess: true,
                logLevel: 'info'
            }
        };
        this.saveConfig();
        console.log('✅ 已创建默认配置');
    }

    /**
     * 保存配置
     */
    saveConfig() {
        const dir = path.dirname(this.configPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
    }

    /**
     * 检测系统类型
     */
    detectSystemType() {
        const platform = os.platform();
        
        // 检测 WSL
        if (platform === 'linux') {
            try {
                if (fs.existsSync('/proc/version')) {
                    const version = fs.readFileSync('/proc/version', 'utf-8');
                    if (version.toLowerCase().includes('microsoft') || version.toLowerCase().includes('wsl')) {
                        return 'wsl';
                    }
                }
            } catch (err) {}
            
            // 检测 Docker
            try {
                if (fs.existsSync('/.dockerenv')) {
                    return 'docker';
                }
            } catch (err) {}
            
            return 'linux';
        }
        
        if (platform === 'win32') return 'windows';
        if (platform === 'darwin') return 'macos';
        
        return 'unknown';
    }

    /**
     * 添加实例
     */
    addInstance(instanceConfig) {
        const id = instanceConfig.id || `openclaw-${Date.now().toString(36)}`;
        
        const instance = {
            id,
            name: instanceConfig.name || `宝可梦-${this.config.instances.length + 1}`,
            emoji: instanceConfig.emoji || '🐰',
            port: instanceConfig.port || 26660 + this.config.instances.length,
            ptpPort: instanceConfig.ptpPort || 28882 + this.config.instances.length,
            workspace: instanceConfig.workspace || path.join(os.homedir(), '.openclaw/workspace'),
            status: 'stopped',
            autoStart: instanceConfig.autoStart !== false,
            startCommand: instanceConfig.startCommand || 'node start-client.js',
            env: instanceConfig.env || {},
            createdAt: new Date().toISOString()
        };
        
        this.config.instances.push(instance);
        this.saveConfig();
        
        console.log(`✅ 已添加实例: ${instance.name} (端口: ${instance.port})`);
        return instance;
    }

    /**
     * 移除实例
     */
    removeInstance(instanceId) {
        const index = this.config.instances.findIndex(i => i.id === instanceId);
        if (index >= 0) {
            const instance = this.config.instances.splice(index, 1)[0];
            this.saveConfig();
            console.log(`✅ 已移除实例: ${instance.name}`);
            return true;
        }
        return false;
    }

    /**
     * 获取所有实例
     */
    getInstances() {
        return this.config.instances || [];
    }

    /**
     * 获取实例
     */
    getInstance(instanceId) {
        return this.config.instances.find(i => i.id === instanceId);
    }

    /**
     * 更新实例状态
     */
    updateInstanceStatus(instanceId, status, pid = null) {
        const instance = this.getInstance(instanceId);
        if (instance) {
            instance.status = status;
            instance.pid = pid;
            instance.lastSeen = new Date().toISOString();
            this.saveConfig();
        }
    }

    /**
     * 启动实例
     */
    async startInstance(instanceId) {
        const instance = this.getInstance(instanceId);
        if (!instance) {
            throw new Error(`实例不存在: ${instanceId}`);
        }
        
        if (instance.status === 'running') {
            console.log(`⚠️ 实例 ${instance.name} 已在运行`);
            return instance;
        }
        
        try {
            const workDir = instance.workspace;
            const env = { ...process.env, ...instance.env };
            
            const child = spawn(instance.startCommand, [], {
                cwd: workDir,
                shell: true,
                detached: true,
                stdio: 'ignore',
                env
            });
            
            child.unref();
            
            this.updateInstanceStatus(instanceId, 'running', child.pid);
            console.log(`🚀 已启动实例: ${instance.name} (PID: ${child.pid})`);
            
            return instance;
        } catch (err) {
            this.updateInstanceStatus(instanceId, 'error');
            throw err;
        }
    }

    /**
     * 停止实例
     */
    async stopInstance(instanceId) {
        const instance = this.getInstance(instanceId);
        if (!instance) {
            throw new Error(`实例不存在: ${instanceId}`);
        }
        
        if (instance.pid) {
            try {
                process.kill(instance.pid, 'SIGTERM');
                console.log(`🛑 已停止实例: ${instance.name}`);
            } catch (err) {
                console.log(`⚠️ 进程已不存在: ${instance.pid}`);
            }
        }
        
        this.updateInstanceStatus(instanceId, 'stopped');
        return instance;
    }

    /**
     * 检查实例状态
     */
    async checkInstanceStatus(instanceId) {
        const instance = this.getInstance(instanceId);
        if (!instance) return null;
        
        // 检查端口是否监听
        const isListening = await this.checkPort(instance.port);
        
        // 更新状态
        instance.status = isListening ? 'running' : 'stopped';
        instance.lastSeen = new Date().toISOString();
        this.saveConfig();
        
        return instance;
    }

    /**
     * 检查端口是否监听
     */
    async checkPort(port) {
        return new Promise((resolve) => {
            const req = http.request({
                hostname: 'localhost',
                port: port,
                path: '/api/status',
                method: 'GET',
                timeout: 2000
            }, (res) => {
                resolve(res.statusCode === 200);
            });
            
            req.on('error', () => resolve(false));
            req.on('timeout', () => {
                req.destroy();
                resolve(false);
            });
            
            req.end();
        });
    }

    /**
     * 自动发现实例
     */
    async discoverInstances() {
        if (!this.config.discovery?.autoDiscover) {
            return [];
        }
        
        const portRange = this.config.discovery.portRange || { start: 26660, end: 26700 };
        const discovered = [];
        
        console.log(`🔍 扫描端口 ${portRange.start}-${portRange.end}...`);
        
        for (let port = portRange.start; port <= portRange.end; port++) {
            const isListening = await this.checkPort(port);
            if (isListening) {
                // 检查是否已在配置中
                const existing = this.config.instances.find(i => i.port === port);
                if (!existing) {
                    discovered.push({
                        port,
                        status: 'running',
                        discoveredAt: new Date().toISOString()
                    });
                    console.log(`🔍 发现新实例: 端口 ${port}`);
                }
            }
        }
        
        return discovered;
    }

    /**
     * 启动所有实例
     */
    async startAll() {
        console.log('🚀 启动所有实例...');
        for (const instance of this.config.instances) {
            if (instance.autoStart && instance.status !== 'running') {
                try {
                    await this.startInstance(instance.id);
                } catch (err) {
                    console.error(`❌ 启动 ${instance.name} 失败:`, err.message);
                }
            }
        }
    }

    /**
     * 获取代理信息
     */
    getAgentInfo() {
        return {
            ...this.config.agent,
            instanceCount: this.config.instances.length,
            runningCount: this.config.instances.filter(i => i.status === 'running').length,
            instances: this.config.instances.map(i => ({
                id: i.id,
                name: i.name,
                emoji: i.emoji,
                port: i.port,
                ptpPort: i.ptpPort,
                status: i.status
            }))
        };
    }
}

module.exports = { InstanceManager };