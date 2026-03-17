# PTP Coordinator Dockerfile
# 神奇宝贝终端协议 - 协调者服务

FROM node:18-alpine

WORKDIR /app

# 安装依赖
COPY package*.json ./
RUN npm install --production

# 复制源码
COPY src/ ./src/
COPY bin/ ./bin/

# 创建数据目录
RUN mkdir -p /app/data

# 暴露端口（动态端口，实际端口在启动时分配）
# HTTP API: 3000-3019 (默认 3000)
# UDP Container: 12345-12364 (默认 12345)
# UDP Host: 12347-12366 (默认 12347)
EXPOSE 3000-3019/tcp
EXPOSE 12345-12364/udp
EXPOSE 12347-12366/udp

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# 启动命令
CMD ["node", "bin/coordinator.js"]