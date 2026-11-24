# Penyelesaian lokal Tahap 1 VISTRA

Tanggal: 25 November 2026, Asia/Jakarta. Dokumen ini mencatat hasil fase lokal. Perkembangan setelah izin tunnel/Publish, backup aktual hosting, dan status deployment terbaru dicatat pada `docs/VISTRA_ONLINE_ROLLOUT.md`. Registrasi website online belum dinyatakan berhasil sebelum uji inbox tersedia.

## SUBURB dan branding

SUBURB adalah nama UMKM percobaan yang dipilih pengguna, bukan nama aplikasi atau proyek pengirim. Subject email adalah **Selamat Datang di VISTRA, SUBURB!**. Isi menyapa tim SUBURB, menyebut layanan VISTRA, dan ditutup Tim VISTRA. Prompt dan subject template workflow memakai VISTRA. Tidak ada string SUBURB atau KoyoUMKM yang di-hardcode dalam workflow portable, generator workflow, atau helper webhook backend. Tidak memakai database atau credential aplikasi SUBURB lain.

Source lama dan modul mempunyai label warisan KoyoUMKM/NexaUMKM pada komentar atau contoh; hal itu tidak menentukan merek email. Konfigurasi lokal aplikasi mengarah ke `vistra_db`, workflow baru bernama VISTRA, credential baru khusus VISTRA, dan OAuth project DIP RAJU yang ditentukan pengguna.

## Bukti AI nyata dan tiga node

| Node | Hasil aktual | Durasi |
| --- | --- | --- |
| Webhook Register | Success, satu item owner; HTTP 202 | 1 ms |
| Hermes Susun Sambutan | Success, HTTP Request ke `http://host.docker.internal:8787/ask`, JSON reply | 6,067 detik |
| Kirim Email Sambutan | Success; Gmail ID `1a20ebc935086cf1`, label SENT, inbox dikonfirmasi pengguna | 1,467 detik |

Eksekusi email yang sama diperiksa ulang di browser, tanpa mengirim ulang email. Sesi Hermes tersimpan sebagai oneshot dengan model `nous/welcome`, satu API call dan nol tool call. Transcript user berisi prompt VISTRA dan data `{nama_umkm: SUBURB, sektor: Kuliner}`; transcript assistant sama dengan reply yang menjadi body Gmail. Fingerprint reply disimpan pada bukti JSON. Bridge yang aktif menggunakan `subprocess.run` ke CLI Hermes, bukan mock atau template statis. Pinned data pada workflow kosong. Probe setelah perubahan jaringan juga menghasilkan HTTP 200 dari bridge nyata, dengan kode audit baru; probe tidak mengirim email.

Payload webhook tidak membawa password/hash/JWT/omzet/lokasi. Prompt Hermes tidak membawa email penerima. Instruksi struktur email merupakan prompt, sedangkan teks sambutan dihasilkan AI. Tiga paragraf hasil aktual tersedia pada laporan pengujian.

## MySQL asli dan pengujian aman

Setelah pengguna menyalakan MySQL lokal, `vistra_db` asli diperiksa dalam transaksi **READ ONLY**. Audit hanya membaca information_schema; tidak ada migrasi, data pengguna yang diekspor, atau INSERT/UPDATE/DELETE pada sumber.

Lima tabel relevan: `users`, `umkms`, `evaluation_periods`, `invitation_codes`, `invitation_uses`. Semua InnoDB dan utf8mb4_unicode_ci. Metadata 45 kolom, 21 indeks (32 entri kolom indeks), dan 8 foreign key cocok dengan database uji. Hash metadata kedua sisi sama: `6ddc6192e20d89090266baaa25a8bfb7b747177bbb0442fc2d51f178aa28c2cc`. Fingerprint ini mencakup tabel, kolom, indeks, dan foreign key yang dipilih auditor; bukan dump seluruh database.

Uji penulisan memakai instance MariaDB 10.4.28 yang baru dan terisolasi, binary XAMPP yang sudah terpasang, datadir sementara privat, tanpa TCP (`--skip-networking`). File `backend/api.php` dan `backend/php/db.php` digunakan tanpa adapter SQLite atau perubahan SQL. PHP XAMPP 8.2.4 memakai socket uji melalui opsi `pdo_mysql.default_socket`, bukan mengganti config aplikasi asli.

