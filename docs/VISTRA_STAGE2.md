# Tahap 2 — hasil evaluasi ke email

Status 29 November 2026: backend Tahap 2 sudah di-deploy dan diaktifkan, migrasi outbox produksi berhasil, workflow n8n terpisah sudah dipublikasikan, gateway direstart dengan evaluation_enabled=true, dan URL hosting sudah disinkronkan dengan Quick Tunnel aktif. Tidak ada email pengujian yang dikirim. Modul Alipian dipakai untuk konsep webhook → validasi → Hermes → Gmail. PostgreSQL, perhitungan ulang skor di n8n, dan kategori modul tidak digunakan.

Trigger: transaksi pertama yang menyimpan evaluation_results berstatus published (owner valid dan minimum respons pegawai terpenuhi). Snapshot resmi enam faktor, skor dan kategori masuk outbox MySQL dalam transaksi yang sama. Satu email per result_id, bukan per pengisian pegawai. Agregasi berikutnya dapat berubah di dashboard; email menyebut snapshot publikasi pertama. Tidak ada pengiriman ulang otomatis untuk revisi hasil atau hasil lama sebelum aktivasi.

Gateway memakai URL ingress Tahap 1 yang sama dengan event evaluation.published, lalu meneruskan ke webhook n8n terpisah /webhook/vistra-evaluation. Tidak perlu mengubah URL hosting atau konfigurasi Cloudflare. HMAC, timestamp, allowlist payload, pembatasan dan deduplikasi tetap berlaku. Nama, email dan periode tidak dimasukkan ke prompt AI; hanya skor/kategori resmi. HTML email meng-escape seluruh teks dinamis. Output Hermes wajib JSON dengan analisis dan tepat tiga rekomendasi.

Status outbox accepted berarti gateway menerima, bukan Gmail sudah mengirim. Respons gagal/timeout ingress meninggalkan pending; owner dapat POST backend/api.php?action=retry_evaluation_email dengan Bearer token dan JSON result_id miliknya. Retry memakai snapshot/event_id yang sama sehingga aman saat respons sebelumnya hilang. Konflik snapshot menjadi needs_review. Tidak ada scheduler hosting baru. Kegagalan/timeout setelah gateway meneruskan ke n8n tidak diulang otomatis karena email mungkin sudah terkirim. Periksa status needs_review gateway dan hasil eksekusi n8n sebelum tindakan manual; jangan memakai retry node Gmail tanpa memeriksa email tujuan. Execution payload workflow Tahap 2 tidak disimpan. Jangan menganggap accepted sebagai bukti delivery.

## Urutan deployment (sudah dijalankan dengan persetujuan)

1. Review dan terapkan backend/migrations/002_evaluation_email_outbox.sql pada MySQL/MariaDB tujuan. Migrasi 002 hanya menambahkan tabel outbox; saat migrasi jumlah users=3, umkms=3, evaluation_results=0, outbox=0.
2. Paketkan source termasuk helper evaluation_webhook.php, gateway dan evaluation_event.py. Konfigurasi DB/JWT dan kredensial aktif tidak diganti. Helper default nonaktif; source baru harus masuk Git setelah review sebelum validate-source dapat lulus aturan tracked files.
3. Import deployment/n8n/vistra-evaluation.json sebagai workflow baru, cek referensi Header Auth/Gmail OAuth2 Tahap 1, lalu aktifkan dengan persetujuan. Artefak impor tetap active=false untuk keamanan; workflow yang diimpor sudah dipublikasikan melalui CLI resmi n8n. Jangan overwrite workflow Tahap 1.
4. Setelah workflow siap, set evaluation_enabled=true pada konfigurasi gateway produksi dan restart gateway terkontrol. Konfigurasi gateway aktif sudah diubah dan gateway sehat setelah restart.
5. Buat backend/php/evaluation_webhook.local.php berisi <?php return true; setelah migration, gateway dan workflow siap. File privat ini tidak masuk paket publik.
6. Pastikan URL Quick Tunnel aktif cocok dengan webhook hosting. Mismatch sebelumnya telah diselesaikan dan status hosting_recorded_url_matches=true.
7. Uji satu publikasi hasil dan satu email nyata hanya setelah alamat tujuan dan pengiriman disetujui. Pengujian email nyata belum dilakukan; lakukan melalui website menggunakan akun owner Anda sendiri.

Menonaktifkan Tahap 2: ubah flag backend menjadi false dan evaluation_enabled gateway menjadi false dengan persetujuan; jangan drop outbox atau data hasil. File SQL hanya membuat tabel outbox; tidak mengubah tabel hasil, rumus, bobot atau kategori.

Tes: python3 -m unittest discover -s tools -p 'test*automation.py'. Suite Tahap 2 menguji PDO/MariaDB terisolasi (socket lokal di /private/tmp), snapshot atomik, rollback, duplikat/konflik, ingress bertanda tangan, kegagalan dispatch, dan HTML/output AI. Tidak ada email nyata.

Validasi deployment: allowlist 24 file dan manifest SHA-256 lulus; helper publik sudah masuk indeks Git tanpa commit/push. Upload backend memakai FTPS atomik dari mekanisme hosting yang ada, tanpa memalsukan environment GitHub Actions. Hash formula resmi, HTML website, konfigurasi DB/JWT, helper Tahap 1, isi workflow Tahap 1, dan seluruh kredensial n8n tetap sama. Satu pemeriksaan Hermes nyata dengan data sintetis berhasil dirender oleh template, tanpa Gmail. 46 tes sebelumnya tidak diulang. Satu folder rollback minimal dipakai untuk API dan URL sebelumnya.
