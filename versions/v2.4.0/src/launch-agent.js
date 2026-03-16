/**
 * PTP 启动代理模块
 * 集成到 PTP 客户端中，提供启动/重启能力
 */

const http = require('http');
const net = require('net');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// 端口范围
const DEFAULT_AGENT_PORT = 29999;
const AGENT_PORT_RANGE_START = 29999;
const AGENT_PORT_RANGE_END = 30099;  // 支持 100+ 实例

class PTPLaunchAgent {
    constructor(client) {
        this.client = client;
        this.requestedPort = client.agentPort || DEFAULT_AGENT_PORT;
        this.port = this.requestedPort;
        this.server = null;
        this.instanceConfigs = new Map();
        this.configPath = path.join(client.workspace, 'ptp-agent-configs.json');
    }

    /**
     * 检测端口是否可用
     */
    async checkPortAvailable(port) {
        return new Promise((resolve) => {
            const testServer = net.createServer();
            
            testServer.once('error', (err) => {
                if (err.code === 'EADDRINUSE') {
                    resolve(false);
                } else {
                    resolve(false);
                }
            });
            
            testServer.once('listening', () => {
                testServer.close();
                resolve(true);
            });
            
            testServer.listen(port, '0.0.0.0');
        });
    }

    /**
     * 查找可用端口
     */
    async findAvailablePort() {
        // 首先尝试请求的端口
        if (await this.checkPortAvailable(this.requestedPort)) {
            return this.requestedPort;
        }
        
        console.log(`⚠️ 代理端口 ${this.requestedPort} 已被占用，尝试其他端口...`);
        
        // 尝试端口范围内的其他端口
        for (let port = AGENT_PORT_RANGE_START; port <= AGENT_PORT_RANGE_END; port++) {
            if (port === this.requestedPort) continue;
            if (await this.checkPortAvailable(port)) {
                console.log(`✅ 找到可用代理端口: ${port}`);
                return port;
            }
        }
        
        // 如果范围内都被占用，随机选择一个
        const randomPort = AGENT_PORT_RANGE_END + Math.floor(Math.random() * 1000);
        console.log(`⚠️ 常用代理端口都被占用，使用随机端口: ${randomPort}`);
        return randomPort;
    }

    /**
     * 加载配置
     */
    loadConfigs() {
        try {
            if (fs.existsSync(this.configPath)) {
                const data = fs.readFileSync(this.configPath, 'utf-8');
                const configs = JSON.parse(data);
                configs.forEach(c => this.instanceConfigs.set(c.id, c));
                console.log(`📋 代理: 已加载 ${configs.length} 个实例配置`);
            }
        } catch (err) {
            console.log('📋 代理: 未找到配置文件');
        }
    }

    /**
     * 保存配置
     */
    saveConfigs() {
        try {
            const configs = Array.from(this.instanceConfigs.values());
            fs.writeFileSync(this.configPath, JSON.stringify(configs, null, 2));
        } catch (err) {
            console.error('📋 代理: 保存配置失败:', err.message);
        }
    }

