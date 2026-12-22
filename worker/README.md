# KerjaMudah API

Backend KerjaMudah berjalan pada Cloudflare Workers dan menggunakan Neon PostgreSQL. File privat pengguna disimpan di Neon Object Storage.

## Lingkungan dan keselamatan

- `wrangler.toml` pada branch fitur ini menargetkan Worker TEST `kerjamudah-api-test`.
- Database dan kredensial Storage TEST harus terpisah dari produksi.
- Jangan mengganti nama Worker TEST menjadi `kerjamudah-api` atau melakukan deployment produksi dari branch ini.
- Deployment TEST dilakukan secara manual melalui GitHub Actions.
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

Periksa implementasi di `src/index.js` untuk kontrak request/response terbaru sebelum mengintegrasikan klien baru.

## Pengujian

Jalankan pemeriksaan statis:

```sh
npm install
npm run check
```

Workflow **KerjaMudah API checks** menjalankan pemeriksaan pada push dan pull request. Workflow **KerjaMudah isolated test Worker validation and deployment** hanya dijalankan manual dan menargetkan Worker TEST.

Pemeriksaan statis berjalan pada push dan pull request. Smoke test dan 22 skenario E2E dijalankan oleh workflow deployment TEST setelah Worker TEST berhasil diperbarui. E2E belum dinyatakan lulus untuk commit yang memuat upload foto jasa sampai deployment TEST terbaru berhasil.

Belum boleh dianggap lulus:
- GPS/reverse geocoding dari perangkat nyata.
- Moderasi positif menggunakan akun admin TEST.
- Pemesanan valid dengan layanan yang telah dipublikasikan dan siklus status sampai selesai.
- Penerimaan pembayaran, refund, payout, dan webhook provider.
- Pengujian produksi dan penerimaan pengguna akhir.

## Deployment

Jalankan deployment TEST hanya melalui workflow manual setelah memastikan branch yang dipilih benar. Jangan melakukan deployment produksi tanpa persetujuan eksplisit dan checklist rilis yang telah diverifikasi.

## Belum siap menerima transaksi sungguhan

Payment gateway, split settlement, webhook terverifikasi, refund, payout, verifikasi kontak, pemulihan akun, rate limiting, perlindungan penyalahgunaan, audit log lengkap, serta peninjauan hukum dan privasi harus diselesaikan sebelum peluncuran publik.
