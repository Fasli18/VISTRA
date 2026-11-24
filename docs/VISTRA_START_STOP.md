# Menyalakan dan mematikan VISTRA

Dari folder proyek VISTRA, cukup jalankan:

```sh
./start-vistra.sh
```

Untuk melihat kondisi:

```sh
./status-vistra.sh
```

Untuk selesai bekerja:

```sh
./stop-vistra.sh
```

Jika Terminal belum berada di folder proyek, jalankan sekali:

```sh
cd /Applications/XAMPP/xamppfiles/htdocs/VISTRA
```

SSD yang berisi `hermes_bridge.py` harus terpasang saat bridge perlu dinyalakan. Jangan menjalankan bridge, gateway atau tunnel manual lagi bersamaan dengan skrip ini.

Bridge yang sudah berjalan manual dapat dipakai kembali: skrip memeriksa identitas Python, path script, PID, dan binding localhost. Untuk perintah dengan path relatif, direktori kerja harus cocok, atau identitas PID/fingerprint harus sudah tercatat tepercaya jika macOS menyembunyikan direktori kerja. Proses yang tidak dapat diverifikasi tidak dimulai ulang dan tidak dihentikan.

Identitas proses selalu dibaca dengan locale C dan timezone Asia/Jakarta, terlepas dari pengaturan Terminal. Anda tidak perlu mengubah timezone atau menambah `TZ=...` saat menjalankan ketiga perintah. Startup menunggu sampai 15 detik jika file bridge pada SSD belum dapat diakses. SSD tetap harus terpasang.

Status `aktif (PID ...)` berarti proses teridentifikasi. Jika probe HTTP gagal, status menambahkan `HTTP belum terkonfirmasi`; bridge mungkin sedang sibuk karena server melayani satu permintaan pada satu waktu. `Port aktif; identitas/binding perlu diperiksa` berbeda dari proses mati dan memerlukan pemeriksaan manual. Pemeriksaan status memakai body kosong, tanpa panggilan Hermes atau email.

## Jika muncul URL Cloudflare baru

Jika DNS Mac belum mengenali hostname Quick Tunnel yang baru, validasi publik menggunakan DNS-over-HTTPS Cloudflare sebagai cadangan. Pemeriksaan sertifikat TLS dan hostname tetap aktif. Cadangan ini hanya untuk request pemeriksaan tanpa kredensial pada tiga jalur yang diizinkan; tidak mengubah DNS Mac atau konfigurasi hosting.

Skrip membaca URL langsung dari tunnel yang aktif. Bila URL berubah, file pembaruan disiapkan otomatis di folder privat, lalu Terminal meminta izin:

> Perbarui URL webhook hosting dengan backup/hash/rollback? Ketik SETUJU atau Enter untuk tunda:

- Ketik **SETUJU** untuk memperbarui hanya URL webhook pada hosting.
- Tekan **Enter** untuk menunda. Layanan lokal tetap berjalan; email dari hosting belum tersambung ke URL baru sampai pembaruan disetujui.

Tidak perlu mengedit URL, Client ID, Client Secret, workflow, atau kode PHP setiap hari. Tidak ada upload tanpa persetujuan tersebut. Saat input bukan Terminal interaktif, pembaruan selalu ditunda.

Jika tadi ditunda, jalankan:

```sh
python3 tools/vistra_services.py update-hosting
```

Perintah ini tetap meminta **SETUJU**. Backup aktual dibuat lebih dahulu melalui FTPS terenkripsi, hash diperiksa, dan konfigurasi URL lama dipulihkan jika penulisan/verifikasi gagal. API, konfigurasi DB/JWT, desain dan data tidak diganti oleh pembaruan URL.

## Apa yang dilakukan otomatis

