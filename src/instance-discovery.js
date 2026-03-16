/**
 * OpenClaw 实例发现服务
 * 自动发现本机运行的 OpenClaw 实例
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

class InstanceDiscovery {
    constructor(instanceManager) {
        this.instanceManager = instanceManager;
        this.scanTimer = null;
        this.scanInterval = 60000; // 1分钟扫描一次
    }

    /**
     * 启动自动发现
     */
    start() {
        console.log('🔍 实例发现服务已启动');
        
        // 立即扫描一次
        this.scan();
        
        // 定期扫描
        this.scanTimer = setInterval(() => {
            this.scan();
        }, this.scanInterval);
    }

    /**
     * 停止自动发现
     */
    stop() {
        if (this.scanTimer) {
            clearInterval(this.scanTimer);
            this.scanTimer = null;
        }
        console.log('🔍 实例发现服务已停止');
    }

    /**
     * 扫描本机 OpenClaw 实例
     */
    async scan() {
        const config = this.instanceManager.config;
        const portRange = config.discovery?.portRange || { start: 26660, end: 26700 };
        
        console.log(`🔍 扫描 OpenClaw 实例 (${portRange.start}-${portRange.end})...`);
        
        const discoveredInstances = [];
        
        for (let port = portRange.start; port <= portRange.end; port++) {
            const instanceInfo = await this.probeInstance(port);
            if (instanceInfo) {
                discoveredInstances.push(instanceInfo);
            }
        }
        
        // 更新实例状态
        for (const discovered of discoveredInstances) {
            const existing = this.instanceManager.getInstance(discovered.id);
            
            if (existing) {
                // 更新现有实例状态
                this.instanceManager.updateInstanceStatus(
                    existing.id, 
                    'running',
                    discovered.pid
                );
            } else if (config.discovery?.autoRegister) {
                // 自动注册新实例
                this.instanceManager.addInstance({
                    id: discovered.id,
                    name: discovered.name,
                    port: discovered.port,
                    ptpPort: discovered.ptpPort,
                    workspace: discovered.workspace,
                    status: 'running'
                });
                console.log(`✅ 自动注册实例: ${discovered.name} (端口: ${discovered.port})`);
            }
        }
        
        // 检查已配置但未发现的实例
        for (const instance of this.instanceManager.getInstances()) {
            const found = discoveredInstances.find(d => d.id === instance.id);
            if (!found) {
                await this.instanceManager.checkInstanceStatus(instance.id);
            }
        }
        
        return discoveredInstances;
    }

    /**
     * 探测指定端口的实例
     */
    async probeInstance(port) {
        return new Promise((resolve) => {
            const req = http.request({
                hostname: 'localhost',
                port: port,
                path: '/api/status',
                method: 'GET',
                timeout: 2000
            }, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        const status = JSON.parse(data);
                        resolve({
                            id: status.data?.id || `openclaw-${port}`,
                            name: status.data?.name || `OpenClaw-${port}`,
                            port: port,
                            ptpPort: status.data?.actualPort || port + 2222,
                            workspace: status.data?.workspace,
                            pid: status.data?.pid,
                            status: 'running',
                            model: status.data?.model,
                            uptime: status.data?.uptime
                        });
                    } catch (err) {
                        // 不是 OpenClaw 实例
                        resolve(null);
                    }
                });
            });
            
            req.on('error', () => resolve(null));
            req.on('timeout', () => {
                req.destroy();
                resolve(null);
            });
            
            req.end();
        });
    }

    /**
     * 从配置文件发现实例
     */
    discoverFromConfig() {
        const openclawDir = path.join(os.homedir(), '.openclaw');
        const instances = [];
        
        try {
            // 检查主配置
            const mainConfigPath = path.join(openclawDir, 'openclaw.json');
            if (fs.existsSync(mainConfigPath)) {
                const config = JSON.parse(fs.readFileSync(mainConfigPath, 'utf-8'));
                const gatewayPort = config.gateway?.port || 26660;
                instances.push({
                    id: 'openclaw-main',
                    name: '主实例',
                    port: gatewayPort,
                    configPath: mainConfigPath
                });
            }
            
            // 检查多实例目录
            const instancesDir = path.join(openclawDir, 'instances');
            if (fs.existsSync(instancesDir)) {
                const dirs = fs.readdirSync(instancesDir, { withFileTypes: true })
                    .filter(d => d.isDirectory())
                    .map(d => d.name);
                
                for (const dir of dirs) {
                    const configPath = path.join(instancesDir, dir, 'openclaw.json');
                    if (fs.existsSync(configPath)) {
                        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
                        instances.push({
                            id: `openclaw-${dir}`,
                            name: dir,
                            port: config.gateway?.port || 26660,
                            configPath
                        });
                    }
                }
            }
        } catch (err) {
            console.error('❌ 发现实例失败:', err.message);
        }
        
        return instances;
    }

    /**
     * 注册新实例
     */
    registerInstance(config) {
        return this.instanceManager.addInstance(config);
    }

    /**
     * 注销实例
     */
    unregisterInstance(instanceId) {
        return this.instanceManager.removeInstance(instanceId);
    }
}

module.exports = { InstanceDiscovery };