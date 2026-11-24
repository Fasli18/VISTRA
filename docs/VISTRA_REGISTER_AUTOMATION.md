# Implementasi otomatisasi registrasi VISTRA

Tanggal: 25 November 2026 (Asia/Jakarta). Status: alur email lokal teruji sampai inbox; 21 pemeriksaan tambahan menggunakan MariaDB XAMPP dan `db.php` asli lulus. Skema registrasi database asli telah diaudit read-only dan cocok dengan database uji. Produksi belum diubah. Tunnel internet dan deployment tidak dijalankan. Rincian penyelesaian: `docs/VISTRA_STAGE1_READINESS.md`.

## Tujuan dan komponen yang ditemukan

Owner yang berhasil mendaftar mendapat email sambutan personal berbahasa Indonesia, disusun Hermes berdasarkan nama UMKM dan sektor. UI tidak diubah.

- Frontend: `js/api.js` → `backend/api.php?action=register`, POST.
- Backend PHP, MySQL/MariaDB melalui PDO, konfigurasi privat `backend/php/config.php`.
- Transaksi owner: INSERT `users`, INSERT `umkms`, UPDATE relasi `users.umkm_id`, INSERT `evaluation_periods`, COMMIT.
- Pegawai memakai kode undangan; tidak memicu email sambutan owner.
- n8n 2.40.5, container `n8n`, port 5678. Dua workflow lama dipertahankan.
- Hermes bridge yang sudah ada: `http://host.docker.internal:8787/ask` dari Docker, loopback 8787 pada host. Bridge tidak diubah atau diinstal ulang.
- `platform_toolsets.cli: []` ditemukan pada konfigurasi Hermes. Tools tidak diaktifkan.
- Pada pemeriksaan awal MySQL lokal berhenti. Setelah pengguna menyalakannya, audit metadata `vistra_db` berhasil dalam transaksi read-only; data uji tetap ditulis hanya pada instance terisolasi.

## Arsitektur dan batas kepercayaan

```mermaid
sequenceDiagram
    participant P as Backend PHP
    participant D as Database
    participant G as Gateway lokal 8790
    participant N as n8n lokal 5678
    participant H as Hermes Bridge 8787
    participant M as Gmail API
    P->>D: Simpan owner + UMKM + periode, COMMIT
    P->>G: POST HTTPS melalui tunnel terbatas, header key + timestamp + HMAC
    G->>G: Validasi, allowlist, deduplikasi, kuota, antrean SQLite
    G-->>P: 202 Accepted
    G->>N: POST webhook dengan Header Auth terpisah
    N-->>G: 202 Immediately
    N->>H: Prompt (nama UMKM dan sektor saja)
    H-->>N: JSON reply
    N->>M: OAuth2 gmail.send, email teks biasa
```

Untuk pengujian lokal, PHP memakai HTTP loopback ke gateway dan gateway meneruskan ke `/webhook-test/vistra-register`. Koneksi HTTPS pada diagram adalah rancangan produksi yang belum dibuka.

## Trigger dan kriteria

Trigger hanya dijalankan sesudah COMMIT registrasi role `owner`. Email duplikat, UMKM duplikat, input tidak valid, rollback, login, dan registrasi pegawai tidak memicu event owner. Integrasi dinonaktifkan secara default sampai konstanta privat `VISTRA_REGISTER_WEBHOOK_ENABLED` bernilai `true`.

Payload menggunakan allowlist tujuh field:

```json
{
  "event": "owner.registered",
  "event_id": "vistra.owner.registered:123:456",
  "user_id": 123,
  "umkm_id": 456,
  "email": "owner@example.invalid",
  "umkm_name": "UMKM Contoh",
  "sektor": "Kuliner"
}
```

Password, password hash, JWT, omzet, dan lokasi tidak dikirim. AI hanya menerima `umkm_name` dan `sektor`; alamat email tetap digunakan n8n sebagai penerima, terpisah dari prompt.

## File implementasi

| File | Fungsi |
| --- | --- |
| `backend/php/register_webhook.php` | Payload allowlist, validasi URL, HMAC, POST timeout 3 detik, kegagalan terisolasi dari akun |
| `backend/api.php` | Memanggil helper sesudah COMMIT owner; membatasi panjang nama/sektor dan karakter kontrol |
| `backend/php/config.example.php` | Konstanta integrasi baru, terpisah dari webhook prediksi |
| `deployment/n8n/vistra-register.json` | Workflow portable tiga node, tanpa secret atau ID credential lokal |
| `tools/build_register_workflow.py` | Generator JSON workflow |
| `tools/register_gateway.py` | Gateway loopback, autentikasi, validasi, dedup dan antrean |
| `deployment/register-gateway.example.json` | Template konfigurasi, allowlist kosong secara default |
| `deployment/cloudflared-register.example.yml` | Rancangan tunnel khusus satu path dengan catch-all 404 |
| `tools/test_register_automation.py` | Pengujian otomatis tanpa email nyata |
| `tools/run_register_e2e.py` | Satu registrasi fixture dengan n8n/Hermes/Gmail nyata, memerlukan flag eksplisit |
| `tools/fixtures/register_db.php` | Adapter SQLite khusus fixture; tidak boleh dipasang sebagai DB aplikasi |

