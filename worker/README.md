# KerjaMudah API

Backend KerjaMudah berjalan pada Cloudflare Workers dan menggunakan Neon PostgreSQL. File privat pengguna disimpan di Neon Object Storage.

## Lingkungan dan keselamatan

- `wrangler.toml` pada branch fitur ini menargetkan Worker TEST `kerjamudah-api-test`.
- Database dan kredensial Storage TEST harus terpisah dari produksi.
- Jangan mengganti nama Worker TEST menjadi `kerjamudah-api` atau melakukan deployment produksi dari branch ini.
- Deployment TEST dilakukan melalui GitHub Actions untuk perubahan `worker/**` pada branch pengembangan, atau secara manual melalui workflow khusus.
- Jangan pernah menyimpan secret di repository atau mengirimkannya ke browser.

## Environment bindings dan secrets

Konfigurasi yang diperlukan bergantung pada fitur yang diuji:

- `DATABASE_URL`: connection string Neon untuk database dan branch yang sesuai.
- `JWT_SECRET`: secret penandatanganan token dengan entropi kuat.
- `AWS_ACCESS_KEY_ID`: ID kredensial Neon Storage dengan izin minimum.
- `AWS_SECRET_ACCESS_KEY`: secret pasangan kredensial Neon Storage.
- `AWS_ENDPOINT_URL_S3`: endpoint S3 untuk branch Neon yang sesuai.
- `AWS_REGION`: region endpoint Storage.
- `CORS_ORIGINS`: daftar origin frontend yang diizinkan.

Pastikan endpoint, database, dan kredensial Storage berasal dari lingkungan yang sama. Jangan pernah menyalin kredensial TEST ke produksi atau sebaliknya.

## Database migrations

File SQL pada branch ini memiliki urutan nama yang unik:
1. `0001_job_marketplace.sql`
2. `0002_order_messaging_notifications.sql`
3. `0003_service_location.sql`
4. `0004_private_cv_uploads.sql`
5. `20261223_friend_requests.sql`
6. `20261223_post_reports.sql`
7. `20261223_release_readiness.sql`
8. `20261223_social_network.sql`
9. `20261223_trust_safety.sql`
10. `20261223_user_verification.sql`
11. `20261223_enhancement_suite.sql`
12. `20261223_security_events.sql`
13. `20261223_follow_notifications.sql`
14. `20261223_security_alerts.sql`

Deployment Worker tidak menjalankan file SQL secara otomatis. Perubahan skema TEST yang sudah diterapkan tidak boleh dijalankan ulang secara manual tanpa memeriksa skema dan tujuan branch terlebih dahulu. Jangan menerapkan migrasi branch TEST ke database produksi.

## Model akun

Registrasi pengguna biasa membuat akun dengan role `member`. Aktivitas sebagai pencari kerja, pemberi kerja, pelanggan, atau penyedia jasa ditangani melalui fitur dan profil terkait; jangan mengirim role `customer` atau `provider` pada proses registrasi umum.

Akses admin harus diperiksa oleh backend terhadap status dan role akun di database. Jangan mengandalkan klaim role dari browser atau JWT saja.

## Fitur API yang telah diimplementasikan

Implementasi pada branch ini mencakup:
- Registrasi, login, identitas akun aktif, dan pembaruan profil.
- Kategori pekerjaan, daftar/detail lowongan, pembuatan lowongan, lamaran, riwayat lamaran, dan pengelolaan pelamar oleh pemberi kerja.
- Upload CV PDF privat, pemeriksaan kepemilikan, dan unduhan melalui signed URL yang kedaluwarsa.
- Profil penyedia dan pengajuan layanan jasa dengan tipe pengiriman, kota, alamat, latitude, dan longitude.
- Upload foto contoh jasa ke bucket Neon Object Storage privat dengan validasi format/ukuran, pembatasan kepemilikan object key, dan signed URL untuk pratinjau; foto hanya ditampilkan pada layanan yang telah dipublikasikan.
- Admin queue mengirimkan foto contoh layanan melalui signed URL agar admin dapat memeriksa bukti visual sebelum menyetujui atau menolak.
- Daftar layanan publik yang hanya menampilkan layanan yang sudah dipublikasikan.
- Endpoint moderasi layanan yang dibatasi untuk admin.
- Riwayat pesanan dan endpoint perubahan status pesanan dengan pemeriksaan autentikasi, kepemilikan, dan transisi status.
- Chat pesanan antara pelanggan dan penyedia dengan validasi partisipan, serta notifikasi untuk pesan, permintaan/perubahan status pesanan, lamaran, dan perubahan status lamaran.
- Penandaan notifikasi telah dibaca dengan pemeriksaan kepemilikan, serta ulasan pelanggan setelah pesanan selesai (satu ulasan per pesanan) dan ringkasan rating penyedia.

Periksa implementasi di `src/index.js` untuk kontrak request/response terbaru sebelum mengintegrasikan klien baru.

## Pengujian

