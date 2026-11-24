# Laporan uji otomatisasi registrasi VISTRA

Tanggal: 25 November 2026, Asia/Jakarta. Data UMKM percobaan: SUBURB; sektor Kuliner merupakan data fiktif untuk uji. Pemilik telah mengizinkan satu alamat Gmail penerima, disimpan hanya di konfigurasi lokal privat.

## Lingkungan

- Host PHP CLI 8.5.10; source API memakai fitur PHP 8+.
- Python tersedia; gateway memakai pustaka standar dan sintaks kompatibel Python 3.9.
- n8n 2.40.5 di container yang sudah ada; `/healthz` HTTP 200.
- Hermes bridge yang sudah ada diuji dari container: HTTP 200, JSON `reply` berisi sambutan.
- Pada uji awal MySQL lokal berhenti. Pada verifikasi lanjutan pengguna menyalakannya; metadata `vistra_db` diaudit read-only dan cocok dengan database uji MariaDB. Data asli tidak menerima DDL atau DML dari pengujian.
- Uji API memakai database SQLite sementara dengan adapter khusus fixture. Seluruh SQL aplikasi registrasi dijalankan melalui API yang disalin dari source saat ini, hanya adapter DB dan config yang diganti pada folder sementara.

## Skenario otomatis tanpa email nyata

Perintah: `python3 tools/test_register_automation.py -v`.

| Skenario | Kriteria | Hasil |
| --- | --- | --- |
| Key salah, signature salah, timestamp lewat 300 detik | HTTP 401, tidak ada event diterima | Lulus |
| Route dashboard/REST/Hermes/webhook-test/query tidak sah | HTTP 404 | Lulus |
| Password/field tambahan, email jamak, CRLF, ID boolean, role salah, sektor terlalu panjang | HTTP 422 | Lulus |
| Penerima di luar allowlist | HTTP 403 | Lulus |
| Event identik dua kali | 202 queued, lalu 202 duplicate; satu record | Lulus |
| Event ID sama, payload berubah | HTTP 409 | Lulus |
| Event baru ke penerima sama <24 jam | HTTP 429 | Lulus |
| Restart store SQLite | Event lama tetap duplicate | Lulus |
| Kuota global terlampaui | HTTP 429 | Lulus |
| Claim worker dan purge payload | Satu claim; payload NULL setelah status akhir | Lulus |
| Kebijakan URL PHP dan feature toggle | HTTPS produksi; localhost hanya env uji; disabled default | Lulus |
| Registrasi owner sukses | HTTP 200; handler gateway melihat user sudah COMMIT dari koneksi DB berbeda | Lulus |
| Registrasi email duplikat | HTTP 409; tidak ada event baru | Lulus |
| Gagal saat INSERT periode | HTTP 500; akun rollback; tidak ada event | Lulus |
| Gateway menolak event sesudah commit | Registrasi tetap HTTP 200 | Lulus |
| Expression n8n | Tiga node, auth, 202; nama/sektor masuk prompt; email/password tidak masuk prompt | Lulus |
| Reply kosong atau lebih dari tiga paragraf | Expression Gmail menolak | Lulus |

Hasil suite terakhir: **7 metode pengujian lulus**, termasuk beberapa sub-skenario per metode. Pengujian otomatis tidak menghubungi Gmail, n8n atau Hermes nyata. Suite diulang setelah fixture dipisahkan dan tetap lulus (4,252 detik). Syntax PHP 8.5 dan PHP XAMPP 8.2 diperiksa tanpa error. Paket runtime review lokal berhasil dibuat berisi 23 file, tanpa deployment.

## Pengujian layanan nyata

| Pengujian | Hasil teramati |
| --- | --- |
| Container n8n dan health | Aktif; health HTTP 200 |
| Docker → Hermes bridge | HTTP 200; reply sambutan tersedia |
| Google OAuth client | Dibuat pemilik setelah formulir disiapkan |
| Gmail OAuth2 | Account connected terlihat; scope khusus gmail.send |
| Impor workflow | Berhasil; dua workflow lama tetap terdaftar |
| Registrasi fixture SUBURB → gateway → n8n | API HTTP 200; gateway state dispatched untuk event `vistra.owner.registered:1795543561:1795543561` |
| Hermes → Gmail pada workflow nyata | Lulus; node Hermes dan Gmail hijau, Gmail message ID `1a20ebc935086cf1`, thread ID sama, label `SENT` |
| Inbox penerima | Lulus; pengguna mengonfirmasi “Sudah masuk inbox” untuk email SUBURB |
| Registrasi hosting online → HTTPS gateway | Belum dijalankan; pengguna memilih “Simpan lokal dulu” |
| Kompatibilitas MySQL/MariaDB asli | 21 uji lulus pada MariaDB 10.4.28, PHP XAMPP 8.2.4, API dan db.php asli; skema cocok dengan audit read-only database lokal asli |

Perintah uji email menggunakan `tools/run_register_e2e.py` dengan flag `--send-test-email`, alamat yang diizinkan pengguna, nama SUBURB dan sektor Kuliner. Adapter SQLite dan akun fixture berada di folder sementara, lalu dibersihkan. Password fixture tidak pernah dimasukkan dalam payload webhook atau prompt AI; token API tidak dicetak ke output.

