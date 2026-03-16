# Pokemon Terminal Protocol 更新日志

## v2.1.0 (2026-03-16)

### 🔄 端口冲突自动检测与切换

解决了多实例部署时端口冲突的问题。

**新增功能：**

1. **Web 面板端口自动切换**
   - 默认端口: 28882
   - 端口范围: 28882 ~ 28900
   - 被占用时自动切换到可用端口
   - Web 面板显示端口切换警告

2. **UDP 发现端口自动切换**
   - 默认端口: 12345
   - 端口范围: 12345 ~ 12355
   - 被占用时自动切换到可用端口
   - 广播时同时发送到默认端口和实际端口

**修改的文件：**
- `src/web-dashboard.js` - 添加端口检测和异步启动
- `src/lan-discovery.js` - 添加端口检测和智能切换
- `src/client.js` - 适配异步 Web 启动

**使用示例：**
```bash
# 第一个实例使用 28882
node start-client.js

# 第二个实例自动切换到 28883
node start-client-multi.js xiantuer-002 皮卡丘 28883 26661
```

**日志输出：**
```
⚠️ Web 端口 28882 已被占用，尝试其他端口...
✅ 找到可用 Web 端口: 28883
📌 Web 端口从 28882 切换到 28883
🌐 Web 控制面板: http://localhost:28883
```

---

## v1.7.0 (2026-03-16)

### 📢 API配置广播同步 (PTP_API_CONFIG)

通过PTP协议广播API密钥配置到整个集群网络。

**功能特性:**
- 客户端可以通过UDP广播发送API配置
- 协调者接收并存储API配置
- Web面板自动接收并合并API配置
- 支持API配置去重和持久化存储

**使用方式:**
```javascript
// 客户端广播API配置
client.broadcastApis([
    { id: '1', name: 'Claude', ... },
    { id: '2', name: 'GPT', ... }
]);
```

**API端点:**
- `GET /api/apis/received` - 获取接收到的API配置
- `POST /api/apis/broadcast` - 手动推送API配置

**Web面板集成:**
- 每10秒自动轮询接收API配置
- 自动去重并更新本地localStorage
- 显示来源信息和接收时间

### 默认推送的API列表
1. **Anthropic Claude** - Claude 3.5/3.7 Sonnet (主力模型)
2. **OpenAI GPT** - GPT-4o / GPT-4o-mini
3. **Moonshot Kimi** - Kimi k1.5 / Moonshot v1
4. **Google Gemini** - Gemini 2.0 Flash / Pro
5. **DeepSeek** - DeepSeek V3 / R1

## 向后兼容
- 完全向后兼容，不影响现有功能
- 新功能通过消息类型识别
- 旧版本客户端会忽略未知消息类型

## 下一步计划
- [ ] 支持API配置加密传输
- [ ] 添加API配置权限控制
- [ ] 支持API配置版本管理
- [ ] 多实例负载均衡