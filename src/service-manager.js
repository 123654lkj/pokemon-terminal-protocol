/**
 * PTP 环境检测模块
 * 智能识别运行环境并配置后台服务
 */

const os = require('os');
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

class EnvironmentDetector {
    constructor() {
        this.platform = os.platform();
        this.isWsl = false;
        this.isDocker = false;
        this.isLinux = false;
        this.isWindows = false;
        this.isMacOS = false;
        
        this.detect();
    }

    /**
     * 检测运行环境
     */
    detect() {
        // 检测 WSL
        this.isWsl = this.checkWsl();
        
        // 检测 Docker
        this.isDocker = this.checkDocker();
        
        // 检测平台
        this.isLinux = this.platform === 'linux' && !this.isWsl && !this.isDocker;
        this.isWindows = this.platform === 'win32';
        this.isMacOS = this.platform === 'darwin';
        
        // 输出环境信息
        this.printEnvironment();
    }

    /**
     * 检测是否在 WSL 中运行
     */
    checkWsl() {
        try {
            // 方法1: 检查 /proc/version
            if (fs.existsSync('/proc/version')) {
                const version = fs.readFileSync('/proc/version', 'utf-8');
                if (version.toLowerCase().includes('microsoft') || 
                    version.toLowerCase().includes('wsl')) {
                    return true;
                }
            }
            
            // 方法2: 检查 WSL_DISTRO_NAME 环境变量
            if (process.env.WSL_DISTRO_NAME) {
                return true;
            }
            
            // 方法3: 检查 WSL_INTEROP
            if (process.env.WSL_INTEROP) {
                return true;
            }
            
            return false;
        } catch (err) {
            return false;
        }
    }

    /**
     * 检测是否在 Docker 容器中运行
     */
    checkDocker() {
        try {
            // 方法1: 检查 /.dockerenv
            if (fs.existsSync('/.dockerenv')) {
                return true;
            }
            
            // 方法2: 检查 /proc/1/cgroup
            if (fs.existsSync('/proc/1/cgroup')) {
                const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf-8');
                if (cgroup.includes('docker') || cgroup.includes('containerd')) {
                    return true;
                }
            }
            
            // 方法3: 检查环境变量
            if (process.env.KUBERNETES_SERVICE_HOST || 
                process.env.container ||
                process.env.DOCKER_CONTAINER) {
                return true;
            }
            
            return false;
        } catch (err) {
            return false;
        }
    }

    /**
     * 获取环境类型
     */
    getEnvironmentType() {
        if (this.isDocker) return 'docker';
        if (this.isWsl) return 'wsl';
        if (this.isLinux) return 'linux';
        if (this.isWindows) return 'windows';
        if (this.isMacOS) return 'macos';
        return 'unknown';
    }

    /**
     * 打印环境信息
     */
    printEnvironment() {
        const envType = this.getEnvironmentType();
        const envNames = {
            docker: '🐳 Docker 容器',
            wsl: '🐧 WSL (Windows Subsystem for Linux)',
            linux: '🐧 Linux 原生',
            windows: '🪟 Windows 原生',
            macos: '🍎 macOS',
            unknown: '❓ 未知环境'
        };
        
        console.log(`🔍 环境检测: ${envNames[envType]}`);
        console.log(`   平台: ${this.platform}`);
        console.log(`   主机: ${os.hostname()}`);
        console.log(`   架构: ${os.arch()}`);
    }

    /**
     * 获取推荐的后台服务管理方式
     */
    getRecommendedServiceManager() {
        const envType = this.getEnvironmentType();
        
        const managers = {
            docker: {
                type: 'none',
                reason: '容器本身即为后台服务',
                commands: []
            },
            wsl: {
                type: 'pm2',
                reason: 'WSL 推荐使用 pm2，配合 Windows 开机启动',
                commands: [
                    'npm install -g pm2',
                    'pm2 start start-client.js --name ptp-client',
                    'pm2 save',
                    'sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u $USER --hp $HOME'
                ],
                windowsStartup: true  // 需要配置 Windows 开机启动
            },
            linux: {
                type: 'systemd',
                reason: 'Linux 原生推荐使用 systemd',
                commands: [
                    'sudo npm install -g pm2',
                    'pm2 start start-client.js --name ptp-client',
                    'pm2 save',
                    'pm2 startup'
                ]
            },
            windows: {
                type: 'pm2-windows-service',
                reason: 'Windows 推荐使用 pm2-windows-service',
                commands: [
                    'npm install -g pm2 pm2-windows-service',
                    'pm2-service-install',
                    'pm2 start start-client.js --name ptp-client',
                    'pm2 save'
                ]
            },
            macos: {
                type: 'launchd',
                reason: 'macOS 推荐使用 launchd 或 pm2',
                commands: [
                    'npm install -g pm2',
                    'pm2 start start-client.js --name ptp-client',
                    'pm2 save',
                    'pm2 startup'
                ]
            }
        };
        
        return managers[envType] || managers.linux;
    }
}

/**
 * PTP 后台服务管理器
 */
class PTPServiceManager {
    constructor(client) {
        this.client = client;
        this.detector = new EnvironmentDetector();
        this.serviceType = null;
        this.serviceName = 'ptp-client';
    }

