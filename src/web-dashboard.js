/**
 * PTP Client Web Dashboard
 * 神奇宝贝终端协议 - Web 控制面板
 * 
 * 在 PTP 客户端端口上提供 Web 控制界面
 */

const http = require('http');
const fs = require('fs').promises;
const path = require('path');

class PTPWebDashboard {
    constructor(client, port) {
        this.client = client;
        this.port = port;
        this.server = null;
    }

    /**
     * 启动 Web 服务器
     */
    start() {
        this.server = http.createServer((req, res) => {
            this.handleRequest(req, res);
        });

        this.server.listen(this.port, '0.0.0.0', () => {
            console.log(`🌐 Web 控制面板: http://localhost:${this.port}`);
        });
    }

    /**
     * 处理 HTTP 请求
     */
    async handleRequest(req, res) {
        const url = new URL(req.url, `http://localhost:${this.port}`);
        
        // 设置 CORS
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Content-Type', 'application/json');

        if (req.method === 'OPTIONS') {
            res.writeHead(200);
            res.end();
            return;
        }

        try {
            switch (url.pathname) {
                case '/':
                case '/dashboard':
                    res.setHeader('Content-Type', 'text/html; charset=utf-8');
                    res.writeHead(200);
                    res.end(this.getDashboardHTML());
                    break;

                case '/api/status':
                    res.writeHead(200);
                    res.end(JSON.stringify({
                        success: true,
                        data: this.getStatus()
                    }));
                    break;

                case '/api/broadcast':
                    if (req.method === 'POST') {
                        // 触发立即广播
                        this.client.sendBroadcast();
                        res.writeHead(200);
                        res.end(JSON.stringify({
                            success: true,
                            message: 'Broadcast sent'
                        }));
                    } else {
                        res.writeHead(405);
                        res.end(JSON.stringify({ error: 'Method not allowed' }));
                    }
                    break;

                case '/api/broadcast-apis':
                    if (req.method === 'POST') {
                        // 读取请求体
                        let body = '';
                        req.on('data', chunk => body += chunk);
                        req.on('end', () => {
                            try {
                                const data = JSON.parse(body);
                                if (data.apis && Array.isArray(data.apis)) {
                                    // 调用客户端的广播API配置方法
                                    const success = this.client.broadcastApis(data.apis);
                                    res.writeHead(200);
                                    res.end(JSON.stringify({
                                        success: success,
                                        message: success ? `API配置已广播 (${data.apis.length}个API)` : '广播失败'
                                    }));
                                } else {
                                    res.writeHead(400);
                                    res.end(JSON.stringify({ error: 'Invalid request: apis array required' }));
                                }
                            } catch (err) {
                                res.writeHead(400);
                                res.end(JSON.stringify({ error: err.message }));
                            }
                        });
                    } else {
                        res.writeHead(405);
                        res.end(JSON.stringify({ error: 'Method not allowed' }));
                    }
                    break;

                case '/api/stop':
                    if (req.method === 'POST') {
                        res.writeHead(200);
                        res.end(JSON.stringify({
                            success: true,
                            message: 'Client stopping...'
                        }));
                        setTimeout(() => this.client.stop(), 1000);
                    } else {
                        res.writeHead(405);
                        res.end(JSON.stringify({ error: 'Method not allowed' }));
                    }
                    break;

                default:
                    res.writeHead(404);
                    res.end(JSON.stringify({ error: 'Not found' }));
            }
        } catch (err) {
            res.writeHead(500);
            res.end(JSON.stringify({ error: err.message }));
        }
    }

    /**
     * 获取状态
     */
    getStatus() {
        return {
            id: this.client.id,
            name: this.client.name,
            port: this.client.port,
            role: this.client.role,
            capabilities: this.client.capabilities,
            isRegistered: this.client.isRegistered,
            coordinatorUrl: this.client.coordinatorUrl,
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            pokemonCount: 1,
            version: 'PTP v2.0'
        };
    }

