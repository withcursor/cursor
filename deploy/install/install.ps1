param([string]$Version='latest',[string]$Dir="$HOME\.flotilla",[switch]$DryRun)
if($env:FLOTILLA_TEST_ADMIN -eq '1'){Write-Error 'flotilla installer refuses to run as administrator';exit 1}
$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){Write-Error 'flotilla installer refuses to run as administrator';exit 1}
if(-not [System.IO.Path]::IsPathRooted($Dir)){Write-Error '--Dir must be absolute';exit 2}
if($DryRun -or $env:FLOTILLA_DRY_RUN -eq '1'){Write-Output "would install flotilla-runner $Version into $Dir";exit 0}
New-Item -ItemType Directory -Force $Dir|Out-Null
$archive=Join-Path $Dir 'flotilla-runner.zip'
$url=if($env:FLOTILLA_INSTALL_URL){$env:FLOTILLA_INSTALL_URL}else{"https://github.com/flotilla-ai/flotilla/releases/download/v$Version/flotilla-runner.zip"}
Invoke-WebRequest -Uri $url -OutFile $archive
Expand-Archive -Force $archive $Dir
Write-Output "install flotilla-runner $Version into $Dir"
