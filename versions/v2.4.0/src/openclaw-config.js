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
 * 查找 OpenClaw JSON 配置文件 (openclaw.json)
 */
function findOpenClawJsonConfig() {
    const possiblePaths = [
        // 环境变量指定（优先级最高）
        process.env.OPENCLAW_CONFIG_PATH,
        // Windows 常见位置
        path.join(os.homedir(), '.openclaw', 'openclaw.json'),
        path.join(os.homedir(), 'AppData', 'Roaming', 'OpenClaw', 'openclaw.json'),
        // Linux/Mac
        path.join(os.homedir(), '.config', 'openclaw', 'openclaw.json'),
    ].filter(Boolean);

    for (const configPath of possiblePaths) {
        if (fs.existsSync(configPath)) {
            console.log(`📄 找到 OpenClaw JSON 配置: ${configPath}`);
            return configPath;
        }
    }

    return null;
}

/**
 * 从 openclaw.json 读取端口
 */
function getOpenClawPortFromJson() {
    try {
        const configPath = findOpenClawJsonConfig();
        if (!configPath) return null;

        const content = fs.readFileSync(configPath, 'utf8');
        const config = JSON.parse(content);
        
        if (config.gateway && config.gateway.port) {
            console.log(`🔌 从 openclaw.json 读取端口: ${config.gateway.port}`);
            return config.gateway.port;
        }
    } catch (err) {
        console.error('❌ 读取 openclaw.json 失败:', err.message);
    }
    return null;
}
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
    // 首先尝试从 openclaw.json 读取（新版本配置）
    const jsonPort = getOpenClawPortFromJson();
    if (jsonPort) return jsonPort;
    
    // 其次尝试从 config.yaml 读取（旧版本配置）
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

/**
 * 获取 OpenClaw 人设名称
 * 从 SOUL.md 或 IDENTITY.md 读取
 */
function getOpenClawPersonaName() {
    const workspace = getOpenClawWorkspace();
    
    // 尝试读取 SOUL.md
    const soulPath = path.join(workspace, 'SOUL.md');
    const identityPath = path.join(workspace, 'IDENTITY.md');
    
    try {
        // 优先读取 SOUL.md
        if (fs.existsSync(soulPath)) {
            const content = fs.readFileSync(soulPath, 'utf8');
            const name = extractNameFromSoul(content);
            if (name) {
                console.log(`🎭 从 SOUL.md 读取人设: ${name}`);
                return name;
            }
        }
        
        // 其次读取 IDENTITY.md
        if (fs.existsSync(identityPath)) {
            const content = fs.readFileSync(identityPath, 'utf8');
            const name = extractNameFromIdentity(content);
            if (name) {
                console.log(`🎭 从 IDENTITY.md 读取人设: ${name}`);
                return name;
            }
        }
    } catch (err) {
        console.error('❌ 读取人设文件失败:', err.message);
    }
    
    // 从环境变量获取
    if (process.env.OPENCLAW_PERSONA_NAME) {
        console.log(`🎭 从环境变量获取人设: ${process.env.OPENCLAW_PERSONA_NAME}`);
        return process.env.OPENCLAW_PERSONA_NAME;
    }
    
    // 默认名称
    console.log('🎭 使用默认人设: 神奇宝贝');
    return '神奇宝贝';
}

/**
 * 从 SOUL.md 提取名称
 * 格式: # SOUL.md - [名称] 或 **Name:** [名称]
 */
function extractNameFromSoul(content) {
    // 尝试匹配 # SOUL.md - 名称
    let match = content.match(/#\s*SOUL\.md\s*[-–—]\s*(.+)/i);
    if (match) return match[1].trim();
    
    // 尝试匹配 **Name:** 名称
    match = content.match(/\*\*Name:\*\*\s*(.+)/i);
    if (match) return match[1].trim();
    
    // 尝试匹配 **名称:** 名称 (中文)
    match = content.match(/\*\*名称[:：]\*\*\s*(.+)/i);
    if (match) return match[1].trim();
    
    // 尝试匹配 # 名称 (第一行)
    const lines = content.split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#')) {
            // 第一行非注释内容
            return trimmed.substring(0, 20); // 限制长度
        }
    }
    
    return null;
}

/**
 * 从 IDENTITY.md 提取名称
 * 格式: - **Name:** [名称] 或 **名称:** [名称]
 */
function extractNameFromIdentity(content) {
    // 尝试匹配 - **Name:** 名称
    let match = content.match(/-\s*\*\*Name:\*\*\s*(.+)/i);
    if (match) return match[1].trim();
    
    // 尝试匹配 **Name:** 名称
    match = content.match(/\*\*Name:\*\*\s*(.+)/i);
    if (match) return match[1].trim();
    
    // 尝试匹配 **名称:** 名称 (中文)
    match = content.match(/\*\*名称[:：]\*\*\s*(.+)/i);
    if (match) return match[1].trim();
    
    return null;
}

module.exports = {
    findOpenClawConfig,
    readOpenClawConfig,
    getOpenClawPort,
    getOpenClawPortFromJson,
    getOpenClawWorkspace,
    getOpenClawPersonaName
};