Allowlist paket runtime pada `deployment/public-files.txt` dan `tools/build_release.py` telah diperbarui. Tools, dokumen, konfigurasi gateway, workflow JSON, dan fixture tidak ikut dipublikasikan. Aturan Apache yang sudah ada memblokir direktori privat tersebut.

## Workflow n8n dan OAuth

Nama: **VISTRA - 1. Register (Hermes + Gmail)**. Workflow diimpor sebagai draft nonaktif, tanpa mengubah dua workflow lama.

1. **Webhook Register**: POST, `vistra-register`, Header Auth `X-VISTRA-Key`, Immediately HTTP 202.
2. **Hermes Susun Sambutan**: HTTP POST bridge, JSON `{prompt: ...}`, timeout 90000 ms. Validasi schema sebelum AI; instruksi maksimal tiga paragraf, 180 kata; data bisnis diperlakukan sebagai data tidak tepercaya.
3. **Kirim Email Sambutan**: Gmail OAuth2, Message → Send; To dari webhook; subject `Selamat Datang di VISTRA, [nama UMKM]!`; body dari `reply`, teks biasa. Reply kosong, >4000 karakter, >220 kata atau >3 paragraf ditolak. Tidak ada retry otomatis atau CC/BCC.

Nama pengirim kustom dihilangkan karena implementasi node Gmail versi ini memanggil endpoint profil ketika opsi itu diisi, yang memerlukan scope tambahan. Isi email dapat menyebut Tim VISTRA.

Google Cloud: project DIP RAJU (`dip-raju`), client Web application **VISTRA n8n Gmail Local**. Redirect persis `http://localhost:5678/rest/oauth2-credential/callback`. Credential n8n **VISTRA Gmail Welcome** telah terlihat **Account connected**, Custom Scopes hanya `https://www.googleapis.com/auth/gmail.send`. Pengguna menyelesaikan pengisian secret dan consent. Secret dan token tidak diekspor ke source.

