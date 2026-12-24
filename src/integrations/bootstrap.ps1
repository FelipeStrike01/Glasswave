$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$env:PSModulePath = (Join-Path $PSHOME 'Modules') + ';' + $env:PSModulePath
$destination = Join-Path $env:LOCALAPPDATA 'Glasswave\Spicetify'
$stage = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
try {
  New-Item -ItemType Directory -Path $stage | Out-Null
  $zip = Join-Path $stage 'cli.zip'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -UseBasicParsing -TimeoutSec 90 -Uri 'https://github.com/spicetify/cli/releases/download/v2.46.7/spicetify-2.46.7-windows-x64.zip' -OutFile $zip
  if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne 'c5a723d31eae529ba13f6922a7a027124238c7f3da7edd182a73eab03c447e9e') { throw 'Invalid package' }
  Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $stage 'cli')
  $cli = Get-ChildItem -LiteralPath (Join-Path $stage 'cli') -Filter 'spicetify.exe' -File -Recurse | Select-Object -First 1
  if (!$cli -or (Test-Path -LiteralPath $destination)) { throw 'Unexpected package or destination' }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
  Move-Item -LiteralPath $cli.Directory.FullName -Destination $destination
} finally {
  if ((Split-Path -Parent $stage) -eq $env:TEMP -and (Test-Path -LiteralPath $stage)) { Remove-Item -LiteralPath $stage -Recurse -Force }
}
