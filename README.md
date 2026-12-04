# ProktorLab

Dasbor proktor lab komputer: pantau unit, kirim perintah (buka situs terkunci layar penuh, tutup browser, kunci layar, kirim pesan, mulai ulang, matikan), dan kelola grup unit.

| Bagian | Tempat | Isi |
|---|---|---|
| Dasbor | GitHub Pages | `index.html`, `app.js`, `app.css`, `config.js` |
| Backend | Google Apps Script | `apps-script/Code.gs` |
| Database | Google Sheets | dibuat otomatis oleh backend |
| Agen | Komputer siswa (Windows 10/11) | `agent/agent.ps1`, `install.ps1`, `uninstall.ps1` |

Alurnya: dasbor dan agen sama-sama memanggil Web App Apps Script lewat HTTPS. Agen menanyakan perintah baru secara berkala (polling), jadi komputer siswa tidak perlu membuka port apa pun. Komputer siswa dan komputer proktor harus punya internet.

## 1. Backend (Google Sheets + Apps Script)

1. Buat **Google Sheet** baru, beri nama bebas (misalnya "ProktorLab Data").
2. Menu **Extensions > Apps Script**. Hapus isi `Code.gs` bawaan, lalu tempel seluruh isi `apps-script/Code.gs` dari repo ini. Simpan.
3. Buka **Project Settings** (ikon roda gigi) > **Script properties** > **Add script property**:
   - Property: `ADMIN_PASSWORD`
   - Value: kata sandi dasbor pilihan Anda (kata sandi ini yang dipakai untuk masuk).
4. Kembali ke editor, pilih fungsi **`setup`** di bar atas, klik **Run**, lalu beri izin (Review permissions > pilih akun > Advanced > Go to ... > Allow). Sheet `Config`, `Groups`, `Endpoints`, `Jobs`, `Targets` akan terbuat.
5. **Deploy > New deployment** > ikon roda gigi > **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Klik **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).

Mengubah `Code.gs` di kemudian hari: simpan, lalu **Deploy > Manage deployments > pensil > Version: New version > Deploy**. Alamat `/exec` tetap sama.

Akun sekolah (Google Workspace) kadang melarang akses "Anyone" pada Web App. Bila opsinya tidak muncul, minta admin domain mengizinkannya, atau pakai akun Google pribadi.

## 2. Dasbor (GitHub Pages)

1. Buat repo GitHub baru (boleh publik atau privat sesuai paket Pages Anda), lalu unggah isi folder ini ke cabang `main`.
2. **Settings > Pages > Build and deployment > Deploy from a branch > main / (root)**.
3. Tunggu beberapa menit sampai alamat `https://NAMA.github.io/NAMA-REPO/` aktif.
4. Opsional: isi alamat Web App di `config.js` (`api: 'https://script.google.com/macros/s/.../exec'`) supaya semua perangkat langsung memakainya. Bila dikosongkan, dasbor menanyakannya saat masuk pertama kali dan menyimpannya di browser itu.
5. Buka alamat Pages, masukkan alamat API (bila diminta) dan kata sandi.

## 3. Tambah unit dan grup

- Di dasbor: **Pasang Agen** (atau **+ Tambah unit** di sidebar). Pilih grup tujuan atau biarkan "Endpoint Baru".
- Di komputer siswa, buka Command Prompt atau PowerShell, sebaiknya **Run as administrator**, tempel perintah yang tampil, Enter. Unit muncul di dasbor dalam setengah menit dan aktif lagi otomatis setiap PC dinyalakan.
- **+ Grup baru** di sidebar membuat grup kapan saja. Di halaman Endpoint, pilih unit (kotak centang) lalu **Pindahkan ke grup...**, atau klik **Ubah** untuk ganti nama dan grup satu unit. Grup bisa diganti namanya atau dihapus; unit di grup yang dihapus kembali ke **Endpoint Baru**.
- Perintah bisa ditujukan ke semua unit, satu grup, Endpoint Baru, atau unit pilihan.

## Cara kerja dan batasan

- **Kecepatan.** Saat dasbor terbuka, agen menanyakan perintah tiap 6 detik; saat tidak ada dasbor terbuka, tiap 30 detik. Jadi perintah tiba 0 sampai 6 detik setelah dikirim, dan butuh sampai 30 detik bila dasbor baru dibuka. Status online unit bisa terlambat hingga sekitar 1 menit.
- **Perintah untuk unit yang mati** dijalankan begitu unit online, selama belum lewat batas waktu (default 30 menit, ubah di Pengaturan). Setelah itu ditandai Kedaluwarsa dan tidak dijalankan.
- **Kuota Google.** Apps Script punya kuota harian dan pembatasan kecepatan yang berbeda untuk akun gratis dan Workspace. Dengan 32 unit, dasbor terbuka berarti sekitar 5 panggilan per detik. Coba dengan seluruh unit sebelum hari ujian. Bila muncul galat "terlalu sering dipanggil", naikkan `FAST_IV` dan `IDLE_IV` di bagian atas `Code.gs`, lalu deploy versi baru.
- **Keluar sendiri.** Sesi dasbor disimpan di cache Google selama maksimal 6 jam dan bisa hilang lebih cepat; dasbor otomatis kembali ke layar masuk.
- **Mengganti kata sandi:** ubah `ADMIN_PASSWORD` di Script properties, lalu masuk lagi.
- `#Buka Situs` membuka Chrome, Edge, atau Brave dalam mode kiosk layar penuh dengan profil terpisah. `#Tutup Browser` hanya menutup jendela kiosk itu, atau semua browser bila dipilih.
- Agen berjalan sebagai akun pengguna Windows. Siswa dengan hak administrator bisa menghentikan atau mencopotnya, jadi pakai akun siswa standar.