Mode Google External/Testing dapat membatasi masa berlaku refresh token menjadi tujuh hari untuk scope Gmail. Jika kedaluwarsa, sambungkan ulang akun; penanganan penerbitan OAuth untuk penggunaan tetap harus ditinjau sebelum operasi produksi. Rujukan: [n8n Google OAuth](https://docs.n8n.io/integrations/builtin/credentials/google/oauth-single-service/), [Google OAuth token expiration](https://developers.google.com/identity/protocols/oauth2#expiration), [scope Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes).

## Keamanan dan operasi gateway

- Bind tetap `127.0.0.1:8790`; tidak ada route ke dashboard, REST n8n, atau Hermes.
- Menerima hanya POST `/webhook/vistra-register`, JSON maksimal 4096 byte.
- Header inbound `X-VISTRA-Key`, `X-VISTRA-Timestamp`, `X-VISTRA-Signature`. Signature = hex HMAC-SHA256 atas `timestamp + "." + raw_body`; jendela waktu ±300 detik, kunci minimal 32 karakter.
- Kunci gateway inbound berbeda dari kunci Header Auth n8n. Kunci produksi disimpan hanya di config privat backend hosting dan config gateway lokal.
- `event_id` deterministik berdasarkan ID owner/UMKM, dedup persisten SQLite. Event sama dengan payload berbeda → 409; event sama identik → 202 duplicate tanpa kirim ulang.
- Satu penerima maksimal satu event/24 jam; global default 20 event/jam; antrean maksimal 100. Perbandingan penerima dinormalisasi ke huruf kecil; mailbox alias berbeda masih bisa melewati kuota per alamat, tetapi tetap terkena kuota global.
- Mode uji hanya menerima alamat yang diizinkan pemilik. `allow_all_recipients` tetap `false` pada konfigurasi lokal.
- Worker mengklaim antrean sebelum POST ke n8n. Setelah dispatch, payload email/nama dibuang dari SQLite; hash dedup dan status dipertahankan. Jika crash saat dispatch, status `dispatching` memerlukan pemeriksaan manual.
- Tidak ada endpoint replay atau pengiriman email publik. Tidak ada redirect HTTP yang diikuti; verifikasi TLS PHP tetap aktif; URL produksi hanya HTTPS port 443 pada path yang ditentukan.
- JSON dan secret runtime di `secrets/` sudah diabaikan `.gitignore`, dibuat privat. Jangan mengunggah folder ini atau config PHP, file OAuth unduhan, database n8n, dan token tunnel.
- Data eksekusi sukses/error/manual dan progress n8n diatur tidak disimpan. Metadata status dapat tetap tersedia; administrator yang menjalankan manual dapat melihat data saat eksekusi.

Menjalankan gateway lokal:

```sh
python3 tools/register_gateway.py --config secrets/register-gateway.json
```

Konfigurasi lokal saat ini `n8n_test_mode: true`; klik Execute workflow terlebih dahulu. Endpoint uji memiliki masa tunggu terbatas dan harus dipersenjatai kembali untuk uji baru. Jangan menjalankan ulang email E2E sembarang karena kuota penerima tetap berlaku.

## Rencana HTTPS untuk hosting online (belum dijalankan)

Gunakan named Cloudflare Tunnel dengan subdomain yang dimiliki pengguna. Template ingress hanya meneruskan host yang disetujui dan path tepat `/webhook/vistra-register` ke gateway 8790; semua path lain 404. Jangan menunjuk tunnel ke port 5678 atau 8787. `cloudflared` ditemukan sudah terpasang; tidak ada pemasangan ulang atau tunnel baru yang dijalankan.

Sebelum aktivasi, perlu izin pemilik atas hostname, akun Cloudflare/DNS, penerbitan workflow lokal, dan deployment perubahan backend. Setelah izin diberikan:

1. Isi template tunnel dan validasi ingress dengan CLI `cloudflared tunnel --config <private-file> ingress validate` serta `ingress rule` untuk path yang diterima/ditolak.
2. Pasang pembatasan request di edge dan batasi ukuran payload; opsi tambahan Cloudflare Access service token dapat ditambahkan di kedua sisi bila diperlukan.
3. **Sudah dilakukan dengan izin pengguna:** port Docker dibatasi ke `127.0.0.1:5678:5678`, dengan image, env, bind data, tiga workflow, dan lima credential yang sama. Container lama disimpan dalam keadaan berhenti, dengan nama tercatat pada `docs/evidence/register-network-stage1.json`. Jangan jalankan kedua container bersamaan karena keduanya menggunakan direktori data yang sama. Tidak ada router forwarding atau tunnel dashboard yang ditambahkan.
4. Publish workflow baru melalui n8n lokal, ubah `n8n_test_mode` menjadi `false`, pertahankan allowlist saat uji awal.
5. Tambahkan konstanta baru pada config privat hosting; jangan timpa konstanta database/JWT/prediksi. Salin secret secara privat, lalu aktifkan webhook.
6. Uji HTTPS tanpa auth → 401; path `/`, `/rest`, `/ask`, `/webhook-test` → 404; lalu registrasi akun yang disetujui dan verifikasi inbox.
7. Setelah hasil produksi terkonfirmasi, tinjau allowlist, kuota, verifikasi email/CAPTCHA registrasi, monitoring kegagalan, dan kebutuhan antrean outbox backend sebelum menerima registrasi umum.

Rujukan arsitektur tunnel: [Cloudflare configuration / ingress](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/).

## Semantik keberhasilan dan batasan

HTTP 202 dari gateway berarti event tersimpan, **bukan bukti email terkirim**. Status `dispatched` berarti n8n menerima event, bukan bukti Gmail berhasil. Bukti pengiriman memerlukan sukses node Gmail/message ID, kemudian konfirmasi inbox penerima untuk membuktikan penerimaan.

Jika gateway/tunnel mati saat PHP mengirim, akun tetap berhasil, kegagalan dicatat tanpa PII/secret, tetapi belum ada outbox pada database hosting sehingga event itu tidak otomatis dicoba ulang. Jika Hermes gagal atau reply tidak memenuhi batas, Gmail tidak dijalankan. Jika Gmail gagal atau hasil jaringan ambigu, tinjau status secara manual sebelum replay; sistem ini tidak menjamin exactly-once delivery Gmail. Deduplikasi persisten mengurangi pengiriman ulang pada ingress, tetapi administrator masih dapat menjalankan ulang node secara manual.

Pengujian awal fixture SQLite dilengkapi dengan 21 uji pada MariaDB 10.4.28 dan PHP XAMPP 8.2.4 menggunakan file API/DB asli. Metadata lima tabel registrasi pada database lokal asli dan database uji cocok (45 kolom, 21 indeks, 8 foreign key). Engine dan skema database hosting online belum diperiksa langsung. Pengujian hosting online memerlukan deployment yang disetujui dan belum dilaksanakan.

## Pengujian dan bukti

Lihat `docs/VISTRA_REGISTER_TEST_REPORT.md` untuk skenario, hasil aktual, dan pekerjaan yang masih menunggu persetujuan.
