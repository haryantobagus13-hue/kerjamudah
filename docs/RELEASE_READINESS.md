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

## Sudah ada sebelumnya dan tetap harus diuji ulang

- Login/registrasi, sesi persisten, ubah kata sandi, profil, dan foto profil.
- Chat langsung per pasangan pengguna, lampiran, berbagi lokasi, dan penanda pesan belum dibaca.
- Notifikasi dalam aplikasi, notifikasi pertemanan, suka, komentar, dan pesan.
- Verifikasi akun manual dan antrean moderasi admin.
- Alur lowongan/jasa lama yang masih relevan dengan spesifikasi final.

## Batasan fitur tambahan yang masih harus diuji

- Preferensi notifikasi mengendalikan notifikasi dalam aplikasi pada beberapa alur yang sudah dihubungkan; seluruh tipe notifikasi harus diaudit sebelum dianggap konsisten. Push saat aplikasi tertutup tetap memerlukan FCM.
- Statistik tayangan menghitung pengguna yang masuk dan unik per hari; bukan jumlah impression mentah, bukan analitik anonim, dan belum menyediakan grafik periode.
- Rekomendasi pengguna memakai sinyal komunitas yang tersedia; personalisasi keterampilan/kota masih perlu evaluasi kualitas dan kontrol privasi.
- Chat kini memakai WebSocket terautentikasi melalui Cloudflare Durable Objects; polling 30 detik hanya menjadi fallback saat WebSocket tidak tersambung. Pemeriksaan otomatis terbaru membuktikan handshake WebSocket, belum membuktikan pengiriman lintas dua akun secara end-to-end. Status online/terakhir aktif belum tersedia. Push native saat aplikasi tertutup tetap memerlukan FCM. Lampiran yang gagal unggah perlu dipilih ulang; tombol coba ulang saat ini untuk pesan teks.

## Belum boleh dinyatakan selesai

1. **Push notification ketika aplikasi tertutup:** pusat notifikasi dalam aplikasi sudah ada, tetapi push native belum aktif. Memerlukan proyek Firebase/FCM, `google-services.json`, kredensial pengiriman server, dan pengaturan secret pada GitHub/Cloudflare.
2. **Penghapusan data akun sepenuhnya:** saat ini tersedia permintaan, masa tunggu, pembatalan, dan review admin. Pipeline penghapusan/anonymisasi final belum dijalankan; perlu kebijakan retensi transaksi, chat, ulasan, dan media sebelum implementasi final. Tidak ada data QA yang dihapus.
3. **Verifikasi chat lintas akun:** handshake WebSocket terautentikasi sudah lulus pada API TEST. Pengiriman dan penerimaan pesan real-time oleh dua akun QA yang benar-benar login masih perlu diuji manual; browser mock tidak membuktikan pengiriman lintas akun. Status online dan push saat aplikasi tertutup belum tersedia.
4. **Uji izin kamera/GPS di HP fisik:** manifest dan alur input sudah disiapkan, tetapi izin dan perilaku kamera/GPS tetap perlu diuji pada perangkat nyata dan beberapa versi Android.
5. **Uji dua akun QA nyata:** alur pertemanan, follow, chat, file, notifikasi, laporan, dan privasi harus diuji lintas dua akun; browser mock tidak menggantikan pengujian backend dua akun.
6. **Rilis publik:** workflow saat ini menghasilkan APK debug TEST. APK rilis memerlukan keystore/signing, versi rilis, kebijakan privasi/ketentuan yang final, serta pemeriksaan Play Store.
7. **OTP email/nomor HP:** perubahan nomor HP tetap terkunci karena verifikasi OTP belum diaktifkan.

## Aturan lingkungan

- Jangan deploy ke Worker produksi atau database default/parent.
- Migrasi di atas hanya diterapkan pada branch Neon TEST `br-lucky-lab-bii9f8j2`.
- Jangan menghapus data QA atau menjalankan pembersihan massal.
- Jangan merge PR #3 tanpa persetujuan eksplisit pemilik.
