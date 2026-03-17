/**
 * PTP Agent - 多实例代理服务
 * 系统级服务，管理本机所有 OpenClaw 实例
 */

const http = require('http');
const path = require('path');
const os = require('os');
const fs = require('fs');

const { InstanceManager } = require('./instance-manager');
const { InstanceDiscovery } = require('./instance-discovery');
const { MultiInstanceBroadcast } = require('./multi-instance-broadcast');
const { findAvailablePort, PORT_CONFIGS } = require('./port-utils');

class PTPAgent {
    constructor(configPath) {
        this.configPath = configPath;
        this.instanceManager = new InstanceManager(configPath);
        this.discovery = null;
        this.broadcast = null;
        this.server = null;
        this.running = false;
    }

    async start() {
        if (this.running) return;
        
        const config = this.instanceManager.config;
        
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log('  PTP Agent v2.5.0 - 多实例代理服务');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`代理ID: ${config.agent.id}`);
        console.log(`代理名称: ${config.agent.name}`);
        console.log(`系统类型: ${config.agent.systemType}`);
        console.log(`实例数量: ${this.instanceManager.getInstances().length}`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        
        // 1. 启动 HTTP 服务（带端口避让）
        const preferredPort = config.agent.port || PORT_CONFIGS.AGENT_HTTP.start;
        await this.startServerWithAvoidance(preferredPort);
        
        // 2. 启动实例发现
        this.discovery = new InstanceDiscovery(this.instanceManager);
        this.discovery.start();
        
        // 3. 启动广播（已内置端口避让）
        this.broadcast = new MultiInstanceBroadcast(this.instanceManager);
        await this.broadcast.start();
        
        // 4. 自动启动实例
        if (config.service?.autoStart) {
            await this.instanceManager.startAll();
        }
        
        this.running = true;
        console.log('✅ PTP Agent 已启动');
    }

    /**
     * 启动 HTTP 服务（带端口避让）
     */
    async startServerWithAvoidance(port) {
        // 使用统一端口工具
        const actualPort = await findAvailablePort('AGENT_HTTP');
        return this.startServer(actualPort);
    }

    async startServer(port) {
        return new Promise((resolve, reject) => {
            this.server = http.createServer((req, res) => this.handleRequest(req, res));
            
            this.server.on('error', (err) => {
                if (err.code === 'EADDRINUSE') {
                    console.log(`⚠️ 端口 ${port} 被占用，尝试下一个端口`);
                    this.startServer(port + 1).then(resolve).catch(reject);
                } else {
                    reject(err);
                }
            });
            
            this.server.listen(port, '0.0.0.0', () => {
                this.instanceManager.config.agent.port = port;
                console.log(`🌐 HTTP 服务: http://localhost:${port}`);
                resolve();
            });
        });
    }

    handleRequest(req, res) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Type', 'application/json');
        
        const url = new URL(req.url, `http://localhost:${this.server.address().port}`);
        