    /**
     * 启动代理服务
     */
    async start() {
        this.loadConfigs();
        
        // 检测并选择可用端口
        this.port = await this.findAvailablePort();
        
        // 如果端口被切换，更新客户端的 agentPort
        if (this.port !== this.requestedPort) {
            this.client.agentPort = this.port;
        }

        this.server = http.createServer((req, res) => {
            // CORS
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Content-Type', 'application/json');

            if (req.method === 'OPTIONS') {
                res.writeHead(200);
                res.end();
                return;
            }

            const url = new URL(req.url, `http://localhost:${this.port}`);

            try {
                // 健康检查
                if (url.pathname === '/health') {
                    res.writeHead(200);
                    res.end(JSON.stringify({ 
                        status: 'ok', 
                        service: 'PTP Launch Agent',
                        instance: this.client.name,
                        pid: process.pid
                    }));
                    return;
                }

                // 获取所有配置
                if (url.pathname === '/api/instances') {
                    const configs = Array.from(this.instanceConfigs.values());
                    res.writeHead(200);
                    res.end(JSON.stringify({ success: true, count: configs.length, data: configs }));
                    return;
                }

                // 获取单个配置
                const configMatch = url.pathname.match(/^\/api\/instance\/([^/]+)\/config$/);
                if (configMatch && req.method === 'GET') {
                    const config = this.instanceConfigs.get(configMatch[1]);
                    if (config) {
                        res.writeHead(200);
                        res.end(JSON.stringify({ success: true, data: config }));
                    } else {
                        res.writeHead(404);
                        res.end(JSON.stringify({ success: false, error: '配置不存在' }));
                    }
                    return;
                }

                // 设置配置
                if (req.method === 'POST' && url.pathname.match(/^\/api\/instance\/([^/]+)\/config$/)) {
                    const instanceId = url.pathname.split('/')[3];
                    let body = '';
                    req.on('data', chunk => body += chunk);
                    req.on('end', () => {
                        try {
                            const data = JSON.parse(body);
                            this.instanceConfigs.set(instanceId, {
                                id: instanceId,
                                name: data.name || instanceId,
                                startCommand: data.startCommand,
                                workDir: data.workDir,
                                env: data.env || {},
                                updatedAt: Date.now()
                            });
                            this.saveConfigs();
                            res.writeHead(200);
                            res.end(JSON.stringify({ success: true, message: '配置已保存' }));
                        } catch (err) {
                            res.writeHead(400);
                            res.end(JSON.stringify({ success: false, error: err.message }));
                        }
                    });
                    return;
                }

                // 启动实例
                const startMatch = url.pathname.match(/^\/api\/instance\/([^/]+\/)?start$/);
                if (req.method === 'POST' && startMatch) {
                    this.handleStart(startMatch[1]?.replace('/', '') || this.client.id, req, res);
                    return;
                }

                // 重启实例（等于先停止再启动）
                const restartMatch = url.pathname.match(/^\/api\/instance\/([^/]+\/)?restart$/);
                if (req.method === 'POST' && restartMatch) {
                    this.handleRestart(restartMatch[1]?.replace('/', '') || this.client.id, req, res);
                    return;
                }

                // 404
                res.writeHead(404);
                res.end(JSON.stringify({ error: 'Not found' }));

            } catch (err) {
                res.writeHead(500);
                res.end(JSON.stringify({ error: err.message }));
            }
        });

        this.server.listen(this.port, '0.0.0.0', () => {
            console.log(`🤖 PTP 启动代理已启动，端口: ${this.port}`);
        });

        this.server.on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                console.log(`⚠️ 代理端口 ${this.port} 已被占用`);
            } else {
                console.error('❌ 代理错误:', err.message);
            }
        });
    }

    /**
     * 处理启动请求
     */
    async handleStart(instanceId, req, res) {
        const config = this.instanceConfigs.get(instanceId);

        // 如果是当前实例，直接重启自己
        if (instanceId === this.client.id || !instanceId) {
            res.writeHead(200);
            res.end(JSON.stringify({ 
                success: true, 
                message: `${this.client.name} 正在重启...`,
                pid: process.pid
            }));

            // 延迟重启
            setTimeout(() => {
                console.log('🔄 代理触发重启...');
                process.exit(0); // 退出，外部进程管理器会重启
            }, 1000);
            return;
        }

        // 其他实例的启动
        if (!config || !config.startCommand) {
            res.writeHead(400);
            res.end(JSON.stringify({ 
                success: false, 
                error: '未配置启动命令',
                manualCommand: `cd ~/.openclaw/ptp && node start-client.js`
            }));
            return;
        }

        try {
            const child = spawn(config.startCommand, [], {
                cwd: config.workDir || process.cwd(),
                shell: true,
                detached: true,
                stdio: 'ignore',
                env: { ...process.env, ...config.env }
            });

            child.unref();

            console.log(`🚀 代理启动实例: ${config.name} (PID: ${child.pid})`);
            res.writeHead(200);
            res.end(JSON.stringify({ 
                success: true, 
                message: `${config.name} 已启动`,
                pid: child.pid 
            }));
        } catch (err) {
            res.writeHead(500);
            res.end(JSON.stringify({ success: false, error: err.message }));
        }
    }

    /**
     * 处理重启请求
     */
    async handleRestart(instanceId, req, res) {
        // 重启就是先停止再启动
        // 对于当前实例，直接退出让外部管理器重启
        if (instanceId === this.client.id || !instanceId) {
            res.writeHead(200);
            res.end(JSON.stringify({ 
                success: true, 
                message: `${this.client.name} 正在重启...`,
                pid: process.pid
            }));

            setTimeout(() => {
                console.log('🔄 代理触发重启...');
                process.exit(0);
            }, 1000);
            return;
        }

        // 其他实例：发送停止信号后启动
        // TODO: 实现远程停止逻辑
        this.handleStart(instanceId, req, res);
    }

    /**
     * 停止代理
     */
    stop() {
        if (this.server) {
            this.server.close();
            console.log('🤖 PTP 启动代理已停止');
        }
    }
}

module.exports = { PTPLaunchAgent };