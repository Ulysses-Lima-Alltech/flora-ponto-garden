# Gera o Android App Bundle (AAB) assinado do Flora Mobile para a Google Play.
# Uso (na raiz do projeto):
#   .\scripts\build-play-aab.ps1 -VersionCode 3 -VersionName 1.0.2
# Requisitos: android/keystore.properties preenchido (veja docs/play-store.md)
# e .env.mobile/.env.local com a URL HTTPS da API de producao.
param(
  [Parameter(Mandatory = $true)][int]$VersionCode,
  [Parameter(Mandatory = $true)][string]$VersionName
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path 'android/keystore.properties') -and -not $env:FLORA_UPLOAD_STORE_FILE) {
  throw 'android/keystore.properties nao encontrado. Copie android/keystore.properties.example e preencha (docs/play-store.md).'
}
if (git status --porcelain --untracked-files=no) {
  Write-Warning 'Ha alteracoes nao commitadas. O bundle vai registrar o commit atual (HEAD), sem essas alteracoes no carimbo.'
}

npm run build:mobile
if ($LASTEXITCODE -ne 0) { throw 'Falha no build web mobile.' }
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'Falha no cap sync.' }

Push-Location android
try {
  .\gradlew.bat bundleMobileRelease "-PfloraVersionCode=$VersionCode" "-PfloraVersionName=$VersionName"
  if ($LASTEXITCODE -ne 0) { throw 'Falha no Gradle bundleMobileRelease.' }
} finally { Pop-Location }

$aab = 'android/app/build/outputs/bundle/mobileRelease/app-mobile-release.aab'
if (-not (Test-Path $aab)) { throw "AAB nao encontrado em $aab" }
$out = "Flora-Mobile-$VersionName-$VersionCode.aab"
Copy-Item $aab $out -Force
Write-Host "AAB pronto: $out (envie na Play Console > Teste > Teste fechado > Criar versao)"