Jalankan pemeriksaan statis:

```sh
npm install
npm run check
```

Workflow **KerjaMudah API checks** menjalankan pemeriksaan pada push dan pull request. Workflow **KerjaMudah isolated test Worker validation and deployment** berjalan pada perubahan `worker/**` atau `frontend/app.js` di branch pengembangan, serta dapat dijalankan manual; workflow ini hanya menargetkan Worker TEST.

Pemeriksaan statis berjalan pada push dan pull request. Smoke test dan 24 pemeriksaan E2E dijalankan oleh workflow deployment TEST setelah Worker TEST berhasil diperbarui. Cakupan E2E meliputi autentikasi, profil, upload privat avatar/CV/foto jasa, lowongan dan lamaran, notifikasi lamaran/status dan status baca notifikasi, kontrol akses, validasi ulasan, serta penolakan akses chat/pesanan yang tidak sah. Skenario positif moderasi admin, siklus pesanan penuh, pertukaran chat dua arah, dan ulasan setelah pesanan selesai dijalankan hanya jika secret akun admin TEST tersedia; bila tidak, bagian tersebut dilewati dan tidak diklaim lulus.

Belum boleh dianggap lulus:
- GPS/reverse geocoding dari perangkat nyata.
- Moderasi positif menggunakan akun admin TEST.
- Pemesanan valid dengan layanan yang telah dipublikasikan dan siklus status sampai selesai.
- Penerimaan pembayaran, refund, payout, dan webhook provider.
- Pengujian produksi dan penerimaan pengguna akhir.

## Deployment

Jalankan deployment TEST hanya melalui workflow manual setelah memastikan branch yang dipilih benar. Jangan melakukan deployment produksi tanpa persetujuan eksplisit dan checklist rilis yang telah diverifikasi.

## API tambahan pada paket social enhancement

- `GET/POST/PATCH/DELETE /api/saved-collections` dan `POST /api/saved-posts/collection` untuk koleksi simpanan per pengguna.
- `GET/PUT /api/notification-preferences` untuk preferensi notifikasi; pengiriman suka, komentar, pesan, pertemanan, dan status sistem memeriksa preferensi terkait.
- `GET /api/account/sessions`, `DELETE /api/account/sessions/:id`, dan `POST /api/account/sessions/revoke-others` untuk mengelola sesi perangkat.
- `GET /api/account/security-events` untuk riwayat masuk dan pencabutan sesi tanpa menyimpan IP mentah.
- `GET /api/conversations/:id/search`, `POST/DELETE /api/conversations/:id/messages/:messageId/pin`, dan `GET /api/conversations/:id/pinned` untuk pencarian/pesan penting.
- `reply_to_message_id` pada `POST /api/conversations/:id/messages` untuk membalas pesan di percakapan yang sama.
- `POST /api/posts/:id/view` dan `GET /api/posts/:id/analytics` untuk tayangan unik harian, suka, dan komentar milik postingan sendiri.
- `GET /api/recommendations` untuk saran pengguna berdasarkan keterampilan/kota publik dan koneksi bersama.
- `POST /api/admin/posts/:id/hide`, `POST /api/admin/users/:id/warn`, dan `GET /api/account/warnings` untuk moderasi dan riwayat peringatan.

Semua endpoint tambahan dijalankan melalui autentikasi yang sama. Endpoint admin memeriksa role dari database. Migrasi `20261223_enhancement_suite.sql` dan `20261223_security_events.sql` hanya untuk branch TEST.

## Belum siap menerima transaksi sungguhan

Payment gateway, split settlement, webhook terverifikasi, refund, payout, verifikasi kontak, pemulihan akun, rate limiting, perlindungan penyalahgunaan, audit log lengkap, serta peninjauan hukum dan privasi harus diselesaikan sebelum peluncuran publik.


## Chat realtime (TEST rollout)

- Chat memakai WebSocket terautentikasi melalui Durable Objects SQLite-backed, satu inbox actor per pengguna.
- Neon PostgreSQL tetap menjadi sumber utama riwayat pesan, status baca, dan notifikasi; Durable Objects hanya meneruskan event realtime dan tidak menggandakan isi pesan.
- WebSocket Hibernation dipakai agar koneksi idle dapat hibernasi. Saat koneksi realtime terputus, klien memakai polling cadangan 30 detik dan mencoba menyambung kembali dengan jeda bertahap.
- Neon Realtime tidak diaktifkan.
- Namespace dan binding pada konfigurasi ini hanya untuk Worker TEST. Jangan menyalin binding atau melakukan deploy ke Worker produksi tanpa audit dan persetujuan.
- Batas gratis Durable Objects pada Workers Free mencakup 100.000 request/hari, 13.000 GB-s/hari, 5 juta row reads/hari, 100.000 row writes/hari, dan 5 GB data tersimpan. Pada Free plan, operasi dapat gagal setelah batas harian terlampaui; periksa penggunaan sebelum peluncuran publik.