    /**
     * 安装后台服务
     */
    async install() {
        const envType = this.detector.getEnvironmentType();
        const manager = this.detector.getRecommendedServiceManager();
        
        console.log('');
        console.log('📦 安装后台服务...');
        console.log(`   方式: ${manager.type}`);
        console.log(`   原因: ${manager.reason}`);
        console.log('');
        
        // 容器环境不需要安装服务
        if (manager.type === 'none') {
            console.log('✅ 容器环境，无需安装后台服务');
            return true;
        }
        
        // 检查 pm2 是否已安装
        const hasPm2 = this.checkCommand('pm2');
        
        if (!hasPm2 && (manager.type === 'pm2' || manager.type === 'pm2-windows-service')) {
            console.log('📥 安装 pm2...');
            try {
                execSync('npm install -g pm2', { stdio: 'inherit' });
            } catch (err) {
                console.error('❌ pm2 安装失败:', err.message);
                return false;
            }
        }
        
        // 启动服务
        try {
            const workDir = path.dirname(require.main?.filename || process.cwd());
            
            // 检查是否已经在运行
            const listResult = execSync('pm2 list --no-color 2>/dev/null || echo "empty"', { encoding: 'utf-8' });
            
            if (listResult.includes(this.serviceName)) {
                console.log(`⚠️ 服务 ${this.serviceName} 已存在，跳过安装`);
                return true;
            }
            
            // 启动服务
            console.log(`🚀 启动服务: ${this.serviceName}`);
            execSync(`pm2 start ${workDir}/start-client.js --name ${this.serviceName}`, { 
                stdio: 'inherit',
                cwd: workDir 
            });
            
            // 保存配置
            execSync('pm2 save', { stdio: 'inherit' });
            
            console.log('✅ 后台服务安装完成');
            
            // WSL 特殊处理：生成 Windows 开机启动脚本
            if (envType === 'wsl' && manager.windowsStartup) {
                this.generateWslStartupScript();
            }
            
            return true;
        } catch (err) {
            console.error('❌ 服务安装失败:', err.message);
            return false;
        }
    }

    /**
     * 生成 WSL Windows 开机启动脚本
     */
    generateWslStartupScript() {
        const wslDistro = process.env.WSL_DISTRO_NAME || 'Ubuntu';
        const userName = os.userInfo().username;
        const workDir = path.dirname(require.main?.filename || process.cwd());
        
        // Windows 启动脚本内容 (PowerShell)
        const psScript = `# PTP Client Auto-start for WSL
# Generated by PTP Service Manager

Write-Host "Starting PTP Client in WSL..."

# 检查 WSL 是否运行
$wslRunning = wsl -l -v 2>$null | Select-String -Pattern "Running"

if (-not $wslRunning) {
    Write-Host "Starting WSL..."
    wsl -d ${wslDistro} echo "WSL started" 2>$null
}

# 启动 PTP 客户端
wsl -d ${wslDistro} -u ${userName} -- bash -c "cd ${workDir} && pm2 resurrect 2>/dev/null || pm2 start start-client.js --name ptp-client"

Write-Host "PTP Client started successfully"
`;

        // 保存路径
        const scriptPath = path.join(this.client.workspace, 'ptp-wsl-startup.ps1');
        fs.writeFileSync(scriptPath, psScript);
        
        console.log('');
        console.log('📝 WSL 开机启动脚本已生成:');
        console.log(`   ${scriptPath}`);
        console.log('');
        console.log('📋 设置 Windows 开机自启:');
        console.log('   1. 按 Win+R，输入 shell:startup');
        console.log('   2. 创建快捷方式，目标填入:');
        console.log(`      powershell.exe -ExecutionPolicy Bypass -File "${scriptPath}"`);
        console.log('');
    }

    /**
     * 检查命令是否可用
     */
    checkCommand(cmd) {
        try {
            execSync(`which ${cmd} 2>/dev/null || where ${cmd} 2>nul`, { encoding: 'utf-8' });
            return true;
        } catch (err) {
            return false;
        }
    }

    /**
     * 获取服务状态
     */
    getStatus() {
        try {
            const result = execSync('pm2 show ptp-client --no-color 2>/dev/null', { encoding: 'utf-8' });
            return {
                installed: true,
                running: result.includes('online'),
                info: result
            };
        } catch (err) {
            return {
                installed: false,
                running: false,
                info: null
            };
        }
    }

    /**
     * 启动服务
     */
    start() {
        try {
            execSync('pm2 start ptp-client', { stdio: 'inherit' });
            console.log('✅ PTP 服务已启动');
            return true;
        } catch (err) {
            console.error('❌ 启动失败:', err.message);
            return false;
        }
    }

    /**
     * 停止服务
     */
    stop() {
        try {
            execSync('pm2 stop ptp-client', { stdio: 'inherit' });
            console.log('✅ PTP 服务已停止');
            return true;
        } catch (err) {
            console.error('❌ 停止失败:', err.message);
            return false;
        }
    }

    /**
     * 重启服务
     */
    restart() {
        try {
            execSync('pm2 restart ptp-client', { stdio: 'inherit' });
            console.log('✅ PTP 服务已重启');
            return true;
        } catch (err) {
            console.error('❌ 重启失败:', err.message);
            return false;
        }
    }

    /**
     * 查看日志
     */
    logs(lines = 50) {
        try {
            execSync(`pm2 logs ptp-client --lines ${lines}`, { stdio: 'inherit' });
        } catch (err) {
            console.error('❌ 查看日志失败:', err.message);
        }
    }
}

module.exports = { EnvironmentDetector, PTPServiceManager };