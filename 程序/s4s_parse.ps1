param(
  [Parameter(Mandatory=$true)][string]$BinPath,
  [Parameter(Mandatory=$true)][string]$IndexPath,
  [Parameter(Mandatory=$true)][string]$ResultPath,
  [Parameter(Mandatory=$true)][string]$DllPath
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $DllPath)) {
  Write-Output "S4S_DLL_NOT_FOUND"
  exit 2
}

try {
  $asm = [Reflection.Assembly]::LoadFrom($DllPath)
  $casType = $asm.GetType('S4Studio.Data.IO.CAS.CASPartResource')
  if (-not $casType) { Write-Output "S4S_TYPE_NOT_FOUND"; exit 3 }
} catch {
  Write-Output ("S4S_LOAD_FAIL: " + $_.Exception.Message)
  exit 4
}

$ver = ""
try { $ver = (Get-Item -LiteralPath $DllPath).VersionInfo.FileVersion } catch {}

$man = Get-Content -LiteralPath $IndexPath -Raw | ConvertFrom-Json
$bin = [IO.File]::ReadAllBytes($BinPath)

$result = @{}
$ok = 0; $fail = 0
$failMsgs = @{}
$sw = [Diagnostics.Stopwatch]::StartNew()
$total = @($man).Count
$stepDo = [Math]::Max(1, [Math]::Floor($total / 40))
$i = 0

foreach ($m in $man) {
  $i++
  try {
    $bytes = New-Object byte[] $m.len
    [Array]::Copy($bin, $m.off, $bytes, 0, $m.len)
    $obj = [Activator]::CreateInstance($casType)
    $ms = New-Object IO.MemoryStream(,$bytes)
    $obj.Read($ms)
    $bt = [int]$obj.BodyType
    $result[[string]$m.inst] = $bt
    $ok++
  } catch {
    $fail++
    $k = $_.Exception.GetType().Name + ": " + $_.Exception.Message
    if ($k.Length -gt 100) { $k = $k.Substring(0, 100) }
    if ($failMsgs.ContainsKey($k)) { $failMsgs[$k]++ } else { $failMsgs[$k] = 1 }
  }
  if ($total -gt 500 -and ($i % $stepDo) -eq 0) { Write-Output ("PROG " + $i + "/" + $total) }
}
$sw.Stop()

$json = $result | ConvertTo-Json -Depth 3 -Compress
[IO.File]::WriteAllText($ResultPath, $json, (New-Object System.Text.UTF8Encoding($false)))

if ($failMsgs.Count -gt 0) {
  $top = $failMsgs.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 3
  foreach ($t in $top) { Write-Output ("FAILTIP " + $t.Value + " x " + $t.Key) }
}

Write-Output ("S4S_DLL=" + $DllPath)
Write-Output ("S4S_VER=" + $ver)
Write-Output ("OK=" + $ok + " FAIL=" + $fail + " SEC=" + [math]::Round($sw.Elapsed.TotalSeconds,2))
