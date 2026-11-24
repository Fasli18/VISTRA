# Hasil uji startup/shutdown VISTRA

Tanggal: 25 November 2026 (Asia/Jakarta).

## Kondisi yang diperiksa

Stack yang ditemukan: Docker Desktop, container `n8n` pada `127.0.0.1:5678`, Hermes Bridge pada `127.0.0.1:8787`, Registration Gateway pada `127.0.0.1:8790`, dan cloudflared dengan metrics pada `127.0.0.1:20241`. Gateway memakai konfigurasi `secrets/register-production/register-gateway.json` dan workflow produksi yang sudah aktif.

Dokumentasi lama masih mencatat fase sebelum deployment. Kondisi aktual mengikuti proses, metrics tunnel, konfigurasi produksi yang dibaca, dan konfirmasi pengguna bahwa Tahap 1 telah berhasil. File `connection.local.json` mempunyai base_url lama, sedangkan webhook_url cocok dengan hostname tunnel aktual. Lifecycle memakai endpoint metrics `/quicktunnel`, bukan menebak URL dari metadata lama atau hanya mengambil regex dari log.

## Uji simulasi terisolasi

Perintah: `python3 tools/test_vistra_services.py -v`. **16 metode uji lulus**, tanpa koneksi ke Docker/hosting sungguhan atau sinyal ke proses nyata:

- Cold start, pengulangan start, adopsi proses yang sudah hidup.
- Tidak membuat duplikat; menolak port milik proses asing dan binding publik n8n.
- Menolak container cadangan yang sedang berjalan pada bind data bersama.
- Memeriksa tools CLI Hermes tetap kosong sebelum memulai bridge.
- Menolak konfigurasi named tunnel yang memublikasikan dashboard.
- Start/stop dry-run tidak menulis state atau memutasi proses.
- Lock operasi mencegah dua start/stop bersamaan; fingerprint mencegah penghentian PID yang sudah dipakai ulang.
- Urutan shutdown, menunggu pekerjaan, mempertahankan Docker untuk container lain, dan mematikan Desktop bila tidak dipakai bersama.
- URL baru hanya menghasilkan kandidat lokal; metadata koneksi asli tidak ditimpa.
- Pembaruan URL menyimpan backup, memverifikasi hash, mempertahankan API/helper/DB/JWT dan secret, menolak key/URL yang tidak cocok, serta memulihkan settings saat verifikasi gagal.
- Audit execution hanya mengembalikan setting dan jumlah payload, bukan isi payload sintetis.

Perintah `python3 tools/test_manage_register_host.py -v`: **6 metode pengaman deployment/rollback lama tetap lulus**. `tools/deploy_runtime.py validate-source` tetap lulus untuk 23 runtime file. Ketiga skrip shell lolos pemeriksaan sintaks; modul Python lolos kompilasi.

## Uji pada stack aktif tanpa gangguan

- `status-vistra.sh --json`, `start-vistra.sh --dry-run --json`, dan `stop-vistra.sh --dry-run --json` berhasil.
- Uji startup idempoten dijalankan dengan fungsi spawn serta start/stop Docker aktif diblokir oleh pengaman uji. Bridge PID **3516**, gateway **3566**, dan tunnel **3588** tetap sama sebelum/sesudah. Tidak ada proses baru, restart layanan aktif, panggilan AI, atau email dari pengujian.
- Container cadangan `n8n-before-loopback-20261125-012359` tetap berhenti. Restart policy sebelumnya disimpan privat lalu diubah menjadi `no`; container, image, volume dan workflow tidak dihapus.
- URL tunnel dibaca dari metrics lokal dan origin diperiksa hanya ke gateway. URL konfigurasi hosting aktual diverifikasi read-only FTPS/TLS dan cocok dengan tunnel yang berjalan. Tidak ada upload konfigurasi hosting.
- Fingerprint file koneksi lokal tetap sama selama uji idempoten; kandidat perbaikan base_url disimpan terpisah.
- File privat lokal diperketat ke mode 0600. Direktori runtime baru menggunakan 0700. Aturan Apache lokal diperluas untuk menolak direktori `secrets/`; aturan tersebut tidak di-deploy ke hosting.
- Workflow aktif tidak diubah dan 2 payload execution lama tidak dihapus. Pengaturan sukses/error masih `all`, dicatat sebagai temuan untuk pemeliharaan berikutnya.

Shutdown nyata dan cold start nyata **belum dijalankan**, sesuai instruksi agar layanan saat ini tidak terganggu. Pengujian alur tersebut memakai simulasi. Tidak ada deploy produksi, push, pembelian domain atau layanan berbayar.

