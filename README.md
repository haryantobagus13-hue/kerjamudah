# KerjaMudah

KerjaMudah adalah marketplace pekerjaan dan jasa yang dibangun untuk digunakan melalui browser di HP, tablet, laptop, dan komputer, dengan rencana APK Android setelah versi web stabil.

## Arsitektur yang digunakan

- **Frontend:** PWA/web responsif di Cloudflare Pages.
- **Backend:** Cloudflare Workers.
- **Database:** Neon PostgreSQL.
- **Penyimpanan file:** Neon Object Storage (bucket privat untuk file pengguna).
- **Source code:** GitHub.

Cloudflare D1 dan Cloudflare R2 bukan bagian dari arsitektur proyek ini.

## Status pengerjaan

Pengerjaan aktif berada di branch `feat/profile-ui-foundation` dan Pull Request #2 masih terbuka. Perubahan branch ini belum digabung ke branch produksi. Jangan menganggap kode pada branch fitur sebagai rilis produksi.

Yang sudah memiliki implementasi dan bukti pengujian otomatis di Worker TEST:
- Registrasi, login, autentikasi dan pembaruan profil.
- Kategori dan pencarian lowongan.
- Pembuatan lowongan, pelamaran, pengelolaan pelamar dan perubahan status lamaran.
- Upload CV PDF privat, tautan unduh bertanda tangan, dan pemeriksaan kepemilikan.
- Pengajuan layanan jasa, penyimpanan alamat dan koordinat, upload foto contoh jasa ke Neon Object Storage privat, tautan foto bertanda tangan, serta pembatasan akses moderasi.
- Riwayat pesanan dan penolakan akses terhadap perubahan status yang tidak sah.

Suite E2E saat ini memuat 22 pemeriksaan. Pada commit terbaru, pemeriksaan sintaks, `npm run check`, dan Wrangler dry-run berhasil. E2E terbaru berhenti pada pengujian upload foto jasa karena TEST Worker yang sedang aktif belum memuat endpoint baru; deployment TEST belum dijalankan. Karena itu, hasil E2E lengkap belum dapat dinyatakan lulus. Alur pesanan jasa yang berhasil sampai selesai, moderasi menggunakan akun admin sungguhan, GPS melalui perangkat nyata, upload foto profil melalui browser, dan pengujian lintas perangkat masih perlu diverifikasi.

## Lingkungan

- Worker TEST: `kerjamudah-api-test` — `https://kerjamudah-api-test.haryantobagus13.workers.dev`.
- Worker produksi: `kerjamudah-api`. Jangan deploy ke Worker ini selama pengerjaan dan pengujian branch fitur tanpa persetujuan eksplisit.
- Database TEST menggunakan branch Neon terpisah dari produksi.
- Preview frontend menggunakan Cloudflare Pages.

Deployment Worker TEST dijalankan secara manual melalui GitHub Actions workflow **KerjaMudah isolated test Worker validation and deployment**. Workflow **KerjaMudah API checks** menjalankan pemeriksaan kode otomatis pada push dan pull request. Workflow deployment TEST memeriksa nama Worker agar hanya target TEST yang digunakan.

## Fitur yang masih perlu diselesaikan atau diverifikasi

- Uji GPS dan reverse geocoding langsung dari browser perangkat.
- Deployment ulang Worker TEST untuk memuat endpoint upload foto jasa, lalu jalankan ulang E2E lengkap.
- Uji upload, penggantian, dan penghapusan foto profil serta foto contoh jasa.
- Uji akun admin TEST untuk moderasi positif (publish/reject).
- Uji siklus pesanan jasa valid dari permintaan sampai selesai.
- Lengkapi panel admin, chat, notifikasi, pembayaran, refund, dan payout sesuai tahap rencana.
- Uji responsivitas, sinkronisasi lintas perangkat, keamanan, privasi, dan pemulihan akun.
- Siapkan PWA rilis dan APK Android setelah pengujian selesai.

## Model bisnis yang direncanakan

- Komisi platform: 10% per pesanan selesai; penagihan otomatis belum aktif.
- Paket premium penyedia: Rp15.000/bulan; belum aktif.
- Promosi unggulan: Rp30.000/bulan; belum aktif.
- Iklan ditunda sampai trafik memadai.

Jangan menerima pembayaran sungguhan melalui fitur yang belum terhubung ke penyedia pembayaran yang sesuai. Pembayaran, webhook, refund, dan payout harus diuji melalui sandbox dan ditinjau dari sisi hukum serta keamanan sebelum peluncuran.

## Menjalankan proyek

Frontend berada di `frontend/`. Backend Worker berada di `worker/`.

Untuk menjalankan pemeriksaan backend:

```sh
cd worker
npm install
npm run check
```

Untuk deployment TEST, gunakan workflow manual di GitHub Actions setelah memeriksa branch yang dipilih. Jangan menjalankan `wrangler deploy` dengan konfigurasi produksi selama tahap pengembangan ini.

## Keamanan rahasia

Simpan `DATABASE_URL`, `JWT_SECRET`, kredensial Neon Storage, dan `CLOUDFLARE_API_TOKEN` hanya sebagai secrets atau environment bindings yang sesuai. Jangan commit nilai rahasia ke GitHub atau menaruhnya di frontend.

Gunakan kredensial Neon Storage terpisah untuk TEST dan produksi. Bucket file pengguna harus tetap privat; simpan object key di database, bukan URL bertanda tangan yang kedaluwarsa.
