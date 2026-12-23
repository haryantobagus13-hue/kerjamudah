# KerjaMudah — Audit Kesiapan APK

Status audit: pengerjaan pada branch `feat/social-purple-redesign` dan Neon TEST branch `kerjamudah-test-api` saja.

## Sudah tersedia atau baru diterapkan

- Feed empat jenis postingan, filter jenis/lokasi/kota, pencarian pengguna dan keterampilan.
- Relasi pertemanan terpisah dari follow; profil publik dan pengaturan visibilitas data.
- Blokir dan laporan pengguna; laporan postingan dengan referensi konten untuk moderasi admin.
- Simpan postingan, koleksi simpanan khusus per akun, dan halaman Postingan Disimpan.
- Pengaturan preferensi notifikasi dalam aplikasi untuk suka, komentar, pesan, pertemanan, pengikut, dan pembaruan sistem; beberapa jenis notifikasi kini mengikuti preferensi penerima.
- Pusat keamanan sesi: daftar perangkat/sesi, metadata user-agent dan hash IP, cabut satu sesi, cabut semua sesi lain, serta riwayat masuk/pencabutan tanpa menyimpan IP mentah, serta notifikasi saat terdeteksi tanda tangan browser/perangkat baru.
- Chat: pencarian isi pesan, penandaan pesan penting per pengguna, daftar pesan penting, balasan ke pesan tertentu, indikator terkirim/dibaca, dan tombol coba kirim ulang untuk pesan teks yang gagal.
- Statistik postingan pemilik: tayangan unik per pengguna per hari, suka, dan komentar.
- Rekomendasi pengguna berbasis aktivitas, koneksi bersama, status verifikasi, dan postingan keahlian.
- Moderasi admin: sembunyikan postingan yang dilaporkan dan kirim peringatan akun; riwayat peringatan dapat dilihat pemilik akun.
- Draf postingan tersimpan di akun dan dapat dimuat kembali.
- Ekspor data akun dalam JSON dengan batas jumlah data yang dinyatakan di respons.
- Permintaan penghapusan akun dengan konfirmasi kata sandi, masa tunggu 30 hari, pembatalan saat masih pending, dan antrean pemeriksaan admin.
- Indikator koneksi internet/server.
- Percobaan ulang unggahan sementara dengan ID unggahan stabil untuk menghindari objek duplikat.
- Input terpisah untuk kamera dan galeri pada foto profil, komposer postingan, dan chat.
- Lampiran chat diperluas ke PDF, teks, CSV, RTF, DOC/DOCX, XLS/XLSX, PPT/PPTX, gambar, dan video dengan validasi MIME/magic bytes.
- Android build workflow memeriksa izin GPS dan kamera.
- Pengujian API/browser ditambah untuk fitur baru; pemeriksaan sintaks JavaScript juga diperluas.

## Sudah diuji dan dikonfirmasi pengguna

- Chat dua akun: pengiriman dan penerimaan pesan lintas akun sudah berhasil diuji pengguna.
- Kamera dan GPS/lokasi pada HP: sudah berhasil diuji pengguna.
- Media: unggah, thumbnail, pemutaran, dan alur file sudah berhasil diuji pengguna.



## Batasan fitur tambahan yang masih harus diuji

- Preferensi notifikasi mengendalikan notifikasi dalam aplikasi pada beberapa alur yang sudah dihubungkan; seluruh tipe notifikasi harus diaudit sebelum dianggap konsisten. Push saat aplikasi tertutup tetap memerlukan FCM.
- Statistik tayangan menghitung pengguna yang masuk dan unik per hari; bukan jumlah impression mentah, bukan analitik anonim, dan belum menyediakan grafik periode.
- Rekomendasi pengguna memakai sinyal komunitas yang tersedia; personalisasi keterampilan/kota masih perlu evaluasi kualitas dan kontrol privasi.
- Chat memakai WebSocket terautentikasi melalui Cloudflare Durable Objects; polling 30 detik menjadi fallback saat WebSocket terputus. Status Online/Offline di header chat sudah diterapkan dan lulus uji API serta browser di TEST. Status ini menunjukkan koneksi chat aktif, bukan riwayat terakhir aktif. Push native saat aplikasi tertutup tetap memerlukan FCM. Lampiran yang gagal unggah masih perlu dipilih ulang; tombol coba ulang saat ini untuk pesan teks.

## Belum boleh dinyatakan selesai

1. **Push notification ketika aplikasi tertutup:** pusat notifikasi dalam aplikasi sudah ada, tetapi push native belum aktif. Memerlukan proyek Firebase/FCM, file konfigurasi Android, kredensial pengiriman server, dan secret pada GitHub/Cloudflare.
2. **Penghapusan data akun sepenuhnya:** permintaan, masa tunggu, pembatalan, dan antrean persetujuan admin sudah ada. Namun belum ada proses terjadwal yang menghapus/menganonimkan seluruh data. Sebelum dibuat, perlu kebijakan retensi untuk chat, transaksi, ulasan, laporan, dan media. Data QA tidak boleh ikut terhapus.
3. **OTP email/nomor HP:** belum diaktifkan. Perlu memilih penyedia email/SMS dan menyiapkan kredensial serta aturan pembatasan percobaan; jangan menganggap verifikasi manual akun sebagai OTP.
4. **Rilis publik:** workflow saat ini menghasilkan APK debug TEST. APK rilis memerlukan keystore/signing, versi rilis, kebijakan privasi/ketentuan final, serta pemeriksaan Play Store.
5. **Pemeriksaan akhir APK terbaru:** setelah build terbaru selesai, pasang APK tersebut dan verifikasi indikator Online/Offline pada dua akun/perangkat. Pengujian sebelumnya oleh pengguna untuk chat, kamera/GPS, dan media sudah dinyatakan berhasil.



## Aturan lingkungan

- Jangan deploy ke Worker produksi atau database default/parent.
- Migrasi di atas hanya diterapkan pada branch Neon TEST `br-lucky-lab-bii9f8j2`.
- Jangan menghapus data QA atau menjalankan pembersihan massal.
- Jangan merge PR #5 atau mengubah produksi tanpa persetujuan eksplisit pemilik.
