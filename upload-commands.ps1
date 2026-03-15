# 在 PowerShell 中逐行运行这些命令

# 1. 进入目录
cd "G:\OpenClaw\.openclaw\workspace\pokemon-terminal-protocol"

# 2. 初始化 git
git init

# 3. 配置 git 用户名邮箱（替换为你的）
git config user.email "2606335243@qq.com"
git config user.name "你的GitHub用户名"

# 4. 添加所有文件
git add .

# 5. 提交
git commit -m "Pokemon Terminal Protocol v1.0"

# 6. 添加远程仓库（先在GitHub创建空仓库）
git remote add origin https://github.com/你的用户名/pokemon-terminal-protocol.git

# 7. 推送（会弹窗让你输入用户名密码/token）
git push -u origin main

Write-Host "✅ 完成！"
