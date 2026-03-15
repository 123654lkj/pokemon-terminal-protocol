/**
 * OpenClaw 配置读取器
 * 自动读取 OpenClaw 配置文件获取端口号
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * 查找 OpenClaw 配置文件
 */
function findOpenClawConfig() {
    const possiblePaths = [
        // Windows 常见位置
        path.join(os.homedir(), 'AppData', 'Roaming', 'OpenClaw', 'config.yaml'),
        path.join(os.homedir(), 'AppData', 'Local', 'OpenClaw', 'config.yaml'),
        path.join(os.homedir(), '.openclaw', 'config.yaml'),
        // Linux/Mac
        path.join(os.homedir(), '.config', 'openclaw', 'config.yaml'),
        path.join(os.homedir(), '.openclaw', 'config.yaml'),
        // 当前目录
        path.join(process.cwd(), 'config.yaml'),
        path.join(process.cwd(), '.openclaw', 'config.yaml'),
        // 环境变量指定
        process.env.OPENCLAW_CONFIG_PATH,
    ].filter(Boolean);

    for (const configPath of possiblePaths) {
        if (fs.existsSync(configPath)) {
            console.log(`📄 找到 OpenClaw 配置文件: ${configPath}`);
            return configPath;
        }
    }

    return null;
}

/**
 * 解析 YAML 配置（简化版）
 */
function parseYaml(content) {
    const config = {};
    const lines = content.split('\n');
    
    for (const line of lines) {
        // 跳过注释和空行
        if (line.trim().startsWith('#') || !line.trim()) continue;
        
        // 解析 key: value
        const match = line.match(/^(\w+):\s*(.+)$/);
        if (match) {
            const [, key, value] = match;
            // 尝试转换为数字
            config[key] = isNaN(value) ? value.trim() : parseInt(value);
        }
    }
    
    return config;
}

/**
 * 读取 OpenClaw 配置
 */
function readOpenClawConfig() {
    const configPath = findOpenClawConfig();
    
    if (!configPath) {
        console.log('⚠️  未找到 OpenClaw 配置文件，使用默认端口');
        return null;
    }

    try {
        const content = fs.readFileSync(configPath, 'utf8');
        const config = parseYaml(content);
        
        console.log('✅ 成功读取 OpenClaw 配置');
        return config;
    } catch (err) {
        console.error('❌ 读取配置文件失败:', err.message);
        return null;
    }
}

/**
 * 获取 OpenClaw 端口
 */
function getOpenClawPort() {
    const config = readOpenClawConfig();
    
    if (config && config.port) {
        console.log(`🔌 OpenClaw 端口: ${config.port}`);
        return config.port;
    }
    
    // 尝试从环境变量获取
    if (process.env.OPENCLAW_PORT) {
        console.log(`🔌 从环境变量获取端口: ${process.env.OPENCLAW_PORT}`);
        return parseInt(process.env.OPENCLAW_PORT);
    }
    
    // 默认端口
    console.log('🔌 使用默认端口: 17897');
    return 17897;
}

/**
 * 获取 OpenClaw 工作目录
 */
function getOpenClawWorkspace() {
    const config = readOpenClawConfig();
    
    if (config && config.workspace) {
        return config.workspace;
    }
    
    if (process.env.OPENCLAW_WORKSPACE) {
        return process.env.OPENCLAW_WORKSPACE;
    }
    
    // 默认工作目录
    return path.join(os.homedir(), '.openclaw', 'workspace');
}

module.exports = {
    findOpenClawConfig,
    readOpenClawConfig,
    getOpenClawPort,
    getOpenClawWorkspace
};
