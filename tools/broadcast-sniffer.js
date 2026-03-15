#!/usr/bin/env node
/**
 * UDP Broadcast Sniffer
 * UDP 广播包监听工具
 * 
 * 功能：
 * - 监听所有 UDP 广播包
 * - 显示发送者 IP、端口、内容
 * - 统计广播频率
 * - 过滤特定端口或协议
 * 
 * 用法：
 * node broadcast-sniffer.js [选项]
 * 
 * 选项：
 *   -p, --port <port>    监听特定端口 (默认: 0 = 所有端口)
 *   -f, --filter <str>   过滤包含特定字符串的内容
 *   -j, --json           以 JSON 格式输出
 *   -s, --silent         静默模式，只显示统计
 *   -h, --help           显示帮助
 */

const dgram = require('dgram');
const os = require('os');

// 解析命令行参数
const args = process.argv.slice(2);
const options = {
    port: 0,  // 0 = 所有端口
    filter: null,
    json: false,
    silent: false,
    help: false
};

for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
        case '-p':
        case '--port':
            options.port = parseInt(args[++i]) || 0;
            break;
        case '-f':
        case '--filter':
            options.filter = args[++i];
            break;
        case '-j':
        case '--json':
            options.json = true;
            break;
        case '-s':
        case '--silent':
            options.silent = true;
            break;
        case '-h':
        case '--help':
            options.help = true;
            break;
    }
}

if (options.help) {
    console.log(`
╔════════════════════════════════════════════════════════╗
║         🔍 UDP Broadcast Sniffer 广播监听工具          ║
╚════════════════════════════════════════════════════════╝

用法: node broadcast-sniffer.js [选项]

选项:
  -p, --port <port>    监听特定端口 (默认: 0 = 所有端口)
  -f, --filter <str>   过滤包含特定字符串的内容
  -j, --json           以 JSON 格式输出
  -s, --silent         静默模式，只显示统计
  -h, --help           显示帮助

示例:
  node broadcast-sniffer.js              # 监听所有广播
  node broadcast-sniffer.js -p 12345     # 只监听端口 12345
  node broadcast-sniffer.js -f PTP       # 只显示包含 PTP 的包
  node broadcast-sniffer.js -j           # JSON 格式输出
`);
    process.exit(0);
}

// 统计数据
const stats = {
    startTime: Date.now(),
    totalPackets: 0,
    uniqueSources: new Set(),
    portStats: new Map(),
    protocolStats: new Map()
};

// 颜色代码
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
    bgBlue: '\x1b[44m'
};

// 清屏函数
function clearScreen() {
    console.clear();
}

// 打印标题
function printHeader() {
    console.log(`
╔════════════════════════════════════════════════════════╗
║         🔍 UDP Broadcast Sniffer 广播监听工具          ║
╠════════════════════════════════════════════════════════╣
║  监听端口: ${(options.port || '所有').toString().padEnd(40)} ║
║  过滤条件: ${(options.filter || '无').toString().padEnd(40)} ║
║  本机 IP:  ${getLocalIPs().join(', ').padEnd(40)} ║
╚════════════════════════════════════════════════════════╝
`);
}

// 获取本机 IP
function getLocalIPs() {
    const ips = [];
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                ips.push(iface.address);
            }
        }
    }
    return ips;
}

// 格式化时间
function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString('zh-CN', { 
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3
    });
}

// 格式化数据大小
function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

// 尝试解析 JSON
function tryParseJSON(str) {
    try {
        return JSON.parse(str);
    } catch {
        return null;
    }
}

// 检测协议类型
function detectProtocol(data) {
    if (data.includes('PTP')) return 'PTP';
    if (data.includes('HTTP')) return 'HTTP';
    if (data.includes('SSDP')) return 'SSDP';
    if (data.includes('mDNS')) return 'mDNS';
    if (data.includes('DHCP')) return 'DHCP';
    return 'Unknown';
}

