$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Instale o Node.js LTS antes de gerar o aplicativo.' }
$Stage = Join-Path $env:TEMP ('mutpdv-' + [guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $Stage | Out-Null
try {
  Copy-Item main.cjs, package.json, config.json -Destination $Stage
  $ElectronVersion = (npm view electron version).Trim()
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível consultar a versão do Electron.' }
  npx --yes @electron/packager $Stage MutPDV --platform=win32 --arch=x64 --electron-version=$ElectronVersion --out="$PSScriptRoot\release" --overwrite
  if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o aplicativo.' }
  Write-Host 'Pronto: release\MutPDV-win32-x64\MutPDV.exe'
  Write-Host 'Mantenha a pasta inteira junto ao executável. O site precisa estar publicado.'
} finally {
  Remove-Item -Recurse -Force $Stage
}
