#!/usr/bin/env python3
"""
GitHub 自动上传脚本
在本地运行，不需要把密码给任何人
"""

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
import time
import os

def upload_to_github():
    # 配置
    USERNAME = "2606335243@qq.com"
    PASSWORD = "Xiantuer123.."
    REPO_NAME = "pokemon-terminal-protocol"
    LOCAL_PATH = r"G:\OpenClaw\.openclaw\workspace\pokemon-terminal-protocol"
    
    # 启动浏览器
    driver = webdriver.Chrome()
    wait = WebDriverWait(driver, 10)
    
    try:
        # 1. 登录 GitHub
        driver.get("https://github.com/login")
        wait.until(EC.presence_of_element_located((By.ID, "login_field"))).send_keys(USERNAME)
        driver.find_element(By.ID, "password").send_keys(PASSWORD)
        driver.find_element(By.NAME, "commit").click()
        
        # 2. 创建仓库
        driver.get("https://github.com/new")
        wait.until(EC.presence_of_element_located((By.ID, "react-aria-2"))).send_keys(REPO_NAME)
        time.sleep(1)
        driver.find_element(By.CSS_SELECTOR, "button[type='submit']").click()
        
        # 3. 等待创建完成，获取推送命令
        wait.until(EC.presence_of_element_located((By.CLASS_NAME, "js-upload-avatar")))
        
        print("✅ GitHub 仓库创建成功!")
        print(f"🔗 地址: https://github.com/{USERNAME}/{REPO_NAME}")
        
        # 4. 使用 git 命令行推送
        os.chdir(LOCAL_PATH)
        os.system("git init")
        os.system(f"git config user.email '{USERNAME}'")
        os.system("git config user.name 'Auto Uploader'")
        os.system("git add .")
        os.system('git commit -m "Initial commit"')
        os.system(f"git remote add origin https://github.com/{USERNAME}/{REPO_NAME}.git")
        
        # 使用 git credential helper 避免密码暴露在命令行
        os.system("git config credential.helper cache")
        os.system("git push -u origin main")
        
        print("✅ 代码推送完成!")
        
    finally:
        driver.quit()

if __name__ == "__main__":
    print("⚠️  这个脚本会在本地浏览器中自动操作 GitHub")
    print("⚠️  你的密码只会在你自己的电脑上处理")
    input("按 Enter 开始...")
    upload_to_github()
