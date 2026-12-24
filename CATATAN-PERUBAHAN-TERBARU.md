# CATATAN PROGRES KERJAMUDAH

Dokumen ini adalah **satu-satunya catatan progres berjalan**. Setiap selesai satu pekerjaan, perbarui status di sini: pindahkan hasil yang sudah selesai ke bagian "Sudah selesai", hapus status lama yang sudah tidak berlaku, dan tulis pekerjaan tersisa di "Belum selesai". Jangan menumpuk catatan progres lama. Keputusan arsitektur dan aturan perlindungan yang masih berlaku harus tetap disimpan.

- Repository: https://github.com/haryantobagus13-hue/kerjamudah
- Branch kerja: `main`
- Head MAIN saat catatan ini diperbarui: `c8751b3af80393b3e66500079ab7ce2d82dc8988`
- Terakhir diperbarui: 24 Desember 2026
- Fokus aktif: audit dan integrasi Chat realtime ke shell aplikasi utama.
- Status rilis: belum dinyatakan siap; build/deploy terbaru belum diverifikasi dalam pekerjaan ini.

## 1. Posisi pekerjaan sekarang

### Sudah selesai
- Catatan progres ini dirapikan menjadi satu sumber status; entri progres lama yang berulang/tidak konsisten diganti dengan ringkasan terkini.
- Keputusan pengguna sudah dicatat: **WebSocket menjadi jalur realtime utama, renderer Chat/API tetap dipertahankan sebagai cadangan**.
- Audit awal frontend: `frontend/index.html` memuat `app-v2.js`; shell utama memiliki renderer Chat sendiri dan belum membuka WebSocket.
- Audit awal menemukan `frontend/chat.html` memuat `chat.js`; modul ini sudah memiliki WebSocket, polling fallback, reconnect, presence, pencarian pesan, pin pesan, lampiran, lokasi, dan idempotensi pengiriman.
- Audit awal backend: `worker/src/index.js` memiliki endpoint `/api/chat/realtime` dengan validasi upgrade, protokol, token, dan binding `CHAT_INBOX`.
- `worker/src/chat-inbox.js` menyediakan Durable Object inbox per pengguna dan broadcast event.
- `worker/src/social.js` menyimpan pesan di database, memakai `client_message_id` untuk mencegah duplikasi retry, membuat notifikasi/push, dan broadcast event.
- API daftar percakapan menyediakan `unread_count`; membuka percakapan menandai pesan masuk sebagai dibaca.
- `worker/src/advanced.js` menangani pencarian pesan dan pin/unpin.
- Konfigurasi TEST `worker/wrangler.toml` dan konfigurasi produksi `worker/wrangler.production.toml` sama-sama mendeklarasikan binding `CHAT_INBOX`. **Deklarasi file belum membuktikan konfigurasi sudah diterapkan pada Worker yang sedang berjalan.**
- Catatan perlindungan dan hasil audit sudah ditulis ke GitHub MAIN dan diverifikasi dengan fetch ulang.

### Belum selesai
1. Verifikasi status deployment Worker TEST dan produksi secara read-only, termasuk binding Durable Object dan migrasinya. Jangan deploy atau mengubah produksi sebelum kesiapan dibuktikan.
2. Tuntaskan audit route/API Chat: otorisasi percakapan, unggah dan akses lampiran, batas ukuran/jenis file, lokasi, status baca, presence, pin, pencarian, broadcast, serta retry/idempotensi.
3. Rancang satu coordinator Chat yang dapat dipakai shell utama: WebSocket sebagai transport utama, polling/API sebagai fallback, satu sumber state, sinkronisasi saat reconnect, dan hanya satu renderer aktif pada satu waktu.
4. Integrasikan Chat realtime ke shell utama tanpa menghilangkan renderer cadangan.
5. Uji end-to-end dengan dua akun nyata: kirim/terima pesan, pesan ganda, reconnect, unread badge, mark-as-read, foto, video, file, lokasi, pencarian, pin, dan kondisi offline.
6. Setelah pengganti terbukti berfungsi, bersihkan implementasi lama yang benar-benar duplikat beserta referensinya. Jangan hapus fallback yang disepakati.
7. Lanjutkan audit menu Beranda, Temukan Orang, Profil, dan Notifikasi.
8. Jalankan pemeriksaan regresi, verifikasi workflow build web/APK, dan pastikan status deploy. Jangan menyatakan berhasil tanpa hasil yang dapat diperiksa.

### Belum dilakukan pada siklus audit Chat ini
- Belum ada kode aplikasi yang diubah.
- Belum ada file atau kode yang dihapus.
- Belum ada perubahan database/migrasi atau data pengguna.
- Belum ada deployment Worker atau website/APK.
- Belum ada bukti uji pengiriman realtime lintas dua akun pada shell utama.

## 2. Keputusan produk dan arsitektur yang wajib dipertahankan

