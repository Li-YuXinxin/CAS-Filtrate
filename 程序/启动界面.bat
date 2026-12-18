@echo off
chcp 65001 >nul
cd /d "%~dp0"
title CAS 主标签筛选
if not exist "..\ui\index.html" (
  echo 缺少 ui\index.html，文件不完整。
  pause
  exit /b
)

rem 已经开着一个界面就直接用那个，不再起第二个（避免双击出很多窗口）
"%~dp0node.exe" "%~dp0server.js" --probe
if not errorlevel 1 (
  exit /b
)

echo 正在启动界面…（首次会弹一次文件夹选择框，选你的 CC 库）
start "" /min "%~dp0node.exe" "%~dp0server.js"
ping 127.0.0.1 -n 2 >nul
exit
