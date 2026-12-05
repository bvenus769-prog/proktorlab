# Mencopot agen ProktorLab dari komputer ini. Jalankan sebagai Administrator bila agen dipasang untuk semua pengguna.
$ErrorActionPreference = 'SilentlyContinue'
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and $_.CommandLine -like '*\ProktorLab\agent.ps1*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Unregister-ScheduledTask -TaskName 'ProktorLabAgent' -Confirm:$false
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'ProktorLabAgent'
Remove-ItemProperty -Path 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'ProktorLabAgent'
Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA 'ProktorLab')
Remove-Item -Recurse -Force (Join-Path $env:ProgramData 'ProktorLab')
Write-Host 'Agen ProktorLab sudah dicopot. Hapus unit ini juga dari dasbor bila perlu.'
