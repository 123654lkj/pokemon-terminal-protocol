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

        this.server.listen(this.port, () => {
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

                case '/api/peers':
                    res.writeHead(200);
                    res.end(JSON.stringify({
                        success: true,
                        data: this.client.getPeersList ? await this.client.getPeersList() : []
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
            version: 'PTP v2.0'
        };
    }

    /**
     * 获取控制面板 HTML
     */
    getDashboardHTML() {
        return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${this.client.name} - PTP 控制台</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #0a0a0f 0%, #1a0a2e 100%);
            color: #f8fafc;
            min-height: 100vh;
            padding: 20px;
        }
        .container { max-width: 800px; margin: 0 auto; }
        .header {
            text-align: center;
            padding: 30px 0;
            border-bottom: 1px solid rgba(168, 85, 247, 0.3);
            margin-bottom: 30px;
        }
        .header h1 {
            font-size: 2.5rem;
            background: linear-gradient(135deg, #a855f7, #6366f1);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            margin-bottom: 10px;
        }
        .card {
            background: rgba(20, 20, 35, 0.8);
            border: 1px solid rgba(168, 85, 247, 0.2);
            border-radius: 16px;
            padding: 24px;
            margin-bottom: 20px;
            box-shadow: 0 4px 30px rgba(0, 0, 0, 0.5);
        }
        .card h2 {
            color: #c084fc;
            margin-bottom: 16px;
            font-size: 1.25rem;
        }
        .status-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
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
            font-size: 0.875rem;
            margin-bottom: 8px;
        }
        .status-value {
            color: #f8fafc;
            font-size: 1.25rem;
            font-weight: 600;
        }
        .status-online { color: #4ade80; }
        .status-offline { color: #f87171; }
        .btn {
            background: linear-gradient(135deg, #a855f7, #6366f1);
            border: none;
            color: white;
            padding: 12px 24px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 1rem;
            margin-right: 12px;
            margin-bottom: 12px;
            transition: all 0.3s;
        }
        .btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 25px rgba(168, 85, 247, 0.4);
        }
        .btn-secondary {
            background: rgba(168, 85, 247, 0.2);
            border: 1px solid rgba(168, 85, 247, 0.3);
        }
        .log-container {
            background: rgba(0, 0, 0, 0.5);
            border-radius: 12px;
            padding: 16px;
            font-family: 'Courier New', monospace;
            font-size: 0.875rem;
            max-height: 300px;
            overflow-y: auto;
        }
        .log-line {
            margin-bottom: 4px;
            color: #94a3b8;
        }
        .nav-left {
            position: fixed;
            left: 20px;
            top: 50%;
            transform: translateY(-50%);
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        .nav-btn {
            background: rgba(168, 85, 247, 0.2);
            border: 1px solid rgba(168, 85, 247, 0.3);
            color: #c084fc;
            padding: 12px 16px;
            border-radius: 8px;
            cursor: pointer;
            font-size: 0.875rem;
            transition: all 0.3s;
            text-decoration: none;
            text-align: center;
        }
        .nav-btn:hover {
            background: rgba(168, 85, 247, 0.3);
        }
        @media (max-width: 768px) {
            .nav-left {
                position: static;
                flex-direction: row;
                justify-content: center;
                margin-bottom: 20px;
                transform: none;
            }
        }
    </style>
</head>
<body>
    <div class="nav-left">
        <a href="/" class="nav-btn">📊 状态</a>
        <a href="http://localhost:8080" target="_blank" class="nav-btn">🌐 宝可梦终端</a>
        <a href="http://localhost:3001/api/dashboard" target="_blank" class="nav-btn">📡 协调者</a>
    </div>

    <div class="container">
        <div class="header">
            <h1>⚡ ${this.client.name}</h1>
            <p>PTP 客户端控制台 | ID: ${this.client.id}</p>
        </div>

        <div class="card">
            <h2>📊 运行状态</h2>
            <div class="status-grid">
                <div class="status-item">
                    <div class="status-label">注册状态</div>
                    <div class="status-value ${this.client.isRegistered ? 'status-online' : 'status-offline'}">
                        ${this.client.isRegistered ? '✅ 已注册' : '❌ 未注册'}
                    </div>
                </div>
                <div class="status-item">
                    <div class="status-label">角色</div>
                    <div class="status-value">${this.client.role}</div>
                </div>
                <div class="status-item">
                    <div class="status-label">端口</div>
                    <div class="status-value">${this.client.port}</div>
                </div>
                <div class="status-item">
                    <div class="status-label">协调者</div>
                    <div class="status-value" style="font-size: 0.875rem;">${this.client.coordinatorUrl}</div>
                </div>
            </div>
        </div>

        <div class="card">
            <h2>🎮 控制面板</h2>
            <button class="btn" onclick="sendBroadcast()">📢 发送广播</button>
            <button class="btn btn-secondary" onclick="refreshStatus()">🔄 刷新状态</button>
            <button class="btn btn-secondary" onclick="stopClient()">🛑 停止客户端</button>
        </div>

        <div class="card">
            <h2>📝 实时日志</h2>
            <div class="log-container" id="logs">
                <div class="log-line">[${new Date().toLocaleTimeString()}] PTP 客户端控制台已启动</div>
                <div class="log-line">[${new Date().toLocaleTimeString()}] 连接到协调者: ${this.client.coordinatorUrl}</div>
            </div>
        </div>
    </div>

    <script>
        async function sendBroadcast() {
            try {
                const res = await fetch('/api/broadcast', { method: 'POST' });
                const data = await res.json();
                addLog('📢 广播已发送: ' + data.message);
            } catch (err) {
                addLog('❌ 发送失败: ' + err.message);
            }
        }

        async function refreshStatus() {
            try {
                const res = await fetch('/api/status');
                const data = await res.json();
                addLog('🔄 状态已刷新: ' + (data.data.isRegistered ? '已注册' : '未注册'));
                location.reload();
            } catch (err) {
                addLog('❌ 刷新失败: ' + err.message);
            }
        }

        async function stopClient() {
            if (!confirm('确定要停止 PTP 客户端吗？')) return;
            try {
                const res = await fetch('/api/stop', { method: 'POST' });
                const data = await res.json();
                addLog('🛑 ' + data.message);
            } catch (err) {
                addLog('❌ 停止失败: ' + err.message);
            }
        }

        function addLog(message) {
            const logs = document.getElementById('logs');
            const line = document.createElement('div');
            line.className = 'log-line';
            line.textContent = '[' + new Date().toLocaleTimeString() + '] ' + message;
            logs.appendChild(line);
            logs.scrollTop = logs.scrollHeight;
        }

        // 自动刷新日志
        setInterval(async () => {
            try {
                const res = await fetch('/api/status');
                const data = await res.json();
                if (data.success) {
                    document.title = data.data.name + ' - PTP 控制台';
                }
            } catch (err) {}
        }, 5000);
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