### Chat
- WebSocket/Cloudflare Durable Objects adalah jalur realtime utama.
- Renderer Chat/API yang ada **harus dipertahankan sebagai cadangan** jika WebSocket gagal/terputus.
- Jangan menjalankan dua renderer bersamaan atau memasang event listener ganda.
- Gunakan satu sumber state dan database/API yang sama; jangan membuat database kedua.
- Saat WebSocket pulih, sinkronkan pesan yang terlewat dari API dan rekonsiliasi status pesan terkirim.
- Pertahankan unread badge dan perilaku bahwa membuka percakapan menandai pesan masuk sebagai dibaca.
- Pengiriman ulang harus idempoten agar tidak membuat pesan ganda.
- Fitur Chat yang dituju: teks, foto, video, file, lokasi, waktu pesan, pencarian, pin, presence, reconnect, dan penanganan pesan gagal.

### Tampilan dan navigasi
- Konsep aplikasi adalah komunitas sosial pencarian kerja, bergaya sosial media dengan tema ungu-putih elegan dan elemen transparan.
- Gunakan emoji secara konsisten untuk ikon navigasi dan menu.
- Navigasi utama: 🏠 Beranda, 🔍 Temukan Orang, 💬 Ruang Cerita, 👤 Profil Saya; 🔔 Notifikasi sebagai fungsi tersendiri.
- Semua tombol, teks navigasi, ikon, dan kontrol harus menjalankan fungsi yang terlihat/diiklankan.

### Feed dan postingan
- Jenis postingan: Lowongan, Jasa, Keahlian, dan Cerita/Informasi.
- Interaksi: suka, komentar, bagikan, buka profil pembuat, kirim pesan, dan ikuti.
- Komentar menampilkan 7 komentar terbaru secara awal dengan opsi melihat semua dan menyembunyikan.
- Pertahankan tata letak galeri foto untuk 1, 2, 3, 4, dan lebih banyak foto.
- Teks postingan harus mudah dibaca, mempertahankan paragraf/baris, dan tidak terpotong.
- Batas unggah feed: foto maksimal 15 MB dan video maksimal 100 MB; validasi frontend dan Worker harus sama.

### Foto dan video
- Foto tampil otomatis: thumbnail lebih dahulu, lalu foto asli saat terlihat di layar.
- Hentikan/batalkan pemuatan yang tidak diperlukan saat media tidak terlihat atau pengguna berpindah halaman; lanjutkan saat kembali.
- Gunakan cache untuk menghindari unduh ulang, tetapi batasi dan kelola cache agar tidak membesar terus.
- Video tidak autoplay; tampilkan thumbnail/frame pertama dan tombol putar.
- Video berhenti saat keluar viewport, navigasi halaman, atau aplikasi tidak aktif.
- Pertahankan kontrol fullscreen.
- Jangan mengklaim adaptive/seamless video quality selesai sebelum backend menyediakan varian multi-resolusi dan pergantian kualitas yang benar.

### Profil, privasi, dan akun
- Profil publik berisi foto profil/cover, nama, bio, info publik, postingan/media, keterampilan/jasa, dan jumlah pengikut/mengikuti/teman.
- Email, nomor telepon, CV, dan dokumen privat tidak boleh terbuka di profil publik.
- Sesi login bertahan sampai pengguna logout secara eksplisit; tombol logout tersedia di Profil.
- Aksi terlindungi mengarahkan pengguna yang belum login ke Login/Daftar dengan pemberitahuan yang jelas.
- Beberapa akun dengan email berbeda harus tetap didukung.

## 3. Aturan perubahan dan pembersihan kode

1. Sebelum setiap perubahan, fetch head MAIN terbaru dan periksa diff serta isi file terkini. Jangan memakai SHA lama.
2. Baca catatan ini sebelum memindahkan, mengganti, atau menghapus kode.
3. Klasifikasikan file: **dipakai dan dipertahankan**, **perlu dipindah/diganti**, atau **kandidat hapus setelah verifikasi**.
4. Jangan menghapus file hanya karena tidak dimuat oleh `frontend/index.html`. Periksa seluruh halaman HTML, hash/rute, import, Worker routes, service worker/cache, workflow Android, skrip build, dan dokumentasi.
5. Implementasi pengganti harus tersambung dan diuji dahulu. Setelah itu baru hapus kode lama yang benar-benar tidak dipakai dan bersihkan semua referensinya.
6. Jangan menghapus renderer Chat cadangan yang sudah disepakati.
7. Pertahankan autentikasi, sesi, database/migrasi, keamanan, API, push notification, dan fitur baru yang masih dibutuhkan.
8. Jangan mengubah data database atau melakukan perubahan produksi yang destruktif sebagai bagian dari pembersihan frontend.
9. Setelah perubahan, perbarui bagian progres dokumen ini: status selesai yang lama diringkas/diganti, pekerjaan tersisa disesuaikan, dan keputusan yang masih berlaku tetap dipertahankan.
10. Verifikasi hasil commit dengan fetch ulang. Klaim build, tes, dan deployment hanya jika ada bukti workflow/hasil uji yang sesuai.

**Aturan utama: satu catatan progres terbaru, tidak menumpuk status lama, tidak menghapus keputusan penting, dan tidak menghapus kode sebelum penggantinya terbukti berfungsi.**