Output Hermes yang ditampilkan sebagai input node Gmail:

> Halo tim SUBURB,
>
> Selamat datang di VISTRA, layanan Business Intelligence untuk membantu mengevaluasi kesehatan UMKM di sektor kuliner. Untuk memulai, lengkapi profil UMKM Anda, lalu isi evaluasi owner.
>
> Setelah itu, undang pegawai untuk berpartisipasi dan lihat dashboard hasil evaluasi. Salam, Tim VISTRA

Subject hasil expression: **Selamat Datang di VISTRA, SUBURB!**. Body teks biasa, tiga paragraf. Bukti `SENT` menunjukkan Gmail menerima pengiriman; penerima juga telah mengonfirmasi masuk inbox. Dengan demikian alur lokal API fixture → gateway → n8n → Hermes → Gmail → inbox telah teruji. Pengguna memilih menyimpan implementasi lokal; tunnel dan deployment produksi tidak dilanjutkan.

## Batas hasil

State dispatched dan HTTP 202 tidak membuktikan email sampai. Hasil akhir Gmail dan inbox dicatat terpisah. Tidak ada klaim deployment produksi, pengujian MySQL, atau pengiriman online sebelum bukti tersedia. Tidak dilakukan push, deployment, instal ulang, penghapusan workflow lama, perubahan UI, atau pembukaan tunnel publik.

## Verifikasi lanjutan Tahap 1

Ketiga status node dikonfirmasi ulang dari panel log n8n tanpa mengirim ulang email:

| Node | Status | Durasi | Hasil |
| --- | --- | --- | --- |
| Webhook Register | Success | 1 ms | Satu event owner SUBURB; POST dan 202 |
| Hermes Susun Sambutan | Success | 6,067 detik | JSON reply tiga paragraf, sama dengan transcript Hermes |
| Kirim Email Sambutan | Success | 1,467 detik | Gmail ID `1a20ebc935086cf1`, label SENT; inbox telah dikonfirmasi |

Sesi Hermes yang sesuai memiliki model `nous/welcome`, satu API call, nol tool call. SHA-256 reply `c9f34e2490b671f45434b6fe38534ff4e9e2be7d51988d2fe550fb3f1dc7f20e` cocok dengan teks yang ditampilkan pada node n8n. Bridge mendelegasikan prompt ke proses `hermes chat --quiet -q`; tidak ada respons statis atau fallback template. Workflow tersimpan tidak memiliki pinned data. Bukti tercatat dan disunting untuk membuang header rahasia pada `docs/evidence/register-n8n-stage1.json` dan `register-hermes-stage1.json`; ini bukan ekspor mentah execution n8n.

Tambahan uji MySQL menggunakan server MariaDB dari binary XAMPP yang sudah ada, datadir baru di `/private/tmp`, `--no-defaults` dan `--skip-networking`, socket privat, serta user aplikasi dengan akses hanya ke database uji. Schema repository diimpor ke instance tersebut; tidak ada instal ulang perangkat lunak. API dan `db.php` disalin tanpa perubahan. Uji mencakup owner, relasi UMKM/periode, hash password, duplikat, ukuran input, employee dengan `SELECT FOR UPDATE`, pemakaian undangan sekali, pembatasan trigger owner, kegagalan webhook, forced rollback, dan pelestarian baseline sintetis. **21 pemeriksaan lulus**, nol email tambahan dikirim. Instance uji dihentikan setelah selesai; datadir uji dipertahankan untuk inspeksi.

Perintah yang dapat diulang pada datadir baru: `python3 tools/test_register_mysql.py`. Jangan arahkan uji ini ke socket asli. Script menolak target yang bukan instance sementara tanpa TCP. Audit sumber menggunakan `tools/audit_register_mysql.php`, yang hanya mengakses metadata dalam transaksi read-only. Fingerprint metadata sumber dan database uji sama: `6ddc6192e20d89090266baaa25a8bfb7b747177bbb0442fc2d51f178aa28c2cc`.

Rancangan ingress HTTPS lulus validasi konfigurasi dan **8 uji routing offline**. Hanya host yang dipilih dan path webhook tepat yang menuju gateway; route dashboard, OAuth callback, Hermes, webhook-test, path tambahan, dan host lain menuju 404. Pembatasan metode POST, signature, allowlist dan kuota tetap diperiksa gateway. Tidak ada tunnel yang dijalankan.

Dengan izin pengguna, n8n telah dibatasi ke `127.0.0.1:5678`. Health HTTP 200, jumlah workflow 3 dan credential 5 tetap, nilai credential terenkripsi dan status aktivasi workflow cocok dengan backup sebelum perubahan. Bridge 8787 dan gateway 8790 tetap loopback. Probe Docker → bridge sesudah rebind menghasilkan HTTP 200 dan jawaban AI dengan kode `AUDIT-8787-S1`. Tidak ada workflow produksi yang diaktifkan.
