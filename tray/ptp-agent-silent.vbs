' PTP Agent 无窗口启动器
' 使用 VBScript 启动，完全不显示命令窗口

Set objShell = CreateObject("WScript.Shell")
Set objFSO = CreateObject("Scripting.FileSystemObject")

' 获取脚本所在目录
strPath = WScript.ScriptFullName
strDir = objFSO.GetParentFolderName(strPath)

' 设置工作目录
objShell.CurrentDirectory = strDir & "\.."

' 启动 PTP Agent (无窗口)
objShell.Run "node start.js --agent", 0, False

' 0 = 隐藏窗口
' False = 不等待程序结束