- Start membuka Docker Desktop jika perlu, menjalankan **hanya** container `n8n` utama, lalu bridge, gateway, dan tunnel.
- Proses yang sudah hidup dan identitasnya cocok dipakai kembali. Pengulangan start tidak membuat proses kedua.
- Container cadangan dipertahankan dalam keadaan berhenti, restart policy `no`. Konfigurasi sebelumnya dicatat privat.
- Status memeriksa proses, port localhost, health, URL tunnel dan metadata keamanan execution; tidak mengirim email atau meminta AI membuat jawaban.
- Stop menutup tunnel, menunggu antrean/execution/Hermes selesai, lalu menghentikan gateway, bridge, n8n dan Docker Desktop. Jika container lain masih memakai Docker, Docker Desktop tetap berjalan.
- Saat ada pekerjaan yang belum selesai, shutdown menunggu sampai 150 detik. Jika masih sibuk atau statusnya tidak bisa dipastikan, layanan bawah tetap hidup; database dan antrean tidak dihapus. Jalankan status dan coba stop setelah pekerjaan selesai.
- Website hosting tetap online ketika stack lokal dimatikan. Otomatisasi email membutuhkan Mac dan stack lokal hidup. Akun yang terdaftar saat gateway/tunnel mati tetap tersimpan, tetapi backend saat ini belum mempunyai outbox untuk mencoba ulang notifikasi itu.

## Temuan keamanan yang perlu ditinjau sekali

Saat audit, workflow registrasi aktif memakai `saveDataSuccessExecution=all` dan `saveDataErrorExecution=all`. Ada **2 payload execution tersimpan di n8n secara total**. Payload dapat memuat alamat email dan header webhook. Pengendali ini hanya membaca metadata/jumlahnya; tidak membaca isinya dan tidak menghapus riwayat.

Usulan untuk workflow registrasi:

| Pengaturan | Nilai yang disarankan |
| --- | --- |
| Save successful executions | Do not save / `none` |
| Save failed executions | Do not save / `none` |
| Save manual executions | Off |
| Save execution progress | Off |

Workflow aktif tidak diubah dalam pengerjaan startup/shutdown ini. Snapshot metadata dan usulan ada di `secrets/lifecycle/n8n-execution-security-review.json`. Perubahan setting perlu dilakukan satu kali saat pemeliharaan yang disetujui, bukan setiap startup. Jangan menghapus execution lama sebelum bukti kuliah yang diperlukan disimpan secara aman dan pemilik menyetujui pembersihan.

Direktori `.n8n` juga diperiksa dari sisi izin akses lokal. Jangan mengubah ownership/permission bind data Docker tanpa memverifikasi user container terlebih dahulu. File lokal di `secrets/` diperketat menjadi privat; direktori ini diblokir oleh aturan Apache lokal. Tidak ada perubahan aturan Apache yang di-deploy ke hosting dalam pekerjaan ini.

## Apakah URL bisa permanen?

Cloudflare **Named Tunnel** menyediakan hostname tetap untuk aplikasi publik, tetapi memerlukan domain pada akun Cloudflare. Subdomain `vistra-bi.freehosting.dev` yang sekarang dipakai tidak otomatis memberi kendali atas zone DNS `freehosting.dev` di Cloudflare. Dengan kondisi saat ini, Quick Tunnel tetap menjadi opsi gratis tanpa membeli domain.

Jika kelak ada domain yang sudah dimiliki dan DNS-nya dikelola Cloudflare, mode `named` dapat disiapkan melalui konfigurasi lokal yang dibatasi ke gateway. Tidak ada pembelian, akun baru, migrasi DNS, atau named tunnel yang dibuat sekarang. Hostname permanen menghilangkan kebutuhan memperbarui URL setiap restart; Mac tetap harus hidup.

Rujukan: [Quick Tunnel dan URL sementara](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), [syarat domain Cloudflare untuk aplikasi publik](https://developers.cloudflare.com/tunnel/get-started/), [pengaturan execution n8n](https://docs.n8n.io/hosting/configuration/environment-variables/executions/).

## Simulasi dan lokasi file

Untuk melihat rencana tanpa memulai/menghentikan apa pun:

```sh
./start-vistra.sh --dry-run
./stop-vistra.sh --dry-run
```

Konfigurasi siap pakai di komputer ini: `secrets/lifecycle/config.json`. Template untuk komputer lain: `deployment/vistra-services.example.json`. Log privat: `secrets/lifecycle/logs/`. PID dan fingerprint proses: `secrets/lifecycle/state.json`. Kandidat URL: `secrets/lifecycle/hosting-update.json` dan `connection-candidate.json`. Backup URL harian: `secrets/lifecycle/hosting-backups/`.

Folder `secrets/`, log, backup dan credential tidak masuk Git atau paket deployment. Tidak ada database, container, workflow, konfigurasi hosting lama, atau execution yang dihapus. Perintah ini tidak melakukan push GitHub atau deployment kode aplikasi.
