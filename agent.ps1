# ProktorLab Agent - berjalan di komputer siswa (Windows 10/11, PowerShell 5.1).
# Menghubungi backend Google Apps Script lewat HTTPS secara berkala, menerima perintah dari daftar tetap
# (bukan perintah bebas), menjalankannya, lalu melaporkan hasilnya.
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Dir = $PSScriptRoot
$ConfigPath = Join-Path $Dir 'agent.json'
$LogPath = Join-Path $Dir 'agent.log'
$KioskProfile = Join-Path $Dir 'proktorlab-kiosk'     # profil browser khusus; dipakai juga untuk mengenali jendela terkunci

# Hanya satu agen per sesi pengguna
$mutex = New-Object System.Threading.Mutex($false, 'Local\ProktorLabAgent')
if (-not $mutex.WaitOne(0)) { exit }

function Write-Log([string]$m) {
    try {
        if ((Test-Path $LogPath) -and ((Get-Item $LogPath).Length -gt 200KB)) { Remove-Item $LogPath -Force }
        Add-Content -Path $LogPath -Value ("{0} {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $m)
    } catch {}
}

$cfg = Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
function Save-Config { $cfg | ConvertTo-Json | Set-Content -Path $ConfigPath -Encoding UTF8 }
function Set-Token($t) { $cfg | Add-Member -NotePropertyName token -NotePropertyValue $t -Force; Save-Config }

function Invoke-Api([hashtable]$body, [int]$timeout = 40) {
    if ($cfg.token) { $body['tok'] = $cfg.token }
    $json = $body | ConvertTo-Json -Compress -Depth 5
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    # Apps Script membalas lewat pengalihan (302); PowerShell mengikutinya otomatis.
    $r = Invoke-RestMethod -Method Post -Uri $cfg.api -Body $bytes -ContentType 'text/plain; charset=utf-8' -TimeoutSec $timeout
    if ($null -eq $r -or $r -isnot [System.Management.Automation.PSCustomObject] -or $null -eq $r.ok) {
        throw 'Balasan server tidak valid. Periksa alamat API dan akses Web App ("Anyone").'
    }
    if (-not $r.ok) {
        $ex = New-Object System.Exception([string]$r.error)
        $ex.Data['code'] = [int]$r.code
        throw $ex
    }
    return $r
}
function Get-ErrCode($err) { try { return $err.Exception.Data['code'] } catch { return $null } }

function Register-Agent {
    $r = Invoke-Api @{ a = 'enroll'; code = $cfg.code; name = $env:COMPUTERNAME; user = $env:USERNAME; group = $cfg.group } 30
    Set-Token $r.token
    Write-Log ("Terdaftar sebagai {0}" -f $r.name)
}

$script:IpAt = [datetime]::MinValue
$script:IpVal = ''
function Get-LocalIp {
    if (((Get-Date) - $script:IpAt).TotalMinutes -lt 10) { return $script:IpVal }
    $script:IpAt = Get-Date
    try {
        $a = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
            Where-Object { $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' } |
            ForEach-Object { $_.GetIPProperties().UnicastAddresses } |
            Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1
        if ($a) { $script:IpVal = $a.Address.ToString() }
    } catch {}
    return $script:IpVal
}

# ---------- browser & mode terkunci ----------
function Get-BrowserExe {
    $pf = $env:ProgramFiles; $pf86 = ${env:ProgramFiles(x86)}; $la = $env:LOCALAPPDATA
    $cands = @(
        @{ kind = 'chrome'; path = "$pf\Google\Chrome\Application\chrome.exe" },
        @{ kind = 'chrome'; path = "$pf86\Google\Chrome\Application\chrome.exe" },
        @{ kind = 'chrome'; path = "$la\Google\Chrome\Application\chrome.exe" },
        @{ kind = 'edge';   path = "$pf86\Microsoft\Edge\Application\msedge.exe" },
        @{ kind = 'edge';   path = "$pf\Microsoft\Edge\Application\msedge.exe" },
        @{ kind = 'brave';  path = "$pf\BraveSoftware\Brave-Browser\Application\brave.exe" },
        @{ kind = 'brave';  path = "$pf86\BraveSoftware\Brave-Browser\Application\brave.exe" },
        @{ kind = 'brave';  path = "$la\BraveSoftware\Brave-Browser\Application\brave.exe" }
    )
    foreach ($c in $cands) { if (Test-Path $c.path) { return $c } }
    return $null
}

function Get-KioskProcesses {
    $needle = $KioskProfile.ToLowerInvariant()
    Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='msedge.exe' OR Name='brave.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine.ToLowerInvariant().Contains($needle) }
}
function Test-Kiosk { try { return [bool](@(Get-KioskProcesses).Count) } catch { return $false } }

function Close-Kiosk {
    $procs = @(Get-KioskProcesses)
    foreach ($p in $procs) { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }
    return $procs.Count
}

# ---------- perintah (daftar tetap) ----------
$script:LockedUrl = $null
function Invoke-Cmd($c) {
    switch ($c.sid) {
        'tutup' {
            if ($c.params.mode -eq 'all') {
                $n = 0
                foreach ($name in 'chrome','msedge','brave','firefox','opera','vivaldi') {
                    $ps = @(Get-Process -Name $name -ErrorAction SilentlyContinue)
                    $n += $ps.Count
                    $ps | Stop-Process -Force -ErrorAction SilentlyContinue
                }
                if ($n -eq 0) { return 'Tidak ada browser yang terbuka.' }
                return "Semua browser ditutup ($n proses)."
            }
            $k = Close-Kiosk
            if ($k -eq 0) { return 'Tidak ada situs terkunci yang terbuka.' }
            $u = ''
            if ($script:LockedUrl) { $u = " ($($script:LockedUrl))" }
            $script:LockedUrl = $null
            return "Situs terkunci ditutup$u."
        }
        'buka' {
            $url = [string]$c.params.url
            if ($url -notmatch '^https?://[^\s"''<>`]{3,500}$') { throw 'Alamat situs tidak valid.' }
            $b = Get-BrowserExe
            if (-not $b) { throw 'Chrome, Edge, atau Brave tidak ditemukan di komputer ini.' }
            [void](Close-Kiosk)
            New-Item -ItemType Directory -Force -Path $KioskProfile | Out-Null
            $bargs = @("--user-data-dir=`"$KioskProfile`"", '--kiosk', '--no-first-run', '--no-default-browser-check', '--disable-pinch', '--overscroll-history-navigation=0')
            if ($b.kind -eq 'edge') { $bargs += '--edge-kiosk-type=fullscreen' }
            $bargs += "`"$url`""
            Start-Process -FilePath $b.path -ArgumentList $bargs
            $script:LockedUrl = $url
            return "Situs dibuka terkunci layar penuh ($url)."
        }
        'kunci' {
            Start-Process -FilePath 'rundll32.exe' -ArgumentList 'user32.dll,LockWorkStation'
            return 'Layar dikunci.'
        }
        'pesan' {
            # msg.exe adalah utilitas bawaan Windows untuk menampilkan pesan ke sesi pengguna.
            # Dipakai apa adanya (bukan lewat PowerShell tersembunyi+tersandi) supaya tidak menyerupai pola malware
            # dan tidak ditandai antivirus sebagai mencurigakan.
            $text = [string]$c.params.text
            $p = Start-Process -FilePath 'msg.exe' -ArgumentList $env:USERNAME, '/TIME:0', $text -WindowStyle Hidden -PassThru -Wait
            if ($p.ExitCode -ne 0) { throw "msg.exe gagal (kode $($p.ExitCode)). Siswa mungkin belum masuk sesi desktop." }
            return 'Pesan ditampilkan ke siswa.'
        }
        default { throw "Perintah tidak dikenal: $($c.sid)" }
    }
}

# Mulai ulang / matikan: dilaporkan DULU baru dijalankan, supaya setelah PC menyala perintah yang sama tidak diulang.
function Invoke-Power([string]$sid) {
    if ($sid -eq 'restart') { Start-Process -FilePath 'shutdown.exe' -ArgumentList '/r','/t','10','/c','"Dimulai ulang oleh proktor"' -WindowStyle Hidden }
    else { Start-Process -FilePath 'shutdown.exe' -ArgumentList '/s','/t','10','/c','"Dimatikan oleh proktor"' -WindowStyle Hidden }
}

function Send-Thumb {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
        $w = 280; $h = [int]($b.Height * $w / $b.Width)
        $th = New-Object System.Drawing.Bitmap $w, $h
        $g2 = [System.Drawing.Graphics]::FromImage($th)
        $g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBilinear
        $g2.DrawImage($bmp, 0, 0, $w, $h)
        $enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
        $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]40)
        $ms = New-Object System.IO.MemoryStream
        $th.Save($ms, $enc, $ep)
        $b64 = [Convert]::ToBase64String($ms.ToArray())
        $g2.Dispose(); $th.Dispose(); $ms.Dispose()
        if ($b64.Length -gt 85000) { throw 'Tangkapan layar terlalu besar.' }
        Invoke-Api @{ a = 'thumb'; data = $b64 } 30 | Out-Null
    } finally { $g.Dispose(); $bmp.Dispose() }   # layar terkunci -> CopyFromScreen gagal, ditangkap pemanggil
}