    /**
     * 获取控制面板 HTML - 精简总览版
     */
    getDashboardHTML() {
        return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${this.client.name} - PTP 总览</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #0a0a0f 0%, #1a0a2e 100%);
            color: #f8fafc;
            min-height: 100vh;
            padding: 40px 20px;
        }
        .container { max-width: 900px; margin: 0 auto; }
        .header {
            text-align: center;
            padding: 20px 0 30px;
            border-bottom: 1px solid rgba(168, 85, 247, 0.3);
            margin-bottom: 30px;
        }
        .header h1 {
            font-size: 2rem;
            background: linear-gradient(135deg, #a855f7, #6366f1);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            margin-bottom: 8px;
        }
        .header p { color: #94a3b8; font-size: 0.9rem; }
        
        /* 概览卡片 */
        .overview-card {
            background: rgba(20, 20, 35, 0.8);
            border: 1px solid rgba(168, 85, 247, 0.2);
            border-radius: 16px;
            padding: 24px;
            margin-bottom: 24px;
        }
        .overview-card h2 {
            color: #c084fc;
            margin-bottom: 20px;
            font-size: 1.1rem;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .status-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
            gap: 16px;
        }
        .status-item {
            background: rgba(168, 85, 247, 0.1);
            border: 1px solid rgba(168, 85, 247, 0.2);
            border-radius: 12px;
            padding: 16px;
        }
        .status-label {
            color: #94a3b8;
            font-size: 0.8rem;
            margin-bottom: 6px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        .status-value {
            color: #f8fafc;
            font-size: 1.1rem;
            font-weight: 600;
        }
        .status-online { color: #4ade80; }
        .status-offline { color: #f87171; }
        
        /* 跳转卡片 */
        .jump-card {
            background: rgba(20, 20, 35, 0.6);
            border: 1px solid rgba(168, 85, 247, 0.15);
            border-radius: 16px;
            padding: 24px;
        }
        .jump-card h2 {
            color: #c084fc;
            margin-bottom: 20px;
            font-size: 1.1rem;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .jump-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 12px;
        }
        .jump-btn {
            background: linear-gradient(135deg, rgba(168, 85, 247, 0.2), rgba(99, 102, 241, 0.2));
            border: 1px solid rgba(168, 85, 247, 0.3);
            color: #e9d5ff;
            padding: 16px 20px;
            border-radius: 12px;
            cursor: pointer;
            font-size: 0.95rem;
            transition: all 0.3s;
            text-decoration: none;
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .jump-btn:hover {
            transform: translateY(-2px);
            background: linear-gradient(135deg, rgba(168, 85, 247, 0.3), rgba(99, 102, 241, 0.3));
            box-shadow: 0 8px 25px rgba(168, 85, 247, 0.3);
            border-color: rgba(168, 85, 247, 0.5);
        }
        .jump-btn span { font-size: 1.2rem; }
        
        /* 页脚 */
        .footer {
            text-align: center;
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid rgba(168, 85, 247, 0.1);
            color: #64748b;
            font-size: 0.8rem;
        }
        
        @media (max-width: 600px) {
            .status-grid, .jump-grid { grid-template-columns: 1fr; }
            .header h1 { font-size: 1.5rem; }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>⚡ ${this.client.name}</h1>
            <p>PTP 客户端总览 | ID: ${this.client.id}</p>
        </div>

        <!-- 概览区 -->
        <div class="overview-card">
            <h2>📊 概览</h2>
            <div class="status-grid">
                <div class="status-item">
                    <div class="status-label">注册状态</div>
                    <div class="status-value ${this.client.isRegistered ? 'status-online' : 'status-offline'}">
                        ${this.client.isRegistered ? '● 已注册' : '● 未注册'}
                    </div>
                </div>
                <div class="status-item">
                    <div class="status-label">角色</div>
                    <div class="status-value">${this.client.role}</div>
                </div>
                <div class="status-item">
                    <div class="status-label">本地端口</div>
                    <div class="status-value">${this.client.port}</div>
                </div>
                <div class="status-item">
                    <div class="status-label">OpenClaw 端口</div>
                    <div class="status-value">${this.client.openclawPort || '未设置'}</div>
                </div>
                <div class="status-item">
                    <div class="status-label">宝可梦数量</div>
                    <div class="status-value" id="pokemon-count">--</div>
                </div>
                <div class="status-item">
                    <div class="status-label">运行时间</div>
                    <div class="status-value" id="uptime">--</div>
                </div>
                <div class="status-item">
                    <div class="status-label">版本</div>
                    <div class="status-value">PTP v2.0</div>
                </div>
                <div class="status-item">
                    <div class="status-label">协调者</div>
                    <div class="status-value" style="font-size: 0.8rem; word-break: break-all;">${this.client.coordinatorUrl}</div>
                </div>
            </div>
        </div>

        <!-- 跳转区 -->
        <div class="jump-card">
            <h2>🔗 快速跳转</h2>
            <div class="jump-grid">
                <a href="http://localhost:8080" class="jump-btn">
                    <span>🌐</span> 宝可梦终端面板
                </a>
                <a href="http://localhost:3001/api/dashboard" class="jump-btn">
                    <span>📡</span> 协调者控制台
                </a>
                <a href="http://localhost:${this.client.port}/api/status" class="jump-btn">
                    <span>📋</span> API 状态接口
                </a>
                <button onclick="broadcastApis()" class="jump-btn" style="background: linear-gradient(135deg, rgba(34, 197, 94, 0.2), rgba(21, 128, 61, 0.2)); border-color: rgba(34, 197, 94, 0.3);">
                    <span>📢</span> 推送API配置
                </button>
                <a href="/" onclick="location.reload(); return false;" class="jump-btn">
                    <span>🔄</span> 刷新本页
                </a>
            </div>
        </div>

        <div class="footer">
            PTP v2.0 · ${this.client.name} · ${new Date().toLocaleDateString()}
        </div>
    </div>

    <script>
        // 计算运行时间
        function formatUptime(seconds) {
            const hours = Math.floor(seconds / 3600);
            const mins = Math.floor((seconds % 3600) / 60);
            if (hours > 0) return hours + 'h ' + mins + 'm';
            return mins + 'm';
        }
        
        // 加载状态
        async function loadStatus() {
            try {
                const res = await fetch('/api/status');
                const data = await res.json();
                if (data.success) {
                    document.getElementById('uptime').textContent = formatUptime(data.data.uptime);
                    document.getElementById('pokemon-count').textContent = data.data.pokemonCount || 1;
                }
            } catch (err) {}
        }
        
        // 广播API配置 - 皮卡丘真实配置 (Kimi-for-coding)
        async function broadcastApis() {
            const apis = [
                {
                    id: 'kimi-for-coding',
                    name: 'Kimi Code - 皮卡丘在用',
                    type: 'LLM API',
                    url: 'https://api.kimi.com/coding',
                    key: 'sk-kimi-***',
                    status: 'online',
                    color: '#1a1a1a',
                    icon: 'fa-moon',
                    description: 'Kimi-for-coding - 推理模式 | 26万上下文 | text+image'
                }
            ];
            
            try {
                const res = await fetch('/api/broadcast-apis', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ apis })
                });
                const data = await res.json();
                if (data.success) {
                    alert('API配置已广播: ' + apis.length + '个API');
                } else {
                    alert('广播失败: ' + data.error);
                }
            } catch (err) {
                alert('广播失败: ' + err.message);
            }
        }
        
        loadStatus();
        setInterval(loadStatus, 30000); // 30秒刷新一次
    </script>
</body>
</html>`;
    }

    /**
     * 停止 Web 服务器
     */
    stop() {
        if (this.server) {
            this.server.close();
            console.log('🌐 Web 控制面板已停止');
        }
    }
}

module.exports = { PTPWebDashboard };
