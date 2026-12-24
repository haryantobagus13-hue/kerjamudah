### Status terbaru — Pemulihan pendaftaran email/Firebase (25 Desember 2026)
- Menambahkan pemetaan UID Firebase unik pada akun KerjaMudah melalui migrasi aditif; akun dan sesi lama tidak dihapus atau diubah massal.
- Endpoint pendaftaran idempotent: UID Firebase yang sama dapat mengulang permintaan setelah gangguan tanpa membuat profil ganda, lalu memperoleh sesi.
- Akun lama tanpa UID hanya dapat ditautkan jika kata sandi KerjaMudah yang sudah tersimpan cocok; UID berbeda atau kata sandi yang tidak cocok ditolak.
- Jika Firebase sudah membuat identitas tetapi provisioning KerjaMudah gagal, halaman Daftar mencoba masuk ke identitas Firebase yang sudah ada dengan kredensial yang sama, lalu melanjutkan provisioning.
- Kode dan migrasi dibuat di branch perbaikan; belum diterapkan ke database TEST/production atau Worker. Tidak ada akun, data, atau konfigurasi produksi yang diubah.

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
