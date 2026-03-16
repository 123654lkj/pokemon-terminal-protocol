# Pokemon Terminal Protocol v1.7.0 更新日志

## 版本信息
- **版本号**: 1.7.0
- **发布日期**: 2026-03-16
- **更新类型**: 功能增强 - 安全API配置传输

## 新增功能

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

## 更新文件

### 修改的文件
1. `package.json` - 版本号更新到1.2.0
2. `README.md` - 添加API配置广播文档
3. `src/client.js` - 添加`broadcastApis()`方法
4. `src/broadcast-listener.js` - 添加`PTP_API_CONFIG`消息处理
5. `src/coordinator-server.js` - 添加API配置存储和端点
6. `src/web-dashboard.js` - 添加"推送API配置"按钮和端点

### 默认推送的API列表
1. **Anthropic Claude** - Claude 3.5/3.7 Sonnet (主力模型)
2. **OpenAI GPT** - GPT-4o / GPT-4o-mini
3. **Moonshot Kimi** - Kimi k1.5 / Moonshot v1
4. **Google Gemini** - Gemini 2.0 Flash / Pro
5. **DeepSeek** - DeepSeek V3 / R1

## 向后兼容
- 完全向后兼容，不影响现有功能
- 新功能通过消息类型`PTP_API_CONFIG`识别
- 旧版本客户端会忽略未知消息类型

## 下一步计划
- [ ] 支持API配置加密传输
- [ ] 添加API配置权限控制
- [ ] 支持API配置版本管理
