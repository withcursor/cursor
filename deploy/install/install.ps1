param([string]$Version='latest',[string]$Dir="$HOME\.flotilla",[switch]$DryRun)
if($env:FLOTILLA_TEST_ADMIN -eq '1'){Write-Error 'flotilla installer refuses to run as administrator';exit 1}
$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){Write-Error 'flotilla installer refuses to run as administrator';exit 1}
if(-not [System.IO.Path]::IsPathRooted($Dir)){Write-Error '--Dir must be absolute';exit 2}
if($DryRun -or $env:FLOTILLA_DRY_RUN -eq '1'){Write-Output "would install flotilla-runner $Version into $Dir";exit 0}
New-Item -ItemType Directory -Force $Dir|Out-Null
Write-Output "install flotilla-runner $Version into $Dir"
