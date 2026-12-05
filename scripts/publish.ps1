# Publish trae-ext-desc-translator to GitHub and Open VSX.
# Tokens are entered at runtime and never written to disk or the repository.
#
# Prerequisites:
#   1. GitHub PAT with "repo" scope.
#   2. Open VSX access token from https://open-vsx.org (sign in with GitHub, then Settings > Access Tokens).
#   3. Node.js and npm available in PATH.

$ErrorActionPreference = 'Stop'

$owner = 'NEWGETER'
$repo = 'trae-ext-desc-translator'
$namespace = 'NEWGETER'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Read-Secret([string]$Prompt) {
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  }
}

Write-Host '== Build and package ==' -ForegroundColor Cyan
npm run compile
if ($LASTEXITCODE -ne 0) { throw 'Compile failed.' }
npm run package
if ($LASTEXITCODE -ne 0) { throw 'Package failed.' }

$vsix = Get-ChildItem -Path $root -Filter '*.vsix' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $vsix) { throw 'No vsix file found.' }
$pkgPath = Join-Path $root 'package.json'
$pkg = [System.IO.File]::ReadAllText($pkgPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$tag = 'v' + $pkg.version
Write-Host ('Package: ' + $vsix.Name)

Write-Host '== GitHub repository ==' -ForegroundColor Cyan
$githubToken = Read-Secret 'GitHub PAT with repo scope (input hidden)'
if (-not $githubToken) { throw 'GitHub PAT is required.' }

$headers = @{
  Authorization = 'token ' + $githubToken
  Accept = 'application/vnd.github+json'
  'User-Agent' = 'trae-ext-desc-translator-publish'
}

$repoExists = $true
try {
  Invoke-RestMethod -Uri "https://api.github.com/repos/$owner/$repo" -Headers $headers -Method Get | Out-Null
  Write-Host "Repository exists: $owner/$repo"
} catch {
  $repoExists = $false
}

if (-not $repoExists) {
  $body = @{
    name = $repo
    description = 'Translate Trae / VS Code extension descriptions into bilingual Chinese and English.'
    homepage = "https://open-vsx.org/extension/$namespace/$($pkg.name)"
    private = $false
    has_issues = $true
  } | ConvertTo-Json
  Invoke-RestMethod -Uri 'https://api.github.com/user/repos' -Headers $headers -Method Post -Body $body -ContentType 'application/json' | Out-Null
  Write-Host "Repository created: $owner/$repo"
}

$remotes = git remote
if ($remotes -contains 'origin') {
  git remote remove origin | Out-Null
}
git remote add origin "https://github.com/$owner/$repo.git"
git branch -M main
$pushUrl = "https://x-access-token:$githubToken@github.com/$owner/$repo.git"
git push $pushUrl main 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'git push failed. Check the PAT repo scope.' }
git remote set-url origin "https://github.com/$owner/$repo.git"
Write-Host "Source pushed to https://github.com/$owner/$repo"

Write-Host '== GitHub release ==' -ForegroundColor Cyan
$release = $null
try {
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$owner/$repo/releases/tags/$tag" -Headers $headers -Method Get
  Write-Host "Release already exists: $tag"
} catch {
  $releaseBody = @{
    tag_name = $tag
    name = $tag
    body = 'First public release. See README for installation, configuration and customization.'
    draft = $false
    prerelease = $false
  } | ConvertTo-Json
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$owner/$repo/releases" -Headers $headers -Method Post -Body $releaseBody -ContentType 'application/json'
  Write-Host "Release created: $tag"
}

$assetUrl = "https://uploads.github.com/repos/$owner/$repo/releases/$($release.id)/assets?name=$($vsix.Name)"
curl.exe -s -X POST -H "Authorization: token $githubToken" -H "Content-Type: application/octet-stream" --data-binary "@$($vsix.Name)" $assetUrl 2>&1 | Out-Null
Write-Host ('Release asset uploaded: ' + $vsix.Name)

Write-Host '== Open VSX (optional) ==' -ForegroundColor Cyan
$answer = Read-Host 'Publish to Open VSX? (y/N)'
if ($answer -eq 'y' -or $answer -eq 'Y') {
  $ovsxToken = Read-Secret 'Open VSX token (input hidden)'
  if (-not $ovsxToken) { throw 'Open VSX token is required.' }

  $env:OVSX_PAT = $ovsxToken
  npx --yes ovsx create-namespace $namespace 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'Namespace may already exist, continuing.'
  }
  npx --yes ovsx publish $vsix.Name -p $ovsxToken
  if ($LASTEXITCODE -ne 0) { throw 'Open VSX publish failed.' }

  $env:OVSX_PAT = $null
  Remove-Variable ovsxToken -ErrorAction SilentlyContinue
} else {
  Write-Host 'Open VSX publish skipped.'
}

Remove-Variable githubToken -ErrorAction SilentlyContinue

Write-Host ''
Write-Host 'Done.' -ForegroundColor Green
Write-Host "GitHub:   https://github.com/$owner/$repo"
Write-Host "Release:  https://github.com/$owner/$repo/releases/tag/$tag"
Write-Host "Open VSX: https://open-vsx.org/extension/$namespace/$($pkg.name)"
