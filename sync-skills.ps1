<#
  sync-skills.ps1 - 把本机已安装的技能复制进 Docker 构建上下文。

  用法：
    powershell -ExecutionPolicy Bypass -File .\sync-skills.ps1
    powershell -ExecutionPolicy Bypass -File .\sync-skills.ps1 -ProjectSkills D:\path\to\your-project\.agents\skills
    docker compose up -d --build

  排除名单：data\exclude.json 里的 glob 模式（默认 deploy-*）不会被复制，
  避免把含服务器地址、口令的部署类技能带进构建上下文。
#>
[CmdletBinding()]
param(
  [string]$GlobalSkills,
  [string]$GlobalLock,
  [string[]]$ProjectSkills,
  [string]$ProjectRoot,
  [string]$ProjectLock,
  [string]$Context,
  [string]$ExcludeFile
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $GlobalSkills) { $GlobalSkills = Join-Path $env:USERPROFILE '.agents\skills' }
if (-not $GlobalLock)   { $GlobalLock   = Join-Path $env:USERPROFILE '.agents\.skill-lock.json' }
if (-not $Context)      { $Context      = Join-Path $here 'build-context' }
if (-not $ExcludeFile)  { $ExcludeFile  = Join-Path $here 'data\exclude.json' }

# 兼容旧用法：-ProjectRoot <项目根> 等价于 -ProjectSkills <项目根>\.agents\skills
if (-not $ProjectSkills -and $ProjectRoot) {
  $ProjectSkills = @(Join-Path $ProjectRoot '.agents\skills')
}
if (-not $ProjectLock -and $ProjectRoot) {
  $ProjectLock = Join-Path $ProjectRoot 'skills-lock.json'
}

# 没有显式指定时，读本地配置 local.settings.json（已 gitignore）
if (-not $ProjectSkills) {
  $localSettings = Join-Path $here 'local.settings.json'
  if (Test-Path $localSettings) {
    try {
      $cfg = Get-Content -Raw -Encoding UTF8 $localSettings | ConvertFrom-Json
      if ($cfg.projectSkills) { $ProjectSkills = @($cfg.projectSkills) }
    } catch {
      Write-Warning ("本地配置读取失败，项目技能跳过：{0}" -f $localSettings)
    }
  }
}
$ProjectSkills = @($ProjectSkills | Where-Object { $_ })

function Get-ExcludePatterns([string]$path) {
  if (-not (Test-Path $path)) { return @() }
  try {
    $data = Get-Content -Raw -Encoding UTF8 $path | ConvertFrom-Json
    return @($data.exclude | Where-Object { $_ })
  } catch {
    Write-Warning ("排除名单读取失败，按空处理：{0}" -f $path)
    return @()
  }
}

function Copy-SkillDirs([string]$source, [string]$target, [string]$label, [string[]]$patterns) {
  if (-not (Test-Path $source)) {
    Write-Warning ("跳过 {0}：目录不存在 {1}" -f $label, $source)
    return 0
  }
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  $count = 0
  $skipped = 0
  Get-ChildItem -Directory $source | ForEach-Object {
    $name = $_.Name
    if (-not (Test-Path (Join-Path $_.FullName 'SKILL.md'))) { return }
    $hit = $false
    foreach ($p in $patterns) {
      if ($name -like $p) { $hit = $true; break }
    }
    if ($hit) {
      $skipped++
      return
    }
    Copy-Item -Recurse -Force $_.FullName (Join-Path $target $name)
    $count++
  }
  Write-Host ("  {0}: {1} 个技能 -> {2}，排除 {3} 个" -f $label, $count, $target, $skipped)
  return $count
}

$patterns = @(Get-ExcludePatterns $ExcludeFile)
if ($patterns.Count -gt 0) {
  Write-Host ("排除名单：{0}" -f ($patterns -join ', '))
}

Write-Host '准备构建上下文…'
if (Test-Path $Context) { Remove-Item -Recurse -Force $Context }
New-Item -ItemType Directory -Force -Path $Context | Out-Null

$g = Copy-SkillDirs $GlobalSkills (Join-Path $Context 'global') '全局' $patterns
$p = 0
if ($ProjectSkills) {
  foreach ($src in $ProjectSkills) {
    $label = if ($ProjectSkills.Count -gt 1) { "项目 [$src]" } else { '项目' }
    $p += Copy-SkillDirs $src (Join-Path $Context 'project') $label $patterns
  }
} else {
  Write-Host '  项目: 未指定（跳过；用 -ProjectSkills 或 local.settings.json 指定）'
}

if (Test-Path $GlobalLock) { Copy-Item $GlobalLock (Join-Path $Context 'global-lock.json') }
if ($ProjectLock -and (Test-Path $ProjectLock)) { Copy-Item $ProjectLock (Join-Path $Context 'project-lock.json') }

$size = (Get-ChildItem -Recurse -File $Context | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("完成：{0} 个技能目录，{1:N1} MB" -f ($g + $p), $size)
