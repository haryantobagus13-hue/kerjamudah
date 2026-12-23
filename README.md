# KerjaMudah

KerjaMudah adalah aplikasi sosial untuk menemukan pekerjaan, menawarkan jasa dan keterampilan, serta berbagi informasi dan pengalaman kerja. Antarmuka dirancang dengan pendekatan media sosial berwarna ungu-putih, dengan feed sebagai halaman utama.

## Arsitektur yang digunakan

- **Frontend:** PWA/web responsif di Cloudflare Pages.
- **Backend:** Cloudflare Workers.
- **Database:** Neon PostgreSQL.
- **Penyimpanan file:** Neon Object Storage (bucket privat untuk file pengguna).
- **Source code:** GitHub.

Cloudflare D1 dan Cloudflare R2 bukan bagian dari arsitektur proyek ini.

## Status pengerjaan

**Sumber pengerjaan aktif:** branch `feat/social-purple-redesign`, berbasis hasil merge PR [#3 — KerjaMudah Social Redesign](https://github.com/haryantobagus13-hue/kerjamudah/pull/3) ke `main`.

- PR #3 telah digabung ke `main` melalui squash merge pada 23 Desember 2026.
- Commit merge: `7f68fe0a3e111816729969f3e24b07a3efee1905`.
- Perubahan lanjutan dan deployment tetap dibatasi pada lingkungan TEST. Workflow deployment hanya menargetkan Worker `kerjamudah-api-test`; produksi bukan target.
- Pada commit terbaru `e5d1424d857ebc3dc617775a3e28d2da3dd55eaf` (23 Desember 2026), pemeriksaan API, browser, deployment TEST Worker, dan build APK debug kembali lulus. Hasil ini hanya berlaku untuk commit tersebut.
- Branch lama dan PR #2 bukan lagi sumber pengerjaan aktif.

### Pemeriksaan yang sudah terkonfirmasi

Pada commit tersebut, GitHub Actions berhasil menjalankan:

- Pemeriksaan API TEST, termasuk verifikasi environment/CORS, alur autentikasi QA, profil dan privasi data, pertemanan, blokir/laporan, verifikasi akun, postingan tersimpan/draf, preferensi notifikasi, sesi dan keamanan akun, moderasi, ekspor/pengajuan penghapusan akun, serta endpoint CV khusus yang harus sudah tidak tersedia.
- Validasi backend dan konfigurasi Wrangler, deployment Worker TEST, serta rangkaian API checks setelah deployment.
- Browser Playwright pada preview, termasuk feed/filter, komposer, Jelajahi, profil, pertemanan, blokir/laporan, retry chat dengan ID idempotensi yang sama, penyimpanan, preferensi notifikasi, pusat keamanan, dan responsivitas 320–1440 piksel.
- Build debug APK, pemeriksaan identitas paket dan izin kamera/lokasi, pemasangan serta peluncuran di Android emulator; tombol Back menampilkan dialog konfirmasi keluar dan pembatalan menjaga aplikasi tetap berjalan.

Pengujian browser memakai data tiruan untuk mensimulasikan interaksi UI; API checks memakai satu akun admin QA dan membuktikan handshake WebSocket terautentikasi, bukan pengiriman pesan lintas dua akun. Chat menggunakan WebSocket Cloudflare Durable Objects dengan polling 30 detik sebagai fallback. Hasil ini **belum membuktikan seluruh fitur aplikasi telah berfungsi di penggunaan nyata** dan bukan pengganti pengujian dua akun TEST, media/lokasi dengan perangkat nyata, maupun pengujian Android pada APK terbaru. Status online/terakhir aktif dan push native saat aplikasi tertutup belum tersedia.

### Belum dinyatakan lulus

Hal-hal berikut masih harus diperiksa pada versi terbaru branch ini sebelum aplikasi dinyatakan siap:

- Audit seluruh alur sosial: feed, jenis postingan, komentar, suka, simpan, bagikan, ikuti, dan profil publik.
- Audit Jelajahi, pencarian pengguna, serta alur mengikuti dan membuka profil.
- Audit chat dua arah menggunakan sedikitnya dua akun TEST, termasuk foto, video, file, lokasi, status pesan, dan penanganan pesan gagal.
- Audit notifikasi, preferensi notifikasi, serta keamanan dan privasi data.
- Audit validasi input, hak akses, sesi login/logout, dan perlindungan endpoint.
- Pengujian browser/responsivitas pada ukuran layar utama dan pemeriksaan error JavaScript.
- Pengujian dua akun TEST sungguhan untuk follow/pertemanan, pesan WebSocket dua arah, status baca, blokir/laporan, notifikasi, dan privasi lintas akun.
- Pengujian kamera, GPS/lokasi, unggah foto/video/file, izin runtime, dan kestabilan pada HP Android nyata.
- APK yang dihasilkan saat ini adalah **debug APK**, bukan APK release yang ditandatangani untuk distribusi publik. Build debug lama atau APK debug tidak boleh dianggap sebagai APK rilis.
- Pemeriksaan optimasi ukuran APK, izin Android, performa, dan kesiapan rilis.

### Keputusan desain yang berlaku

- Aplikasi menggunakan konsep media sosial ungu-putih dengan feed sebagai halaman awal.
- Navigasi utama mencakup Beranda, Jelajahi, Pesan, dan Profil; tidak menggunakan tab Aktivitas terpisah.
- Postingan mencakup lowongan/cari pekerja, cari jasa, tawarkan keahlian, serta informasi atau pengalaman kerja.
- Chat menjadi jalur komunikasi langsung dan dapat dibuka dari postingan, Jelajahi, maupun profil.
- Tidak ada fitur CV khusus/penyimpanan CV tersendiri. Dokumen atau CV dapat dikirim sebagai lampiran melalui chat.
- Informasi pribadi seperti email, nomor telepon, dan dokumen privat tidak boleh ditampilkan pada profil publik tanpa izin pemilik.

## Lingkungan

- Worker TEST: `kerjamudah-api-test`.
- Worker produksi: `kerjamudah-api`. Jangan deploy ke Worker produksi selama pengerjaan dan pengujian tanpa persetujuan eksplisit.
- Database TEST menggunakan branch Neon terpisah dari produksi.
- Preview frontend: [feat-social-purple-redesign.kerjamudah.pages.dev](https://feat-social-purple-redesign.kerjamudah.pages.dev).

## Model bisnis yang direncanakan

- Komisi platform, paket premium, promosi unggulan, dan iklan masih merupakan rencana bisnis; jangan menganggap penagihan atau monetisasi sudah aktif.
- Jangan menerima pembayaran sungguhan melalui fitur yang belum terhubung ke penyedia pembayaran yang sesuai. Pembayaran, webhook, refund, dan payout harus diuji melalui sandbox serta ditinjau dari sisi hukum dan keamanan sebelum peluncuran.

## Menjalankan proyek

Frontend berada di `frontend/`. Backend Worker berada di `worker/`.

Untuk menjalankan pemeriksaan backend:

```sh
cd worker
npm install
npm run check
```

Untuk deployment TEST, gunakan workflow GitHub Actions yang sesuai dan pastikan branch yang dipilih adalah `feat/social-purple-redesign`. Jangan menjalankan deployment dengan konfigurasi produksi selama tahap pengembangan ini.

## Keamanan rahasia

Simpan `DATABASE_URL`, `JWT_SECRET`, kredensial Neon Storage, dan `CLOUDFLARE_API_TOKEN` hanya sebagai secrets atau environment bindings yang sesuai. Jangan commit nilai rahasia ke GitHub atau menaruhnya di frontend.

Gunakan kredensial Neon Storage terpisah untuk TEST dan produksi. Bucket file pengguna harus tetap privat; simpan object key di database, bukan URL bertanda tangan yang kedaluwarsa.
