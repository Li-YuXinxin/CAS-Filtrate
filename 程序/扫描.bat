@echo off
chcp 65001 >nul
title CAS Scanner
"%~dp0node.exe" "%~dp0scan.js" %*
pause