**21 pemeriksaan lulus**, termasuk transaksi owner, relasi UMKM/periode, verifikasi password hash, duplikat, invalid input, employee/undangan, commit sebelum webhook, kegagalan webhook yang tidak membatalkan akun, rollback atomik, serta baseline sintetis yang tetap sama. Tambahan suite gateway/fixture: 7 metode uji lulus. Nol email tambahan dikirim selama uji database. Kedua instance uji sementara telah dihentikan; database asli yang dinyalakan pengguna tidak dihentikan atau dimodifikasi oleh script uji.

Ini membuktikan kompatibilitas dengan engine dan metadata registrasi MySQL/MariaDB **lokal** VISTRA. Versi dan schema database pada hosting online masih perlu dicocokkan secara read-only melalui akses hosting yang disetujui; koneksi itu belum dilakukan.

## Perlindungan jaringan yang sudah diterapkan

- n8n: `127.0.0.1:5678`, health HTTP 200.
- Hermes Bridge: `127.0.0.1:8787`.
- Gateway registrasi: `127.0.0.1:8790`.
- Tidak ada proses cloudflared/ngrok yang ditemukan berjalan saat pemeriksaan, dan tidak ada tunnel baru dibuat.

Pengguna menyetujui penghentian singkat n8n. Image yang sama dipakai kembali, environment dan bind directory yang sama dipertahankan. Tiga workflow, lima credential dan nilainya yang terenkripsi, serta semua status aktivasi cocok dengan backup konsisten. Container lama tidak dihapus; nama dan status berhentinya ada dalam bukti network. Jangan menjalankan container cadangan bersamaan dengan n8n aktif karena memakai data yang sama. Tidak ada Hermes tools yang diaktifkan.

## Integrasi HTTPS yang siap diterapkan setelah izin

```text
Browser pengguna → website VISTRA → PHP hosting
  → HTTPS:443 <hostname-webhook-yang-disetujui>/webhook/vistra-register
  → Cloudflare Tunnel → 127.0.0.1:8790 gateway
  → 127.0.0.1:5678 n8n → 8787 Hermes → Gmail API
```

Cloudflare harus menunjuk ke gateway **8790**, bukan 5678 atau 8787. Template named tunnel membatasi hostname dan path dengan catch-all 404. Konfigurasi sudah diuji offline: 8 rute sesuai harapan, termasuk penolakan `/`, `/rest/credentials`, OAuth callback, `/ask`, `/webhook-test`, path tambahan, dan host lain. Gateway menolak metode selain POST atau path/query tambahan. Endpoint tanpa key/signature ditolak; replay dideduplikasi; penerima dan kuota dibatasi.

Template memakai hostname placeholder; subdomain `freehosting.dev` tidak diasumsikan dapat dikelola di akun Cloudflare pengguna. Perlu hostname yang benar-benar dikuasai pengguna. HTTPS publik menggunakan port 443; localhost pada konfigurasi backend hosting tidak akan menunjuk ke Mac pengguna. OAuth editor/callback tetap `http://localhost:5678/rest/oauth2-credential/callback`; dashboard tidak dipublikasikan hanya untuk membuat webhook online.

