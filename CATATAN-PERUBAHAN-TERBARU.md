# CATATAN PROGRES KERJAMUDAH

### Status terbaru — Penghematan data Feed awal (25 Desember 2026)
- Jumlah postingan pada pemuatan awal Feed diubah dari 20 menjadi 5.
- Prefetch saat layar sambutan login juga dibatasi menjadi 5 postingan, agar permintaan awal lebih ringan dan hasil prefetch tetap bisa dipakai saat Beranda dibuka.
- Perubahan hanya mengatur jumlah postingan pada batch awal; tidak mengubah batas total postingan di server atau menghapus postingan lain.
- Layar sambutan 5 detik, pemisahan halaman Login/Beranda, serta mekanisme sesi tetap dipertahankan.
- Belum dinyatakan teruji sampai pemuatan Feed, filter kategori, dan perilaku saat prefetch gagal diperiksa.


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