# ---------- loop utama ----------
$script:Done = @{}                                   # jobId -> hasil, agar perintah yang dikirim ulang tidak dijalankan dua kali
$script:Outbox = New-Object System.Collections.ArrayList   # laporan yang belum terkirim
function Add-Report([string]$jobId, [string]$state, [string]$note) {
    [void]$script:Outbox.Add(@{ jobId = $jobId; state = $state; note = $note })
}
function Send-Outbox {
    for ($i = $script:Outbox.Count - 1; $i -ge 0; $i--) {
        $o = $script:Outbox[$i]
        try {
            Invoke-Api @{ a = 'report'; jobId = $o.jobId; state = $o.state; note = $o.note } 30 | Out-Null
            $script:Outbox.RemoveAt($i)
        } catch {
            if ((Get-ErrCode $_) -eq 404) { $script:Outbox.RemoveAt($i) } else { throw }
        }
    }
}

$fail = 0
$next = 6
Write-Log "Agen mulai. API: $($cfg.api)"
while ($true) {
    try {
        if (-not $cfg.token) { Register-Agent }
        $r = Invoke-Api @{ a = 'poll'; user = $env:USERNAME; ip = (Get-LocalIp); locked = (Test-Kiosk) } 40
        $fail = 0
        $n = [int]$r.next
        if ($n -lt 3) { $n = 3 }
        if ($n -gt 60) { $n = 60 }
        $next = $n
        foreach ($c in @($r.commands)) {
            if (-not $c) { continue }
            $id = [string]$c.jobId
            if ($script:Done.ContainsKey($id)) { Add-Report $id $script:Done[$id].state $script:Done[$id].note; continue }
            if ($c.sid -eq 'restart' -or $c.sid -eq 'matikan') {
                $note = 'Komputer dimatikan dalam 10 detik.'
                if ($c.sid -eq 'restart') { $note = 'Komputer dimulai ulang dalam 10 detik.' }
                try {
                    Invoke-Api @{ a = 'report'; jobId = $id; state = 'Berhasil'; note = $note } 30 | Out-Null
                } catch {
                    Write-Log ("Laporan {0} gagal, perintah ditunda: {1}" -f $c.sid, $_.Exception.Message)
                    continue
                }
                $script:Done[$id] = @{ state = 'Berhasil'; note = $note }
                Write-Log ("{0}: {1}" -f $c.sid, $note)
                Invoke-Power $c.sid
                continue
            }
            try { $note = Invoke-Cmd $c; $state = 'Berhasil' }
            catch { $note = $_.Exception.Message; $state = 'Gagal' }
            Write-Log ("{0}: {1} - {2}" -f $c.sid, $state, $note)
            $script:Done[$id] = @{ state = $state; note = $note }
            if ($script:Done.Count -gt 100) { $script:Done.Clear() }
            Add-Report $id $state $note
        }
        Send-Outbox
        if ($r.thumb) { try { Send-Thumb } catch { Write-Log ("Tangkapan layar gagal: {0}" -f $_.Exception.Message) } }
    } catch {
        if ((Get-ErrCode $_) -eq 401) {
            Write-Log 'Token ditolak server, mendaftar ulang.'
            Set-Token $null
        } else {
            Write-Log ("Gagal menghubungi server: {0}" -f $_.Exception.Message)
        }
        $wait = 5 + 5 * $fail
        if ($wait -gt 60) { $wait = 60 }
        $fail++
        Start-Sleep -Seconds $wait
        continue
    }
    Start-Sleep -Seconds $next
}
