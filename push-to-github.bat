@echo off
chcp 65001
echo 🌟 Pokemon Terminal Protocol - 推送到 GitHub
echo ================================================
echo.

REM 进入目录
cd /d "G:\OpenClaw\.openclaw\workspace\pokemon-terminal-protocol"

echo 📁 当前目录: %CD%
echo.

REM 初始化 Git（如果还没初始化）
if not exist ".git" (
    echo 🔧 初始化 Git 仓库...
    git init
)

echo 📧 配置 Git 用户信息...
git config user.email "2606335243@qq.com"
git config user.name "GitHub User"

echo 📦 添加文件...
git add .

echo 💾 提交代码...
git commit -m "🌟 Pokemon Terminal Protocol v1.0" || echo 已提交过，继续...

echo.
echo 🔗 请先在 GitHub 创建空仓库：https://github.com/new
echo    仓库名：pokemon-terminal-protocol
echo.
set /p USERNAME="请输入你的 GitHub 用户名:"

echo 🌐 添加远程仓库...
git remote remove origin 2>nul
git remote add origin https://github.com/%USERNAME%/pokemon-terminal-protocol.git

echo.
echo 🚀 推送到 GitHub...
echo ⚠️  首次推送会弹出窗口要求输入用户名和密码/Token
echo.
pause

git push -u origin main
if errorlevel 1 (
    echo 尝试 master 分支...
    git push -u origin master
)

echo.
echo ✅ 完成！
pause
