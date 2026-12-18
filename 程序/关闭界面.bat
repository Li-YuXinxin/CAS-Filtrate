@echo off
chcp 65001 >nul
echo 正在关闭界面服务…
set "CAS_TOOL_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$root=[IO.Path]::GetFullPath('%~dp0'); $pids=@(); foreach($port in 7317..7336){ try{ $r=Invoke-RestMethod -Uri ('http://127.0.0.1:'+$port+'/api/ping') -TimeoutSec 1; if($r.app -eq 'cas-filter' -and $r.pid){ $pids += [int]$r.pid } }catch{} }; Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($root,[StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -match 'server\.js|scan\.js|build_data\.js|build_panel\.js|bodytype_reader\.js' } | ForEach-Object { $pids += [int]$_.ProcessId }; $pids = $pids | Sort-Object -Unique; if(-not $pids){ Write-Host '没有发现正在运行的界面服务。' } else { foreach($targetPid in $pids){ & taskkill.exe /PID $targetPid /T /F | Out-Null; Write-Host ('已结束进程树 ' + $targetPid) } }"
echo 已关闭。
ping 127.0.0.1 -n 2 >nul
