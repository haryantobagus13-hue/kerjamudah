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

**Sumber pengerjaan aktif:** branch `feat/social-purple-redesign`, melalui Pull Request [#3 — KerjaMudah Social Redesign](https://github.com/haryantobagus13-hue/kerjamudah/pull/3).

- PR #3 masih berstatus draft dan belum digabung ke `main`.
- Commit terakhir yang tercatat saat pembaruan status ini: `1200156b5b47b94089fe8a7a05fcdd3ad6256456`.
- Perubahan dan validasi dilakukan pada lingkungan TEST. Produksi tidak menjadi target deployment dalam tahap ini.
- Branch lama dan PR #2 bukan lagi sumber pengerjaan aktif.

### Pemeriksaan yang sudah terkonfirmasi

Pada commit tersebut, pemeriksaan **API checks** dan validasi/deployment **isolated TEST Worker** di GitHub Actions tercatat berhasil.

Hasil ini hanya membuktikan workflow pemeriksaan backend dan validasi Worker TEST yang dijalankan pada commit tersebut berhasil. Hasil tersebut **belum membuktikan seluruh fitur aplikasi telah berfungsi**, dan bukan pengganti pengujian browser menyeluruh, pengujian dua akun, maupun pengujian perangkat Android nyata.

### Belum dinyatakan lulus

Hal-hal berikut masih harus diperiksa pada versi terbaru branch ini sebelum aplikasi dinyatakan siap:

- Audit seluruh alur sosial: feed, jenis postingan, komentar, suka, simpan, bagikan, ikuti, dan profil publik.
- Audit Jelajahi, pencarian pengguna, serta alur mengikuti dan membuka profil.
- Audit chat dua arah menggunakan sedikitnya dua akun TEST, termasuk foto, video, file, lokasi, status pesan, dan penanganan pesan gagal.
- Audit notifikasi, preferensi notifikasi, serta keamanan dan privasi data.
- Audit validasi input, hak akses, sesi login/logout, dan perlindungan endpoint.
- Pengujian browser/responsivitas pada ukuran layar utama dan pemeriksaan error JavaScript.
- Pengujian kamera, GPS/lokasi, unggah media, navigasi Android, dan kestabilan pada perangkat nyata.
- Build APK terbaru dari commit branch ini, instalasi, dan pengujian manual di Android. Build lama atau APK debug tidak boleh dianggap sebagai APK rilis.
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
