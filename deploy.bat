#!/bin/bash
# 宝可梦终端协议 - 一键部署脚本
# 运行前请确保：
# 1. 已安装 Git
# 2. 已在 GitHub 创建空仓库：https://github.com/new
# 3. 知道你的 GitHub 用户名

echo "🌟 Pokemon Terminal Protocol 部署脚本"
echo ""

# 读取用户输入
read -p "请输入你的 GitHub 用户名: " USERNAME
read -p "请输入仓库名称 [pokemon-terminal-protocol]: " REPO_NAME
REPO_NAME=${REPO_NAME:-pokemon-terminal-protocol}

echo ""
echo "📋 部署步骤："
echo "1. 初始化 Git 仓库..."

# 进入目录
cd "$(dirname "$0")"

# 初始化 git
git init

# 配置用户信息
git config user.email "${USERNAME}@users.noreply.github.com"
git config user.name "${USERNAME}"

# 添加所有文件
git add .

# 提交
git commit -m "🌟 Initial commit: Pokemon Terminal Protocol v1.0

Features:
- Auto-discovery cluster coordination
- Heartbeat keepalive (30s)
- peers.json configuration sync
- Docker support
- Zero dependencies"

# 添加远程仓库
echo "2. 连接远程仓库..."
git remote add origin "https://github.com/${USERNAME}/${REPO_NAME}.git"

# 推送
echo "3. 推送到 GitHub..."
git push -u origin main || git push -u origin master

echo ""
echo "✅ 部署完成！"
echo ""
echo "🔗 仓库地址: https://github.com/${USERNAME}/${REPO_NAME}"
echo ""
echo "⚠️  重要提示："
echo "如果推送失败，请确保："
echo "1. 已在 GitHub 创建了同名空仓库"
echo "2. 已配置 Git 凭据管理器（会自动弹窗要求登录）"
echo "3. 有稳定的网络连接"
