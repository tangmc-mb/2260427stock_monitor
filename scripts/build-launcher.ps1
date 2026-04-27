$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$compiler = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$source = Join-Path $projectRoot "launcher\MonitorLauncher.cs"
$output = Join-Path $projectRoot "AShareMonitorLauncher.exe"

if (-not (Test-Path $compiler)) {
  throw "未找到 C# 编译器: $compiler"
}

if (-not (Test-Path $source)) {
  throw "未找到启动器源码: $source"
}

& $compiler `
  /nologo `
  /target:winexe `
  /out:$output `
  /reference:System.dll `
  /reference:System.Windows.Forms.dll `
  /reference:System.Drawing.dll `
  $source

Write-Host "已生成启动器: $output"