Dokumentasi hosting menyatakan outbound HTTP/HTTPS melalui cURL diperbolehkan pada port standar. Itu mendukung rancangan port 443, tetapi belum membuktikan koneksi aktual akun hosting ke hostname yang nanti dipilih. Perlu uji setelah izin deployment. Rujukan: [InfinityFree outbound cURL/API](https://forum.infinityfree.com/t/can-i-connect-to-other-servers-from-my-website-sockets-curl-and-apis/49348), [Cloudflare ingress](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/configuration-file/).

## Pencocokan modul Alipian

Sumber: PDF empat halaman yang diberikan pengguna, `Modul Tahap 1 - Setup KoyoUMKM & Notifikasi Gmail (1).pdf`. Halaman 3–4 memuat tiga node, URL bridge 8787, timeout 90000, body dari reply, Gmail OAuth2, dan kebutuhan Published sebelum Production URL digunakan. Semua halaman dibaca dan halaman 3–4 juga dirender untuk pemeriksaan.

| Modul | Implementasi VISTRA | Status |
| --- | --- | --- |
| PHP + MySQL, simpan akun lalu webhook | Commit owner+UMKM+periode sebelum callback | Teruji dengan PHP/PDO asli dan MariaDB |
| Tiga node Webhook → Hermes → Gmail | Susunan dan operasi sama, branding VISTRA | Teruji sampai inbox |
| Bridge 8787, JSON prompt, 90000 ms, reply | Sesuai; ditambah validasi input/reply | Terverifikasi runtime dan transcript Hermes |
| Redirect lokal, Account connected, Gmail Text | Sesuai; scope khusus gmail.send | Sudah tersambung dan mengirim |
| KoyoUMKM/koyoumkm-register | VISTRA/vistra-register mengikuti proyek pengguna | Adaptasi branding yang disengaja |
| Webhook Authentication None | Header Auth + gateway HMAC | Penguatan keamanan sesuai instruksi pengguna |
| Payload termasuk lokasi | Lokasi tidak dikirim karena tidak diperlukan AI | Minimisasi data; field utama nama/sektor/email tetap tersedia |
| Form pemilik/karyawan | Email sambutan hanya registrasi owner | Mengikuti target eksplisit pengguna; employee tetap berfungsi tanpa trigger owner |
| Published dan URL produksi aktif | Workflow masih nonaktif, gateway mode test | Menunggu persetujuan aktivasi |
| Registrasi dari web sampai inbox | API lokal dan inbox teruji; web hosting belum | Belum selesai untuk lingkungan online |

## Perubahan sebelum deployment produksi

1. Cocokkan metadata database dan runtime PHP hosting secara read-only. Tidak perlu migrasi schema baru untuk helper registrasi ini bila schema hosting sama dengan yang diuji. Jangan mengimpor ulang database.sql ke produksi sebagai bagian deployment helper.
2. Pilih hostname webhook milik pengguna, siapkan credentials named tunnel secara privat, validasi rule aktual, lalu jalankan tunnel hanya setelah persetujuan. Pertahankan seluruh bind loopback.
3. Publish hanya workflow VISTRA baru setelah izin; ubah gateway `n8n_test_mode` ke false. Tetap gunakan allowlist untuk uji pertama dan jangan aktifkan retry otomatis.
4. Tambahkan tiga konstanta helper pada config privat hosting: enabled, URL HTTPS, dan inbound secret yang sama dengan gateway. Key n8n tetap terpisah. Jangan timpa DB/JWT/webhook prediksi atau menaruh secret di Git.
5. Deploy 23 file runtime melalui alur yang disetujui. Kekurangan persiapan sebelumnya telah diperbaiki: validator uploader masih mengharapkan 22 file, sekarang konsisten dengan helper baru dan builder 23 file. Pemindaian secret juga mencakup konstanta webhook baru. Snapshot source dan paket lolos pemeriksaan set/hash/proteksi; tidak ada upload. File baru di checkout asli masih belum di-commit atau di-stage. Push ke main berpotensi memicu workflow auto-deploy yang sudah ada, sehingga tetap memerlukan izin eksplisit.
6. Uji satu registrasi owner dari browser pada website online dengan penerima yang disetujui, cek database hosting, tiga node, Gmail SENT dan inbox. Uji auth gagal, duplikat, pembatasan, serta path terlarang melalui hostname publik. Tahap 1 online baru dapat dinyatakan selesai setelah bukti tersebut tersedia.
7. Untuk penggunaan berkelanjutan, tinjau umur refresh token OAuth Testing, availability Mac/Docker/bridge, pembatasan abuse, monitoring dan kebutuhan outbox backend. Saat tunnel/gateway tidak tersedia, akun tetap tersimpan tetapi helper saat ini belum mempunyai outbox/retry persisten pada hosting; notifikasi itu tidak otomatis dipulihkan. Gateway hanya menjamin antrean setelah event diterima.

## Artefak dan bukti

- `docs/VISTRA_REGISTER_TEST_REPORT.md`: skenario dan hasil.
- `docs/evidence/register-n8n-stage1.json`: catatan hasil node yang disunting agar tidak membawa header rahasia.
- `docs/evidence/register-hermes-stage1.json`: model, transcript terbatas UMKM uji, dan hash.
- `docs/evidence/register-original-mysql-stage1.json`: metadata sumber read-only.
- `docs/evidence/register-schema-comparison-stage1.json`: perbandingan metadata.
- `docs/evidence/register-mysql-stage1.json`: 21 hasil uji MariaDB.
- `docs/evidence/register-network-stage1.json`: pembatasan loopback dan pelestarian container/data.
- `docs/evidence/register-ingress-stage1.json`: delapan uji routing offline.
- `docs/evidence/register-deployment-stage1.json`: validasi paket lokal.

Tidak ada bukti JSON yang merupakan mock untuk workflow; semua hanya dokumentasi hasil. Evidence tidak dipakai sebagai input atau pinned data n8n.