        try {
            // GET / - Web 面板
            if (req.method === 'GET' && url.pathname === '/') {
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.writeHead(200);
                res.end(this.getDashboardHTML());
                return;
            }
            
            // GET /api/status - 代理状态
            if (req.method === 'GET' && url.pathname === '/api/status') {
                res.writeHead(200);
                res.end(JSON.stringify({ 
                    success: true, 
                    data: this.instanceManager.getAgentInfo() 
                }));
                return;
            }
            
            // GET /api/instances - 实例列表
            if (req.method === 'GET' && url.pathname === '/api/instances') {
                res.writeHead(200);
                res.end(JSON.stringify({ 
                    success: true, 
                    data: this.instanceManager.getInstances() 
                }));
                return;
            }
            
            // POST /api/instances - 添加实例
            if (req.method === 'POST' && url.pathname === '/api/instances') {
                let body = '';
                req.on('data', chunk => body += chunk);
                req.on('end', () => {
                    const instance = this.instanceManager.addInstance(JSON.parse(body));
                    this.broadcast?.broadcastNow();
                    res.writeHead(200);
                    res.end(JSON.stringify({ success: true, data: instance }));
                });
                return;
            }
            
            // POST /api/instances/:id/start - 启动实例
            const startMatch = url.pathname.match(/^\/api\/instances\/([^/]+)\/start$/);
            if (req.method === 'POST' && startMatch) {
                this.instanceManager.startInstance(startMatch[1])
                    .then(instance => {
                        this.broadcast?.broadcastNow();
                        res.writeHead(200);
                        res.end(JSON.stringify({ success: true, data: instance }));
                    })
                    .catch(err => {
                        res.writeHead(500);
                        res.end(JSON.stringify({ success: false, error: err.message }));
                    });
                return;
            }
            
            // POST /api/instances/:id/stop - 停止实例
            const stopMatch = url.pathname.match(/^\/api\/instances\/([^/]+)\/stop$/);
            if (req.method === 'POST' && stopMatch) {
                this.instanceManager.stopInstance(stopMatch[1])
                    .then(instance => {
                        this.broadcast?.broadcastNow();
                        res.writeHead(200);
                        res.end(JSON.stringify({ success: true, data: instance }));
                    })
                    .catch(err => {
                        res.writeHead(500);
                        res.end(JSON.stringify({ success: false, error: err.message }));
                    });
                return;
            }
            
            // POST /api/instances/:id - 删除实例
            const deleteMatch = url.pathname.match(/^\/api\/instances\/([^/]+)$/);
            if (req.method === 'DELETE' && deleteMatch) {
                this.instanceManager.removeInstance(deleteMatch[1]);
                this.broadcast?.broadcastNow();
                res.writeHead(200);
                res.end(JSON.stringify({ success: true }));
                return;
            }
            
            // POST /api/scan - 扫描实例
            if (req.method === 'POST' && url.pathname === '/api/scan') {
                this.discovery.scan().then(instances => {
                    res.writeHead(200);
                    res.end(JSON.stringify({ success: true, data: instances }));
                });
                return;
            }
            
            // 404
            res.writeHead(404);
            res.end(JSON.stringify({ error: 'Not found' }));
            
        } catch (err) {
            res.writeHead(500);
            res.end(JSON.stringify({ error: err.message }));
        }
    }

    getDashboardHTML() {
        const info = this.instanceManager.getAgentInfo();
        return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>PTP Agent</title>
<style>
body{font-family:system-ui;background:#0a0a0f;color:#f8fafc;padding:20px;}
.card{background:rgba(20,20,35,0.8);border:1px solid rgba(168,85,247,0.2);border-radius:12px;padding:20px;margin:10px 0;}
h1{background:linear-gradient(135deg,#a855f7,#6366f1);-webkit-background-clip:text;-webkit-text-fill-color:transparent;}
.btn{background:linear-gradient(135deg,rgba(168,85,247,0.3),rgba(99,102,241,0.3));border:1px solid rgba(168,85,247,0.3);color:#e9d5ff;padding:10px 20px;border-radius:8px;cursor:pointer;margin:5px;}
.btn:hover{background:linear-gradient(135deg,rgba(168,85,247,0.4),rgba(99,102,241,0.4));}
.instance{display:flex;justify-content:space-between;align-items:center;padding:15px;background:rgba(168,85,247,0.1);border-radius:8px;margin:8px 0;}
.status-running{color:#4ade80;}.status-stopped{color:#f87171;}
</style></head>
<body>
<h1>🤖 PTP Agent</h1>
<div class="card">
<h3>${info.name}</h3>
<p>系统: ${info.systemType} | 实例: ${info.runningCount}/${info.instanceCount}</p>
<button class="btn" onclick="scan()">🔍 扫描实例</button>
<button class="btn" onclick="location.reload()">🔄 刷新</button>
</div>
<div class="card">
<h3>📦 OpenClaw 实例</h3>
<div id="instances"></div>
</div>
<script>
const port = ${info.port};
fetch('/api/status').then(r=>r.json()).then(d=>{
const html = d.data.instances.map(i=>\`
<div class="instance">
<div><span>\${i.emoji}</span> <strong>\${i.name}</strong> <small>(端口: \${i.port})</small></div>
<div><span class="status-\${i.status}">\${i.status==='running'?'● 运行中':'○ 已停止'}</span></div>
<div>
\${i.status==='running'?'<button class="btn" onclick="stop(\\'\${i.id}\\')">停止</button>':'<button class="btn" onclick="start(\\'\${i.id}\\')">启动</button>'}
</div>
</div>\`).join('');
document.getElementById('instances').innerHTML=html||'<p>暂无实例</p>';
});
function start(id){fetch('/api/instances/'+id+'/start',{method:'POST'}).then(()=>location.reload());}
function stop(id){fetch('/api/instances/'+id+'/stop',{method:'POST'}).then(()=>location.reload());}
function scan(){fetch('/api/scan',{method:'POST'}).then(()=>location.reload());}
</script></body></html>`;
    }

    stop() {
        this.running = false;
        this.discovery?.stop();
        this.broadcast?.stop();
        this.server?.close();
        console.log('🛑 PTP Agent 已停止');
    }
}

module.exports = { PTPAgent };