Bukti rinci lokal tanpa secret berada di `secrets/lifecycle/local-test-evidence.json`, `hosting-readonly-verification.json`, dan `n8n-execution-security-review.json`. Snapshot tersebut tidak dimasukkan ke Git.

## Perbaikan deteksi bridge manual (25 November 2026)

Keluhan status mati diperiksa ulang pada PID 3516. Pada sesi pemeriksaan ini, versi awal justru mengenali PID itu dan probe POST body kosong menghasilkan HTTP 400 yang diharapkan. Jadi kondisi kegagalan historis tidak berhasil direproduksi persis; keberhasilan respons AI yang dilaporkan pengguna tidak dibantah.

Audit menemukan kelemahan deteksi: perintah relatif `hermes_bridge.py` hanya diterima berdasarkan satu fingerprint legacy, bukan direktori kerja atau state layanan tepercaya. macOS tidak mengembalikan cwd PID 3516 melalui lsof. Selain itu, ps tanpa `-ww` dapat memotong metadata mengikuti lebar tampilan, dan exception identitas/binding sebelumnya ditampilkan sebagai proses mati. Health HTTP terpisah dari identitas; kegagalan HTTP sebelumnya tidak menyebabkan label mati untuk proses yang sudah dikenali.

Perbaikan memakai ps `-ww`, mencocokkan argumen script Python secara utuh (termasuk path dengan spasi), menyelesaikan path relatif berdasarkan cwd, dan menerima fingerprint state tepercaya bila cwd tersembunyi. Identitas legacy tetap didukung; tidak ada kepercayaan baru hanya berdasarkan port atau respons HTTP. PID/fingerprint yang berubah, script lain, dan direktori berbeda tetap ditolak untuk start maupun stop. Proses manual dihentikan hanya pada PID terverifikasi, bukan grup Terminal. Status membedakan mati, port aktif yang belum terverifikasi, dan proses aktif yang HTTP-nya belum terkonfirmasi.

Hasil pemeriksaan setelah perbaikan:

- **22 metode uji lifecycle/URL lulus**, termasuk manual dengan cwd cocok, cwd tersembunyi dengan state tepercaya, penolakan fingerprint usang/proses asing, pembacaan ps tanpa pemotongan, HTTP sibuk, dan sinyal PID manual tanpa grup Terminal.
- **6 metode uji pengaman hosting tetap lulus**; tidak ada operasi hosting nyata dalam uji.
- Ketiga wrapper diperiksa: status nyata, start dry-run, stop dry-run; semua berhasil. Status bridge menunjukkan aktif, PID 3516, healthy true.
- Adopsi bridge nyata dipanggil dua kali dengan spawn, sinyal, perintah mutasi dan penyimpanan state diblokir oleh mock. PID bridge 3516, gateway 3566, tunnel 3588 tetap sama.
- Shutdown/cold start nyata tidak dilakukan. Tidak ada permintaan generasi AI, email, deployment, penghapusan data, atau perubahan konfigurasi hosting. Proses tunnel terdeteksi tetapi metrics tidak mengonfirmasi URL siap pada pemeriksaan ini; pengujian ini tidak menyatakan koneksi online end-to-end berhasil.

## Tindak lanjut: akar penyebab terkonfirmasi dan uji nyata

Bagian ini menggantikan batasan pengujian sebelumnya untuk versi final. Pengguna secara eksplisit mengizinkan shutdown/startup nyata setelah memastikan tidak ada pekerjaan aktif.

**Akar penyebab berhasil direproduksi.** Sebelum perbaikan terakhir, `TZ=UTC ./status-vistra.sh` menampilkan bridge PID 3516 sebagai port aktif dengan identitas belum terverifikasi, sementara `TZ=Asia/Jakarta ./status-vistra.sh` mengenalinya. Output `ps lstart` untuk proses yang sama berbeda: UTC `Wed Nov 25 11:07:58 2026`, Jakarta `Wed Nov 25 18:07:58 2026`. Hash lama memakai output waktu lokal tersebut. Karena cwd proses Terminal tidak terbaca, perubahan timezone membuat kedua bukti identitas yang tersedia gagal. Ini menjelaskan mengapa pemeriksaan pada sesi berbeda memberikan hasil berbeda; analisis sebelumnya belum menguji timezone.

