@echo off
chcp 65001 >nul
title CAS 自检
if not exist "%~dp0程序\node.exe" (
  echo [X] 缺少 程序\node.exe - 请把整个压缩包重新解压，不要只复制部分文件。
  echo.
  pause
  exit /b 1
)
"%~dp0程序\node.exe" "%~dp0selfcheck.js"
echo.
pause
