# Pemasang agen ProktorLab. Jalankan lewat perintah dari menu "Pasang Agen" di dasbor.
# Dijalankan sebagai Administrator: agen dipasang untuk semua pengguna di PC itu.
# Tanpa Administrator: hanya untuk pengguna yang sedang masuk.
param(
    [string]$Api = '',
    [string]$Code = '',
    [string]$Group = '',
    [string]$Source = ''
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if (-not $Api -or -not $Code -or -not $Source) { throw 'Jalankan perintah pemasangan dari menu Pasang Agen di dasbor.' }
if ($Api -notmatch '^https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec$') { throw 'Alamat API tidak valid.' }
if ($Source -notmatch '^https://[^\s'']+/agent\.ps1$') { throw 'Alamat berkas agen tidak valid.' }

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) { $dir = Join-Path $env:ProgramData 'ProktorLab' }
else          { $dir = Join-Path $env:LOCALAPPDATA 'ProktorLab' }
$taskName = 'ProktorLabAgent'

Write-Host "Memasang agen ProktorLab di $dir"
New-Item -ItemType Directory -Force -Path $dir | Out-Null

# hentikan agen lama bila ada (dari Scheduled Task atau, versi lama, dari Registry Run).
# Polanya mensyaratkan garis miring terbalik (path berkas asli, bukan alamat situs) dan tidak
# menyertakan proses ini sendiri, supaya instalasi ini tidak keliru mematikan dirinya sendiri
# hanya karena parameter -Source di baris perintahnya kebetulan memuat teks "agent.ps1".
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine -like '*\ProktorLab\agent.ps1*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'ProktorLabAgent' -ErrorAction SilentlyContinue
Remove-ItemProperty -Path 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'ProktorLabAgent' -ErrorAction SilentlyContinue

$agentFile = Join-Path $dir 'agent.ps1'
Invoke-WebRequest -UseBasicParsing -Uri $Source -OutFile $agentFile
# Berkas yang diunduh dari internet ditandai Windows (Zone.Identifier); lepas tanda itu di folder kita sendiri
# supaya tidak memicu peringatan SmartScreen saat dijalankan berulang kali sebagai agen latar belakang.
Unblock-File -Path $agentFile -ErrorAction SilentlyContinue
if (-not (Select-String -Path $agentFile -Pattern 'ProktorLab Agent' -Quiet)) { throw 'Berkas agen yang diunduh tidak sesuai. Periksa alamat situs dasbor.' }

$conf = [ordered]@{ api = $Api; code = $Code; group = $Group }
($conf | ConvertTo-Json) | Set-Content -Path (Join-Path $dir 'agent.json') -Encoding UTF8

# Scheduled Task yang berjalan saat pengguna masuk. Ini cara yang lazim dipakai perangkat lunak manajemen PC
# (berbeda dari kunci Registry Run + PowerShell tersembunyi, pola yang sering ditandai antivirus sebagai mencurigakan).
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $agentFile + '"')
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
if ($isAdmin) {
    $principal = New-ScheduledTaskPrincipal -GroupId 'BUILTIN\Users' -RunLevel Limited
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
} else {
    Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
}

try {
    $t = Invoke-RestMethod -Uri $Api -TimeoutSec 30
    if (-not $t.ok) { throw 'Balasan tidak dikenal' }
    Write-Host 'Server ProktorLab terjangkau.'
} catch {
    Write-Warning 'Server belum terjangkau dari komputer ini. Agen tetap dipasang dan akan mencoba terus. Periksa koneksi internet dan alamat API.'
}

Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $agentFile
Write-Host 'Selesai. Unit ini akan muncul di dasbor dalam setengah menit.'
