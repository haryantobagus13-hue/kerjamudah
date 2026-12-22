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
- Formulir layanan lokal kini memiliki peta OpenStreetMap dengan pin yang dapat dipindahkan atau dipilih melalui sentuhan/klik; koordinat GPS, alamat reverse geocoding, dan alamat yang diedit manual disimpan bersama layanan.
- Riwayat pesanan dan penolakan akses terhadap perubahan status yang tidak sah.
- Chat berbasis pesanan antara pelanggan dan penyedia, dengan pemeriksaan kepemilikan/partisipasi.
- Notifikasi dalam aplikasi untuk pesan baru, permintaan/perubahan status pesanan, dan lamaran pekerjaan.
- Ulasan pelanggan setelah pesanan selesai, satu ulasan per pesanan, validasi rating 1–5, dan ringkasan rating penyedia pada daftar jasa.

Suite E2E memuat 23 pemeriksaan dan seluruhnya lulus pada Worker TEST di commit `a3b6937819b2247c5197b1f97db61aed8c2a8d78` (22 Desember 2026). Pemeriksaan mencakup autentikasi, profil, upload privat avatar/CV/foto jasa, lowongan dan lamaran, notifikasi lamaran/status beserta status baca notifikasi dan kepemilikan, kontrol akses, validasi ulasan, serta penolakan akses chat/pesanan yang tidak sah. Skenario positif moderasi admin, siklus pesanan penuh, pertukaran chat dua arah, dan ulasan setelah pesanan selesai dilewati karena secret akun admin TEST belum dikonfigurasi; bagian ini belum dinyatakan lulus. APK Android debug berhasil dikompilasi ulang pada commit `f02c39b70df625792f61cb12fe07cf04b9661a4f` melalui GitHub Actions menggunakan Capacitor 8, Java 21, Node 22, dan Android SDK 36. Artefak debug tersimpan di workflow run `51000350916`; ini belum merupakan APK rilis bertanda tangan dan belum diuji instalasi pada perangkat Android nyata. Workflow browser preview Playwright telah lulus pada halaman beranda, lowongan, login, daftar, dan admin. Pengujian memeriksa responsivitas pada lebar 360, 390, 768, 1024, dan 1440 piksel, daftar lowongan/kategori, tombol tampilkan kata sandi, serta tidak adanya error JavaScript yang tidak tertangani. Pemeriksaan pertama menemukan overflow horizontal 8 piksel di header beranda pada lebar 360 piksel; CSS sudah diperbaiki dan pengujian ulang lulus. Pengujian langsung GPS, peta, upload foto profil di perangkat nyata, sinkronisasi lintas perangkat, dan alur pesanan/admin positif masih belum selesai.

## Lingkungan

- Worker TEST: `kerjamudah-api-test` — `https://kerjamudah-api-test.haryantobagus13.workers.dev`.
- Worker produksi: `kerjamudah-api`. Jangan deploy ke Worker ini selama pengerjaan dan pengujian branch fitur tanpa persetujuan eksplisit.
- Database TEST menggunakan branch Neon terpisah dari produksi.
- Preview frontend menggunakan Cloudflare Pages.

Push perubahan backend pada branch pengembangan memicu workflow **KerjaMudah isolated test Worker validation and deployment**: konfigurasi memeriksa nama Worker, lalu hanya Worker TEST yang dideploy, kemudian smoke test dan E2E dijalankan. Workflow **KerjaMudah API checks** memeriksa backend dan sintaks seluruh JavaScript frontend pada push dan pull request. Deployment TEST diserialkan agar proses lama tidak menimpa versi baru. Pada commit `b558c93d`, kedua workflow push dan workflow pull request berhasil; Worker TEST versi terbaru berhasil dideploy dan 21 pemeriksaan E2E lulus.

## Fitur yang masih perlu diselesaikan atau diverifikasi

- Uji interaksi peta pin, GPS, reverse geocoding, dan izin lokasi langsung dari browser perangkat (implementasi peta sudah ditambahkan; belum diklaim lulus uji perangkat nyata).
- Uji upload, penggantian, dan penghapusan foto profil serta foto contoh jasa.
- Uji akun admin TEST untuk moderasi positif (publish/reject).
- Uji siklus pesanan jasa valid dari permintaan sampai selesai.
- Uji login admin TEST, moderasi publish/reject, serta siklus pesanan penuh. Tambahkan akun admin TEST khusus melalui GitHub Actions secrets `ADMIN_TEST_EMAIL` dan `ADMIN_TEST_PASSWORD` agar skenario positif otomatis dijalankan.
- Uji visual chat, notifikasi, dan akses percakapan pada dua akun berbeda.
- Integrasikan pembayaran, refund, dan payout hanya setelah mitra pembayaran dan alur bisnis disetujui; fitur tersebut belum aktif.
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
