### Status terbaru — Diagnostik login Google dan identitas akun (25 Desember 2026)
- Halaman login kini menampilkan email akun Google yang dipilih setelah Firebase mengembalikan identitas/token, sebelum aplikasi meminta Worker membuat sesi KerjaMudah.
- Jika pemulihan hasil login Google Android tertunda gagal, pesan kesalahan sekarang ditampilkan kepada pengguna; sebelumnya sebagian kegagalan hanya tercatat di console sehingga layar tampak diam.
- Respons HTTP 402 dan 5xx dari backend diberi pesan khusus agar jelas bahwa autentikasi Google bisa berhasil di Firebase tetapi sesi KerjaMudah belum berhasil dibuat oleh server/database.
- Perubahan hanya pada `frontend/auth.js`; tidak mengubah login email, profil, Feed, data akun, Firebase config, Worker, atau database.
- Perbaikan provisioning pendaftaran idempotent masih di PR #9 dan belum diterapkan. Neon project KerjaMudah sedang terkena batas kuota, sehingga pengujian login yang memerlukan database dan penerapan migrasi `firebase_uid` harus menunggu koneksi database pulih.
- Setelah kuota pulih: uji Google login web dan APK fisik, pastikan email yang tampil sama dengan akun yang dipilih, verifikasi `/api/me` mengembalikan akun yang sama, lalu uji pendaftaran ulang setelah kegagalan provisioning. Jangan deploy perubahan Worker yang memerlukan kolom `firebase_uid` sebelum migrasi TEST berhasil diverifikasi.
- Perubahan kode didorong ke `main`; pemeriksaan otomatis dan deployment masih perlu dipastikan dari hasil workflow.

# CATATAN PROGRES KERJAMUDAH

### Status terbaru — Feed tanpa batas 5 postingan (25 Desember 2026)
- Batas pemuatan Feed yang sebelumnya diubah menjadi 5 postingan telah dihapus pada aplikasi sosial aktif (`frontend/app-v2.js`).
- Feed sekarang mengambil postingan dalam halaman berukuran 20 dari API, lalu otomatis meminta halaman berikutnya saat pengguna mendekati bagian bawah Feed (infinite scroll). Angka 20 hanya ukuran satu permintaan, bukan batas total postingan.
- Postingan yang sudah tampil dijaga agar tidak dimasukkan kembali; filter kategori tetap memulai pemuatan sesuai kategori yang dipilih.
- Jeda sambutan login 5 detik tetap dipertahankan. Selama jeda, aplikasi mengambil data Feed awal dan mulai menyiapkan Beranda di balik layar; jika pengambilan data belum selesai dalam waktu persiapan, Beranda tetap mulai dimuat agar layar tidak tertahan.
- Pemrosesan foto/video yang sudah ada, termasuk pemuatan media saat mendekati viewport dan kontrol pemutaran, dipertahankan. Tidak ada perubahan desain Feed, fitur postingan, API Worker, database, atau data akun.
- Perubahan kode sudah dikirim ke branch `main`; belum dinyatakan lulus uji runtime/APK. Perlu verifikasi pemuatan awal, infinite scroll, filter, deduplikasi, prefetch login, dan pemuatan foto/video.

Dokumen ini adalah catatan progres berjalan. Perbarui setelah pekerjaan bermakna; pertahankan keputusan arsitektur dan perlindungan data yang masih berlaku.

- Repository: https://github.com/haryantobagus13-hue/kerjamudah
- Branch: main
- Tanggal: 25 Desember 2026.

### Status terbaru — Pembersihan dan perlindungan sesi login (25 Desember 2026)
- Audit menemukan penyebab risiko logout palsu: refresh token hanya berlaku sekali dan diputar di server; dua tab yang memperbarui token bersamaan dapat membuat satu tab menerima 401 sebelum tab pemenang selesai menyimpan token baru.
- Penanganan 401 diberi jeda pemeriksaan ulang dan membandingkan token terbaru sebelum sesi lokal dihapus. Sesi hanya dibersihkan bila token benar-benar tidak berubah setelah pemeriksaan ulang.
- Menghapus kondisi SQL duplikat pada validasi refresh token; tidak mengubah aturan pencabutan sesi maupun data akun.
- Kode refresh berkala, pemulihan saat tab aktif kembali, validasi sesi, dan logout manual dipertahankan karena masing-masing menangani kondisi berbeda. Tidak menghapus mekanisme autentikasi yang masih dibutuhkan.
- Login Google web redirect dan Android native tetap dipertahankan; tidak ada perubahan kredensial Firebase/OAuth atau keystore.
- Belum menyatakan masalah selesai sebelum pengujian lintas-tab, reload, jaringan terputus, logout manual, Google web, dan Google APK lulus.
- Lindungi database, akun produksi, Worker produksi, konfigurasi OAuth, dan keystore Android permanen.
