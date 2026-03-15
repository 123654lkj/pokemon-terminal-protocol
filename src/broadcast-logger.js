/**
 * Broadcast Logger
 * 广播日志模块 - 记录所有广播事件
 */

const EventEmitter = require('events');

class BroadcastLogger extends EventEmitter {
    constructor(maxLogs = 1000) {
        super();
        this.logs = [];
        this.maxLogs = maxLogs;
        this.stats = {
            totalReceived: 0,
            totalSent: 0,
            bySource: new Map(),
            byType: new Map()
        };
    }

    /**
     * 记录接收到的广播
     */
    logReceived(data, source, sourceType = 'unknown') {
        const logEntry = {
            id: this.generateId(),
            timestamp: Date.now(),
            direction: 'received',
            source: source,  // { ip, port }
            sourceType: sourceType,  // 'container', 'host', 'unknown'
            data: data,
            type: data.type || 'unknown'
        };

        this.addLog(logEntry);
        this.updateStats(logEntry);
        
        this.emit('log', logEntry);
        return logEntry;
    }

    /**
     * 记录发送的广播
     */
    logSent(data, target, targetType = 'unknown') {
        const logEntry = {
            id: this.generateId(),
            timestamp: Date.now(),
            direction: 'sent',
            target: target,  // { ip, port }
            targetType: targetType,
            data: data,
            type: data.type || 'unknown'
        };

        this.addLog(logEntry);
        this.updateStats(logEntry);
        
        this.emit('log', logEntry);
        return logEntry;
    }

    /**
     * 添加日志
     */
    addLog(entry) {
        this.logs.unshift(entry);  // 最新的在前面
        
        // 限制日志数量
        if (this.logs.length > this.maxLogs) {
            this.logs = this.logs.slice(0, this.maxLogs);
        }
    }

    /**
     * 更新统计
     */
    updateStats(entry) {
        if (entry.direction === 'received') {
            this.stats.totalReceived++;
            const source = entry.sourceType;
            this.stats.bySource.set(source, (this.stats.bySource.get(source) || 0) + 1);
        } else {
            this.stats.totalSent++;
        }

        const type = entry.type;
        this.stats.byType.set(type, (this.stats.byType.get(type) || 0) + 1);
    }

    /**
     * 获取日志
     */
    getLogs(options = {}) {
        let logs = [...this.logs];

        // 过滤
        if (options.direction) {
            logs = logs.filter(l => l.direction === options.direction);
        }
        if (options.sourceType) {
            logs = logs.filter(l => l.sourceType === options.sourceType || l.targetType === options.sourceType);
        }
        if (options.type) {
            logs = logs.filter(l => l.type === options.type);
        }

        // 分页
        const limit = options.limit || 100;
        const offset = options.offset || 0;
        
        return {
            logs: logs.slice(offset, offset + limit),
            total: logs.length,
            limit,
            offset
        };
    }

    /**
     * 获取统计
     */
    getStats() {
        return {
            totalLogs: this.logs.length,
            totalReceived: this.stats.totalReceived,
            totalSent: this.stats.totalSent,
            bySource: Object.fromEntries(this.stats.bySource),
            byType: Object.fromEntries(this.stats.byType)
        };
    }

    /**
     * 生成唯一 ID
     */
    generateId() {
        return `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }

    /**
     * 清空日志
     */
    clear() {
        this.logs = [];
        this.stats = {
            totalReceived: 0,
            totalSent: 0,
            bySource: new Map(),
            byType: new Map()
        };
        this.emit('clear');
    }
}

module.exports = { BroadcastLogger };
