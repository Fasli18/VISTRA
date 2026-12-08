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

## Sinkronisasi URL webhook hosting

Quick Tunnel memberikan hostname baru saat proses tunnel dimulai kembali. Pada instalasi ini, `auto_update_hosting` di konfigurasi lifecycle privat diaktifkan. `./start-vistra.sh` membaca URL dari tunnel aktif dan otomatis menyinkronkan URL registrasi dan undangan hosting ketika berubah. Evaluasi hosting mengikuti URL gateway registrasi. Gateway dan konfigurasi Tahap 4 tetap di localhost.

Validasi publik, termasuk pemeriksaan webhook bertanda tangan, memakai DNS-over-HTTPS Cloudflare sebagai cadangan saat DNS Mac atau edge belum siap. Hostname dan sertifikat TLS tetap diverifikasi. Pemeriksaan bertanda tangan mengirim JSON kosong sebelum dan sesudah perubahan. Gateway mengembalikan HTTP 422 sebelum membuat antrean atau menjalankan workflow. Skrip mencadangkan pengaturan hosting melalui FTPS dan memulihkan bagian yang sudah ditulis bila verifikasi gagal.

Pada instalasi dengan `auto_update_hosting` bernilai `false`, start interaktif tetap meminta **SETUJU**. Opsi `./start-vistra.sh --no-hosting-prompt` menjalankan stack dan menunda penulisan ke hosting. Untuk menerapkan pembaruan yang ditunda secara interaktif, jalankan:

```sh
python3 tools/vistra_services.py update-hosting
```

Perintah ini meminta **SETUJU** sebelum menulis URL.

## Apa yang dilakukan otomatis

Untuk tugas kuliah, arahkan `local_gateway_config` ke konfigurasi privat
`secrets/local-automation/register-gateway.json` untuk menjalankan gateway
localhost pada `127.0.0.1:8791` dengan antrean terpisah. Gateway Cloudflare menggunakan
port `8790`. Tahap 1–2 lokal memakai daftar penerima yang tersimpan pada
konfigurasi privat. Tahap 3 memverifikasi undangan terhadap MySQL localhost.
Tahap 4 membaca XAMPP setiap tanggal 1 pukul 08.00 WIB dan mencadangkan satu
pengiriman per Owner per bulan. Permintaan manual hanya memakai mode preview.

- Start membuka Docker Desktop jika perlu, menjalankan **hanya** container `n8n` utama, lalu bridge, gateway, dan tunnel.
- Proses yang sudah hidup dan identitasnya cocok dipakai kembali. Pengulangan start tidak membuat proses kedua.
- Container cadangan dipertahankan dalam keadaan berhenti, restart policy `no`. Konfigurasi sebelumnya dicatat privat.
- Status memeriksa proses, port localhost, health, URL tunnel dan metadata keamanan execution; tidak mengirim email atau meminta AI membuat jawaban.
- Stop menutup tunnel, menunggu antrean/execution/Hermes selesai, lalu menghentikan gateway, bridge, n8n dan Docker Desktop. Jika container lain masih memakai Docker, Docker Desktop tetap berjalan.
- Saat ada pekerjaan yang belum selesai, shutdown menunggu sampai 150 detik. Jika masih sibuk atau statusnya tidak bisa dipastikan, layanan bawah tetap hidup; database dan antrean tidak dihapus. Jalankan status dan coba stop setelah pekerjaan selesai.
- Website hosting tetap online ketika stack lokal dimatikan. Otomatisasi email membutuhkan Mac dan stack lokal hidup. Akun yang terdaftar saat gateway/tunnel mati tetap tersimpan, tetapi backend saat ini belum mempunyai outbox untuk mencoba ulang notifikasi itu.

## Pengaturan penyimpanan execution n8n

Pengaturan di bawah tersimpan per workflow untuk empat workflow aktif VISTRA dalam database n8n yang terpasang sebagai bind mount. Status memeriksa pengaturan tersebut dan menampilkan jumlah riwayat yang sudah ada secara terpisah.

| Pengaturan | Nilai |
| --- | --- |
| Save successful executions | Do not save / `none` |
| Save failed executions | Do not save / `none` |
| Save manual executions | Off |
| Save execution progress | Off |

Skrip startup memakai kembali database yang sama dan membaca pengaturan tersimpan. Perubahan ini berlaku untuk execution baru. Riwayat execution yang sudah ada tetap disimpan.

## Apakah URL bisa permanen?

Cloudflare **Named Tunnel** menyediakan hostname tetap untuk aplikasi publik, tetapi memerlukan domain pada akun Cloudflare. Subdomain `vistra-bi.freehosting.dev` yang sekarang dipakai tidak otomatis memberi kendali atas zone DNS `freehosting.dev` di Cloudflare. Dengan kondisi saat ini, Quick Tunnel tetap menjadi opsi gratis tanpa membeli domain.

Jika kelak ada domain yang sudah dimiliki dan DNS-nya dikelola Cloudflare, mode `named` dapat disiapkan melalui konfigurasi lokal. Dengan Quick Tunnel, startup menyinkronkan hostname baru setiap kali diperlukan. Otomatisasi hosting membutuhkan Mac dan stack lokal tetap hidup.

Rujukan: [Quick Tunnel dan URL sementara](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), [syarat domain Cloudflare untuk aplikasi publik](https://developers.cloudflare.com/tunnel/get-started/), [pengaturan execution n8n](https://docs.n8n.io/hosting/configuration/environment-variables/executions/).

## Simulasi dan lokasi file

Untuk melihat rencana tanpa memulai/menghentikan apa pun:

```sh
./start-vistra.sh --dry-run
./stop-vistra.sh --dry-run
```

Konfigurasi siap pakai di komputer ini: `secrets/lifecycle/config.json`. Template untuk komputer lain: `deployment/vistra-services.example.json`. Log privat: `secrets/lifecycle/logs/`. PID dan fingerprint proses: `secrets/lifecycle/state.json`. Kandidat URL: `secrets/lifecycle/hosting-update.json`. Backup konfigurasi webhook: `secrets/lifecycle/hosting-backups/`.

Folder `secrets/`, log, backup dan credential tidak masuk Git atau paket deployment. Tidak ada database, container, workflow, konfigurasi hosting lama, atau execution yang dihapus. Perintah ini tidak melakukan push GitHub atau deployment kode aplikasi.