## Keamanan

- Alamat Web App bersifat publik, tetapi semua aksi dasbor butuh token sesi hasil login, dan percobaan kata sandi dibatasi (8 kali per menit).
- Agen mendaftar dengan **kode lab** (lihat di Pasang Agen), lalu memakai token sendiri. Ganti kode lab bila bocor; agen yang sudah terpasang tetap jalan.
- Agen hanya menjalankan perintah dari daftar tetap di `Pustaka Skrip`, bukan perintah bebas. Alamat situs divalidasi dan nama unit/grup dibersihkan di server.
- Jangan bagikan Google Sheet datanya: di dalamnya ada hash token agen dan riwayat perintah.
- Kata sandi tidak ada di kode maupun di Sheet; hanya di Script properties.

## Mencopot

Di komputer siswa jalankan `agent/uninstall.ps1`, lalu hapus unitnya dari dasbor (kalau tidak, ia mendaftar lagi bila agennya jalan).

## Bila Windows Defender atau antivirus menandai agen sebagai virus

Ini **false positive** (salah tandai), bukan virus sungguhan: antivirus memakai heuristik pola perilaku, dan skrip yang mengunduh lalu menjalankan PowerShell di latar belakang terus-menerus memang mirip pola yang dipakai malware, walau isinya cuma perintah tetap seperti membuka situs atau mengunci layar. Versi agen di repo ini sudah dirancang mengurangi pola yang paling sering ditandai (tanpa PowerShell tersembunyi+tersandi untuk pesan, dan autostart lewat Scheduled Task, bukan kunci Registry Run), tapi beberapa antivirus tetap bisa menandainya karena polanya (unduh skrip dari internet + jalan terus di latar belakang) memang umum dipakai agen manajemen PC apa pun.

Yang bisa dilakukan, karena ini komputer sekolah yang Anda kelola sendiri:

1. **Periksa dulu apakah ini benar false positive.** Cek nama deteksinya di riwayat Windows Security (Virus & threat protection > Protection history). Nama seperti `Trojan:PowerShell/...` atau `Behavior:Win32/...` lazim untuk false positive pada skrip admin. Kalau ragu, unggah berkas `agent.ps1` ke [VirusTotal](https://www.virustotal.com) untuk cek dari puluhan mesin sekaligus.
2. **Tambahkan pengecualian (exclusion)** di folder agen pada tiap PC, atau lewat Group Policy kalau lab Anda punya domain. Di PowerShell sebagai Administrator:
   ```
   Add-MpPreference -ExclusionPath "$env:ProgramData\ProktorLab"
   ```
   (atau `$env:LOCALAPPDATA\ProktorLab` bila dipasang tanpa hak admin). Ini cara standar menjalankan software manajemen PC internal yang tidak punya sertifikat tanda tangan kode komersial.
3. **Laporkan sebagai false positive ke Microsoft** lewat [https://www.microsoft.com/en-us/wdsi/filesubmission](https://www.microsoft.com/en-us/wdsi/filesubmission) agar Defender berhenti menandainya di semua PC lab, bukan cuma yang dikecualikan manual.
4. Kalau antivirus lain (bukan Defender) yang menandai, cari menu serupa (biasanya disebut "exclusion", "whitelist", atau "allowed list") di aplikasi itu.

## Jika #Buka Situs gagal membuka Chrome/Edge

Periksa `agent.log` di folder pemasangan (`%ProgramData%\ProktorLab\agent.log` atau `%LocalAppData%\ProktorLab\agent.log`) — tiap percobaan dicatat di sana dengan pesan galatnya. Penyebab yang paling umum:

- **Browser sempat dikarantina antivirus** sebelum pengecualian di atas dipasang, sehingga `chrome.exe`/`msedge.exe` tidak ada lagi di lokasi biasa saat agen mencarinya. Pulihkan dari karantina atau pasang ulang browsernya.
- **Profil kiosk (`proktorlab-kiosk`) rusak** dari percobaan sebelumnya yang terhenti separuh jalan. Hapus folder itu di dalam folder pemasangan agen, lalu coba lagi.
- **Edge memblokir argumen kiosk tertentu** pada sebagian versi. Kalau Edge yang bermasalah dan Chrome tersedia, perintah akan tetap mencoba Chrome dulu bila path-nya ada; kalau hanya Edge yang terpasang, kirim isi `agent.log` saat itu supaya argumennya bisa disesuaikan.

Kirim baris terakhir `agent.log` pada PC yang bermasalah (boleh disensor nama file/alamat situsnya) kalau ingin dibantu lebih spesifik.

## Pengujian

Folder `tests/` berisi pengujian otomatis dengan tiruan layanan Google. Butuh Node.js:

```
node tests/gas-test.js     # backend Code.gs
node tests/dash-e2e.js     # dasbor terhadap backend
```

Agen PowerShell tidak ikut diuji otomatis karena butuh Windows.
