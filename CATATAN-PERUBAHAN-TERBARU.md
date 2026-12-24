# CATATAN PROGRES KERJAMUDAH

### Status terbaru — Layar sambutan setelah login (25 Desember 2026)
- Login dan Beranda tetap berupa halaman terpisah; halaman Login yang disetujui tidak diubah.
- Setelah login berhasil dan diarahkan ke Beranda, tampil layar sambutan selama 5 detik dengan logo KerjaMudah, teks sambutan, ilustrasi sosial bertema kesuksesan/gedung kota dengan aksen emas, dan indikator progres ungu-putih.
- Selama layar tampil, 20 postingan Feed diminta di latar belakang dan hasilnya digunakan saat Feed pertama kali dirender untuk mengurangi permintaan berulang. Jika prefetch gagal atau lambat, Beranda tetap memuat melalui alur normal.
- Penanda layar sambutan hanya berlaku sekali setelah login berhasil (termasuk Google Login), bukan saat reload atau kunjungan biasa ke Beranda.
- Cache PWA dinaikkan versinya agar browser/APK tidak terus memakai berkas app lama dari cache lama.
- Belum dinyatakan teruji sampai workflow dan pengujian login nyata memastikan jeda, Feed, Back Android, serta pemulihan sesi berjalan benar.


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

