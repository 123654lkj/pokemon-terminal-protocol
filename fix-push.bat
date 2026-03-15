cd /d G:\OpenClaw\.openclaw\workspace\pokemon-terminal-protocol

echo "检查 Git 状态..."
git status

echo.
echo "检查当前分支..."
git branch

echo.
echo "创建 main 分支（如果不存在）..."
git checkout -b main

echo.
echo "重新推送到 GitHub..."
git push -u origin main

pause