// 打印广播包
function printPacket(msg, rinfo) {
    if (options.silent) return;
    
    const data = msg.toString();
    
    // 过滤
    if (options.filter && !data.includes(options.filter)) {
        return;
    }
    
    // JSON 模式
    if (options.json) {
        console.log(JSON.stringify({
            timestamp: Date.now(),
            time: formatTime(Date.now()),
            source: {
                ip: rinfo.address,
                port: rinfo.port
            },
            size: msg.length,
            data: data.substring(0, 1000) // 限制长度
        }));
        return;
    }
    
    // 格式化输出
    const protocol = detectProtocol(data);
    const jsonData = tryParseJSON(data);
    
    console.log(`${colors.cyan}[${formatTime(Date.now())}]${colors.reset} ${colors.green}${rinfo.address}:${rinfo.port}${colors.reset} ${colors.dim}→${colors.reset} ${colors.yellow}广播${colors.reset}`);
    console.log(`  ${colors.dim}协议:${colors.reset} ${colors.bright}${protocol}${colors.reset}  ${colors.dim}大小:${colors.reset} ${formatBytes(msg.length)}`);
    
    // 尝试美化 JSON
    if (jsonData) {
        console.log(`  ${colors.dim}数据:${colors.reset}`);
        console.log(JSON.stringify(jsonData, null, 2).split('\n').map(line => '    ' + line).join('\n'));
    } else {
        // 截断长字符串
        const displayData = data.length > 200 ? data.substring(0, 200) + '...' : data;
        console.log(`  ${colors.dim}数据:${colors.reset} ${displayData}`);
    }
    
    console.log('─'.repeat(60));
}

// 打印统计
function printStats() {
    const runtime = (Date.now() - stats.startTime) / 1000;
    const pps = (stats.totalPackets / runtime).toFixed(2);
    
    console.log(`\n${colors.bgBlue}${colors.white} 统计信息 ${colors.reset}`);
    console.log(`  运行时间: ${runtime.toFixed(0)} 秒`);
    console.log(`  总包数: ${stats.totalPackets} (${pps} 包/秒)`);
    console.log(`  唯一源: ${stats.uniqueSources.size} 个`);
    
    if (stats.portStats.size > 0) {
        console.log(`\n  端口分布:`);
        const sortedPorts = Array.from(stats.portStats.entries()).sort((a, b) => b[1] - a[1]);
        for (const [port, count] of sortedPorts.slice(0, 10)) {
            console.log(`    端口 ${port}: ${count} 包`);
        }
    }
    
    if (stats.protocolStats.size > 0) {
        console.log(`\n  协议分布:`);
        const sortedProtocols = Array.from(stats.protocolStats.entries()).sort((a, b) => b[1] - a[1]);
        for (const [proto, count] of sortedProtocols) {
            console.log(`    ${proto}: ${count} 包`);
        }
    }
}

// 主程序
function main() {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    
    socket.on('error', (err) => {
        console.error(`${colors.red}错误:${colors.reset}`, err.message);
        process.exit(1);
    });
    
    socket.on('message', (msg, rinfo) => {
        // 更新统计
        stats.totalPackets++;
        stats.uniqueSources.add(`${rinfo.address}:${rinfo.port}`);
        
        const portKey = rinfo.port.toString();
        stats.portStats.set(portKey, (stats.portStats.get(portKey) || 0) + 1);
        
        const protocol = detectProtocol(msg.toString());
        stats.protocolStats.set(protocol, (stats.protocolStats.get(protocol) || 0) + 1);
        
        // 打印包
        printPacket(msg, rinfo);
    });
    
    // 绑定到端口
    const bindPort = options.port || 0;
    socket.bind(bindPort, () => {
        const address = socket.address();
        
        // 设置广播权限
        socket.setBroadcast(true);
        
        // 尝试加入多播组
        try {
            socket.addMembership('239.255.255.250');
        } catch (err) {
            // 忽略错误
        }
        
        if (!options.silent) {
            printHeader();
            console.log(`${colors.green}✓${colors.reset} 监听已启动，端口: ${address.port}`);
            console.log(`${colors.dim}等待广播包...${colors.reset}\n`);
        }
    });
    
    // 定期打印统计
    if (!options.json) {
        setInterval(() => {
            if (!options.silent) {
                printStats();
            }
        }, 30000); // 每30秒
    }
    
    // 优雅退出
    process.on('SIGINT', () => {
        console.log(`\n${colors.yellow}正在停止...${colors.reset}`);
        socket.close();
        printStats();
        process.exit(0);
    });
}

// 启动
main();
