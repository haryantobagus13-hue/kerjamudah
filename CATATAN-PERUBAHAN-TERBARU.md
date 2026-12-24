# CATATAN PROGRES KERJAMUDAH

Dokumen ini adalah catatan progres berjalan. Perbarui setelah pekerjaan bermakna; pertahankan keputusan arsitektur dan perlindungan data yang masih berlaku.

- Repository: https://github.com/haryantobagus13-hue/kerjamudah
- Branch: main
- Tanggal: 25 Desember 2026.

### Status terbaru — Pendaftaran dan stabilitas sesi
- Formulir Daftar dirapikan menjadi Nama Lengkap, Email, Kata Sandi, dan Konfirmasi Kata Sandi; nomor HP serta panduan lama dihapus. Validasi nama, email, panjang sandi, dan kecocokan konfirmasi tetap berjalan.
- Email yang sudah terdaftar ditolak dengan arahan ke halaman Masuk, bukan otomatis diproses sebagai login.
- Tampilan Daftar memakai panel ungu-putih transparan yang terpusat dan responsif. Halaman Login tidak diubah.
- Refresh token lintas-tab diperkuat untuk mencegah respons 401 dari token lama menghapus sesi yang baru saja diperbarui.
- Alur Google web redirect dan Google native Android dipertahankan terpisah. Uji Google native pada perangkat fisik dan deploy produksi belum dinyatakan lulus.
- Lindungi data akun, database, Worker produksi, konfigurasi OAuth, dan keystore Android permanen. Jangan mengganti kredensial atau menghapus sesi kecuali pengguna logout atau server memastikan sesi dicabut.