Perbaikan final menetapkan `LC_ALL=C` dan `TZ=Asia/Jakarta` khusus untuk subprocess `ps`, mempertahankan kompatibilitas fingerprint tepercaya yang sudah ada. Lingkungan Hermes, Docker, dan tunnel tidak dipaksa berubah. Pemeriksaan PID, UID, script, localhost, dan fingerprint sebelum sinyal tetap berlaku. Shutdown kini memverifikasi identitas seluruh layanan sebelum mematikan tunnel, agar kegagalan identitas tidak meninggalkan stack terputus sebagian.

Pengujian nyata juga menemukan DNS lokal mengembalikan NXDOMAIN untuk Quick Tunnel baru meskipun DNS-over-HTTPS Cloudflare dan Google sudah memberikan jawaban. Ditambahkan fallback DNS-over-HTTPS khusus probe Quick Tunnel tanpa kredensial. Hanya alamat IP publik diterima, hostname/SNI dan sertifikat TLS tetap diverifikasi, tanpa perubahan DNS/hosts sistem. Satu percobaan cold start sempat gagal membaca file SSD; setelah akses pulih startup berhasil. Versi final menunggu akses file sampai 15 detik sebelum menyatakan gagal.

Hasil nyata versi final:

| Pemeriksaan | Hasil |
| --- | --- |
| Sebelum setiap shutdown | queued=0, dispatching=0, execution new/running=0, anak proses bridge/gateway=0 |
| `TZ=UTC ./stop-vistra.sh` | exit 0; tidak menggunakan force |
| STATUS setelah STOP | Docker, n8n, bridge, gateway, tunnel mati |
| `TZ=UTC ./start-vistra.sh --no-hosting-prompt` | exit 0; Docker dan seluruh layanan kembali aktif |
| Start nyata diulang | exit 0; PID tetap, tanpa duplikat |
| STATUS UTC dan Asia/Jakarta | bridge aktif dan healthy, hasil konsisten |
| PID final | bridge 8964; gateway 8972; tunnel 8980 |
| n8n → host.docker.internal:8787/ask | POST body kosong mendapat HTTP 400 yang diharapkan; tidak memanggil Hermes |
| HTTPS publik webhook tanpa autentikasi | HTTP 401 |
| HTTPS publik /ask dan /rest/credentials | masing-masing HTTP 404 |
| Binding layanan | n8n 127.0.0.1:5678; bridge/gateway tetap localhost |
| Container cadangan | berhenti; restart policy no |
| Workflow/credential/riwayat | jumlah sebelum/sesudah sama: 3 workflow, 5 credential, 2 execution, 2 payload |
| Konfigurasi privat dan file bridge | SHA-256 sebelum/sesudah sama |
| Pengujian tambahan | 26 metode lifecycle/URL dan 6 pengaman hosting lulus; shell syntax, diff check, guard 23 runtime file lulus |

Tidak ada permintaan generasi AI, event registrasi, pengiriman email, penghapusan database/workflow/container/riwayat, push, atau deployment. Pengaturan penyimpanan execution n8n tetap seperti semula; tidak dinyatakan sudah diperbaiki.

URL Quick Tunnel final berubah menjadi `https://driver-jokes-jungle-herald.trycloudflare.com`. Backup aktual hosting diambil read-only melalui FTPS/TLS, kecocokan source API/helper dan secret gateway diperiksa tanpa mencetaknya, dan kandidat perubahan hanya URL disiapkan. **Hosting belum diubah; persetujuan terpisah diminta.** Sampai pembaruan disetujui dan dilaksanakan, registrasi website online belum tersambung ke tunnel baru. Bukti rinci tanpa isi payload berada di `secrets/lifecycle/real-cycle-verification.json` dan backup/review privat di `secrets/lifecycle/hosting-review/`.

### Pembaruan URL setelah persetujuan pengguna

Pengguna kemudian menyetujui secara eksplisit pembaruan hanya URL webhook. URL `backend/php/register_webhook.local.php` diperbarui ke `https://driver-jokes-jungle-herald.trycloudflare.com/webhook/vistra-register` melalui FTPS/TLS, menggunakan backup baru dan mekanisme penulisan/verifikasi hash yang sudah ada. Hash API, helper, dan konfigurasi DB/JWT tetap sama; database dan workflow tidak disentuh. Receipt privat disimpan di `secrets/lifecycle/hosting-applied.json`, backup asli di direktori yang dirujuk receipt tersebut. STATUS final menunjukkan semua layanan aktif dan URL hosting tercatat cocok. Tidak ada registrasi atau email uji baru dalam pengujian lifecycle ini; keberhasilan email end-to-end baru tidak diklaim.
