# Rollout Tahap 1 ke hosting VISTRA yang sudah ada

Tanggal: 25 November 2026 (Asia/Jakarta). Website tetap `https://vistra-bi.freehosting.dev`, repository tetap `Fasli18/VISTRA`, database hosting tetap `if0_43420750_vistra_db`. Tidak ada website, hosting, database produksi, atau repository baru.

## Status persetujuan dan pelaksanaan

- Pengguna menyetujui tunnel HTTPS sementara khusus gateway dan Publish workflow registrasi.
- Workflow **VISTRA - 1. Register (Hermes + Gmail)** sudah Published/active, tiga node, tanpa pinned data. Workflow lama tetap dipertahankan.
- Cloudflare Quick Tunnel aktif ke `http://127.0.0.1:8790`. Dashboard 5678 dan Hermes 8787 tetap bind loopback.
- Deployment hosting dan push GitHub belum dilakukan; persetujuan deployment diminta setelah backup dan pengujian rollback selesai.

Alamat teknis tunnel saat persiapan: `https://lib-guidelines-privacy-ending.trycloudflare.com/webhook/vistra-register`. Ini bukan pengganti domain website. Quick Tunnel gratis tidak membutuhkan domain tambahan; URL berubah saat tunnel dibuat ulang dan tidak memiliki jaminan uptime. Mac, Docker, bridge, gateway dan tunnel perlu berjalan untuk pengiriman email. Rujukan: [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## Kompatibilitas dan backup aktual

Panel akun yang sudah login menunjukkan PHP website 8.3, cURL Enabled, dan `.htaccess`/mod_rewrite Enabled. Konfigurasi produksi menggunakan `APP_ENV=production` dan `APP_DEBUG=false`. Database yang sama sudah berisi 12 tabel InnoDB; versi server pada ekspor adalah MariaDB 11.4.14. Angka PHP 7.2.22 pada header dump adalah runtime phpMyAdmin, bukan runtime website yang ditampilkan panel.

Backup dibaca dari hosting melalui explicit FTPS dengan sertifikat terverifikasi dan kanal data terenkripsi. Server tidak mendukung EPSV melalui koneksi IPv6; penggunaan IPv4/PASV berhasil, tanpa menonaktifkan TLS. Backup lengkap meliputi 22 file runtime yang sudah ada serta config PHP privat. Hash seluruh file backup diverifikasi. Seluruh 22 file runtime identik dengan HEAD GitHub sebelum integrasi (`6294112c1ae88522f5ea6c75f6789a7bedb3e858`).

Database diekspor melalui phpMyAdmin ke ZIP struktur+data, arsip lolos pemeriksaan CRC, dan SQL berisi 12 tabel. Backup dipulihkan pada instance MariaDB lokal terisolasi tanpa TCP, lalu 21 pemeriksaan API registrasi dengan `api.php` dan `db.php` asli lulus. Instance uji dihentikan setelah selesai. Tidak ada SQL impor, migrasi atau data uji yang ditulis ke database hosting.

Semua backup dan kredensial berada di `secrets/` yang diabaikan Git, dengan file privat. Manifest lengkap ada bersama backup; tidak memuat nilai credential dalam laporan publik. `docs/evidence/register-hosting-predeploy.json` mencatat metadata yang aman.

## Perubahan deployment yang disiapkan

Tiga file tujuan:

1. `backend/php/register_webhook.php` — helper tervalidasi dan HTTP POST bertanda tangan sesudah commit.
2. `backend/php/register_webhook.local.php` — konfigurasi privat terpisah, berisi feature toggle, URL HTTPS dan inbound secret. Diabaikan Git, disimpan dalam direktori yang diblokir HTTP. Konstanta lama pada config.php tetap diprioritaskan bila sudah tersedia; audit hosting menunjukkan konstanta integrasi baru belum ada.
3. `backend/api.php` — memanggil helper hanya sesudah commit owner, disertai validasi panjang field.

Desain, HTML, CSS, JS, query evaluasi, config DB/JWT dan data lama tidak diubah oleh rencana deployment ini. Konfigurasi webhook prediksi tetap terpisah. Tidak ada migrasi schema baru.

## Tahapan setelah persetujuan deployment

Tool `tools/manage_register_host.py` mempunyai default persiapan lokal; setiap mutasi hosting memerlukan argumen `--approved`, yang hanya dipakai setelah izin pengguna.

1. Unggah pemeriksa read-only yang bernama acak dan kedaluwarsa. Pemeriksa hanya menampilkan versi/boolean kompatibilitas, membaca metadata dalam transaksi READ ONLY, dan melakukan POST tanpa autentikasi ke gateway untuk membuktikan HTTPS keluar berfungsi (hasil yang diharapkan 401). Tidak mengirim AI/email, tidak menerima SQL atau URL dari input pengguna, tidak menampilkan credential atau baris data pengguna.
2. Buka pemeriksa melalui browser agar mekanisme browser hosting berjalan normal. Simpan hasil yang terlihat sebagai bukti privat, dengan ID probe yang cocok. Bila belum ready, deployment backend ditolak.
3. Verifikasi API dan config hosting masih sama dengan backup. Unggah helper, settings disabled, kemudian API. File dipentaskan dalam direktori PHP privat dan diganti lewat rename; setiap upload diperiksa hash-nya.
4. Verifikasi halaman website tetap berjalan; aktifkan settings webhook setelah source tervalidasi. Gateway produksi memakai antrean terpisah dari uji lokal sehingga kuota/dedup uji tidak menghalangi akun hosting.
5. Hapus hanya pemeriksa sementara yang dibuat tool setelah hash-nya cocok. Tidak menghapus file aplikasi lama.
6. Pengguna mendaftarkan owner baru dari website dengan Gmail miliknya. Verifikasi akun/UMKM tersimpan, event gateway, sesi Hermes, dan inbox. Pengguna sendiri mengisi password akun baru; password tidak masuk webhook atau AI.

## Rollback

Backup API aktual siap dipulihkan melalui FTPS, lalu settings email dinonaktifkan. Jika deployment parsial gagal, tool mencoba memulihkan API lama otomatis. Konfigurasi DB/JWT diperiksa tetap cocok dengan hash awal. Helper baru dapat tetap berada dalam direktori privat tanpa dipanggil oleh API lama.

Rollback tidak mengimpor ulang database sehingga akun baru dan hasil evaluasi yang muncul setelah backup tetap dipertahankan. Dump database merupakan cadangan darurat; pemulihan database penuh memerlukan keputusan terpisah. Hentikan tunnel bila rollout dibatalkan; jangan memulai container n8n cadangan bersama container aktif karena memakai bind data yang sama.

## Pengujian sebelum mutasi hosting

- Backup aktual: 22 runtime + config privat; hash cocok, TLS terverifikasi.
- Pemulihan backup SQL dan registrasi MariaDB: 21 pemeriksaan lulus.
- API/gateway/private settings: 8 metode pengujian lulus.
- Deployment/rollback offline: 6 metode pengujian lulus, termasuk baseline berubah ditolak, persetujuan wajib, kegagalan parsial memulihkan API, config DB/JWT dipertahankan, dan cleanup menolak file probe yang berubah.
- Tunnel publik: webhook tanpa auth 401; `/`, REST credentials, OAuth callback, Hermes, dan webhook-test semuanya 404. Tidak ada email dari pemeriksaan ini.

Integrasi saat gateway/tunnel mati masih bersifat best effort: akun tetap tersimpan, namun backend belum mempunyai outbox persisten untuk memulihkan notifikasi yang gagal dikirim. Antrean persisten gateway berlaku setelah event berhasil diterima.
