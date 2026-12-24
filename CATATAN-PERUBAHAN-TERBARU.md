# Catatan Perubahan Terbaru KerjaMudah

Dokumen ini adalah catatan perlindungan perubahan untuk audit dan pembersihan kode berikutnya. **Baca dokumen ini sebelum menghapus, memindahkan, atau mengganti file/kode.**

- Repository: `haryantobagus13-hue/kerjamudah`
- Branch acuan: `main`
- Head MAIN saat catatan dibuat: `a72bbe1e03d1515c6e5aa3f8aeaf3d35800571ce`
- Commit terakhir yang diperiksa: **Pause feed video on in-app navigation and load full photos only when visible**
- Status audit: belum selesai.
- Status penghapusan: **belum ada file/kode yang dihapus dalam audit terakhir.**

## 1. Perubahan terbaru yang wajib dilindungi

Perubahan berikut sudah dikerjakan/di-commit dalam rangkaian pekerjaan terbaru. Jangan hapus atau timpa tanpa menelusuri dependensi dan memastikan penggantinya berfungsi.

### Antarmuka dan navigasi
- Arah desain sosial media ungu-putih, dengan elemen transparan.
- Navigasi dan label menu menggunakan emoji yang diseragamkan.
- Shell aplikasi utama menggunakan navigasi Beranda, Jelajahi/Temukan Orang, Pesan/Ruang Cerita, dan Profil; notifikasi tersedia sebagai fungsi tersendiri.

### Feed dan postingan
- Perbaikan pemetaan jenis postingan: Lowongan, Jasa, Keahlian, dan Cerita/Informasi.
- Perbaikan label dan tampilan tombol suka sesuai status aktif/nonaktif.
- Komentar memuat 7 komentar terbaru secara awal, dengan opsi melihat semua dan menyembunyikan komentar.
- Tata letak galeri foto disesuaikan untuk 1, 2, 3, 4, dan lebih banyak foto.
- Teks postingan dibuat lebih nyaman dibaca, dengan paragraf/baris yang tidak boleh terpotong.
- Batas unggah feed: foto maksimal 15 MB dan video maksimal 100 MB; validasi frontend dan Worker harus tetap konsisten.

### Chat
- Badge angka jumlah pesan belum dibaca.
- Saat percakapan dibuka, pesan masuk yang belum dibaca ditandai sudah dibaca.
- Realtime chat adalah kebutuhan produk. Implementasi WebSocket/Durable Objects dan fallback polling harus diperiksa keterhubungannya ke aplikasi utama sebelum dianggap aktif atau dihapus.

### Foto dan video
- Foto menggunakan thumbnail lebih dahulu; foto asli dimuat ketika foto terlihat di layar.
- Saat pengguna berpindah halaman atau media tidak lagi relevan, pemuatan yang tidak diperlukan dihentikan/dijeda; saat kembali, pemuatan dapat dilanjutkan.
- Gunakan foto asli yang sudah tersedia di cache; jangan mengunduh ulang tanpa alasan.
- Cache harus dibatasi/dikelola agar tidak terus membesar dan dapat mengurangi file lama secara bertahap.
- Video tidak autoplay; pengguna menekan tombol putar.
- Video harus berhenti ketika tidak terlihat, saat navigasi dalam aplikasi, atau ketika aplikasi tidak aktif.
- Tombol fullscreen video sudah ditambahkan.
- Commit terakhir secara eksplisit berjudul “Pause feed video on in-app navigation and load full photos only when visible”. Periksa implementasi commit ini sebelum mengubah mekanisme media.
- **Jangan mengklaim kualitas video adaptif/seamless sudah selesai** sebelum backend menyediakan varian/streaming multi-resolusi dan mekanisme pergantian kualitas yang benar.

## 2. Batasan audit dan pembersihan

1. Periksa commit, diff, dan isi file terkini di `main` sebelum melakukan perubahan.
2. Jangan menghapus file hanya karena tidak dimuat langsung oleh `frontend/index.html`. Periksa seluruh halaman HTML, rute/hash, import dinamis, Worker/API, service worker/cache, workflow Android, skrip build, dan dokumentasi.
3. Petakan dependensi sebelum menghapus atau memindahkan file.
4. Jika fitur lama perlu diganti, pastikan implementasi baru sudah terhubung dan lulus pemeriksaan terlebih dahulu; baru hapus implementasi lama dan referensinya.
5. Hindari dua implementasi aktif untuk fitur yang sama, tetapi jangan menghapus modul yang belum terhubung sebelum fungsi pentingnya dipindahkan dan diverifikasi.
6. Pertahankan kode autentikasi, sesi, database/migrasi, keamanan, API, push notification, serta fitur baru yang telah disepakati.
7. Jangan mengubah data database atau konfigurasi produksi secara destruktif sebagai bagian dari pembersihan frontend.
8. Setelah pembersihan, periksa referensi yang tersisa, jalankan pemeriksaan yang relevan, lalu verifikasi build APK dan web. Jangan menyatakan build/deploy berhasil tanpa bukti workflow.

## 3. Temuan audit awal yang perlu ditindaklanjuti

Temuan ini adalah petunjuk pemeriksaan, bukan izin untuk langsung menghapus file:

- `frontend/app-v2.js` memiliki renderer feed dan chat sendiri.
- `frontend/feed.js` memiliki logika feed/media yang lebih lengkap, tetapi perlu dipastikan apakah dan bagaimana dipakai oleh shell utama.
- `frontend/chat.js` memiliki WebSocket, polling fallback, presence, dan kontrol media; keterhubungannya ke shell utama perlu diperiksa.
- `frontend/social-redesign.css` merupakan lapisan gaya tambahan yang dipakai banyak halaman; konsolidasi harus dilakukan setelah semua halaman dan selector dipetakan.
- `frontend/sw.js` memiliki daftar precache halaman/aset lama. Periksa pendaftaran service worker dan kebutuhan integrasi iklan sebelum mengubahnya.
- Halaman lama seperti `jobs.html`, `services.html`, halaman profil/chat/eksplorasi terpisah, dan halaman admin perlu diperiksa rute serta dependensinya.
- Referensi ke `terms.html` dan `privacy.html` perlu diperiksa karena sebelumnya tidak ditemukan pada daftar file yang diperiksa.
- Jangan menghapus `worker/src/chat-inbox.js`, `worker/src/feed.js`, autentikasi, session, push notification, atau modul Worker lain tanpa pemeriksaan dependensi menyeluruh.

## 4. Urutan kerja yang aman

1. Ambil head dan diff MAIN terbaru.
2. Inventarisasi entry point web, halaman, JS/CSS, Worker routes, database/migrations, service worker, dan workflow Android.
3. Tandai setiap file: **dipakai dan dipertahankan**, **perlu dipindah/diganti**, atau **kandidat hapus setelah verifikasi**.
4. Sambungkan dan verifikasi implementasi pengganti.
5. Hapus kode lama beserta seluruh referensi/cache yang sudah tidak diperlukan.
6. Jalankan pemeriksaan regresi dan verifikasi build.
7. Perbarui dokumen ini setiap kali ada perubahan penting berikutnya.

**Aturan utama: lindungi perubahan terbaru; jangan menghapus berdasarkan dugaan.**

## 5. Keputusan arsitektur Chat yang dikonfirmasi pengguna (24 Desember 2026)

Pengguna mengonfirmasi bahwa renderer Chat yang sudah ada **harus dipertahankan sebagai renderer cadangan**. Jangan menghapus renderer tersebut saat refactor.

Rancangan yang wajib diikuti:
- WebSocket/Durable Objects menjadi jalur realtime utama.
- Renderer/API fallback tetap tersedia untuk kondisi WebSocket terputus atau bermasalah.
- Renderer cadangan tidak boleh berjalan bersamaan dengan renderer utama atau memasang event listener ganda.
- Keduanya menggunakan satu sumber state percakapan dan API/database yang sama; jangan membuat database kedua.
- Saat koneksi pulih, sinkronkan pesan yang terlewat dari API dan rekonsiliasi status pesan terkirim.
- Jika renderer realtime gagal dirender, tampilkan renderer cadangan berbasis API tanpa mengirim pesan ganda.
- Pertahankan badge pesan belum dibaca dan perilaku: percakapan dibuka = pesan masuk ditandai dibaca.
- Sebelum implementasi, verifikasi autentikasi WebSocket, rute broadcast, endpoint presence/pinned/search/attachment/location, mekanisme idempotensi, serta semantik penandaan sudah dibaca. Jangan menganggap endpoint tersedia hanya karena dipanggil oleh frontend.

Status: keputusan arsitektur disetujui; implementasi dan pengujian masih harus dilakukan. Renderer cadangan belum boleh dinyatakan berfungsi sampai diuji.

## 6. Hasil audit awal Chat (24 Desember 2026)

Pemeriksaan dilakukan pada MAIN setelah commit catatan arsitektur Chat. Temuan berikut sudah diverifikasi dari file sumber:

### Jalur frontend
- `frontend/index.html` hanya memuat `app-v2.js` sebagai shell utama; tidak memuat `chat.js`.
- `frontend/app-v2.js` memiliki renderer Chat sendiri (`renderChat`, `openChat`, `chatBubble`) dan tidak membuat koneksi WebSocket.
- `frontend/chat.html` memuat `chat.js` sebagai halaman Messenger terpisah.
- `frontend/chat.js` sudah memiliki WebSocket `/api/chat/realtime`, fallback polling 30 detik, reconnect bertahap, presence, pencarian pesan, pesan pin, lampiran foto/video/file, lokasi, retry pesan, dan `client_message_id` untuk idempotensi.
- Karena kedua renderer berada pada halaman/entry point berbeda, jangan langsung menghapus salah satunya. Rencana integrasi harus membuat satu coordinator dan hanya satu renderer aktif pada satu waktu; renderer utama shell dan renderer fallback wajib tetap tersedia sesuai keputusan pengguna.

### Jalur Worker/backend
- `worker/src/index.js` memiliki endpoint WebSocket `GET /api/chat/realtime`, memvalidasi upgrade, protokol `km-chat-v1`, bearer token, dan binding `CHAT_INBOX`.
- `worker/src/chat-inbox.js` adalah Durable Object inbox per pengguna; mengirim event `ready`, broadcast event pesan, dan menyediakan status presence.
- `worker/src/social.js` membuat pesan di Neon PostgreSQL, menggunakan `client_message_id` untuk mencegah duplikasi retry, mengirim notifikasi/push, lalu broadcast event ke kedua inbox pengguna.
- Endpoint daftar percakapan mengembalikan `unread_count`; membuka percakapan menandai pesan masuk sebagai sudah dibaca. API mendukung pencarian pesan, pin pesan, dan pengiriman pesan teks/lampiran/lokasi.
- `worker/src/advanced.js` menangani pencarian pesan dan pin/unpin pesan.
- `worker/wrangler.toml` yang ada bernama `kerjamudah-api-test`, `APP_ENV = "test"`, dan mengikat Durable Object `CHAT_INBOX`. Dokumentasi Worker menyatakan rollout realtime saat ini untuk TEST. Jangan menganggap Worker produksi sudah memiliki binding ini.

### Kesimpulan dan langkah berikut
- Infrastruktur backend realtime sudah tersedia dalam konfigurasi TEST, tetapi integrasi WebSocket ke shell utama belum ada.
- Langkah implementasi pertama adalah merancang satu modul/coordinator Chat yang dapat dipakai shell utama, dengan WebSocket sebagai transport utama, polling/API fallback, satu sumber state, sinkronisasi saat reconnect, dan idempotensi pengiriman.
- Sebelum perubahan frontend, periksa konfigurasi/deployment produksi Worker secara read-only dan jalankan/lihat hasil workflow pemeriksaan TEST yang relevan. Jangan deploy atau mengubah binding produksi sebelum audit keamanan dan kesiapan lulus.
- Audit endpoint media upload, otorisasi percakapan, ukuran/jenis file, status baca, dan broadcast perlu dituntaskan sebelum refactor.
- Status: audit awal selesai sebagian; belum ada perubahan kode aplikasi, belum ada penghapusan, belum ada deployment, dan belum ada klaim realtime aktif di shell utama.

### Koreksi konfigurasi produksi setelah pemeriksaan lanjutan
- Ditemukan file terpisah `worker/wrangler.production.toml` dengan nama Worker `kerjamudah-api`, `APP_ENV = "production"`, dan deklarasi binding `CHAT_INBOX` serta migrasi Durable Object `v1-chat-inbox`.
- Jadi, binding realtime **juga didefinisikan dalam konfigurasi produksi**; catatan sebelumnya yang menyatakan jangan menganggap konfigurasi produksi memiliki binding perlu dibaca sebagai peringatan bahwa status deploy aktual belum diverifikasi, bukan bahwa file konfigurasinya tidak ada.
- Keberadaan deklarasi dalam file konfigurasi tidak membuktikan binding/migrasi sudah diterapkan pada Worker produksi. Status deploy dan kompatibilitas Durable Object produksi masih harus diverifikasi secara read-only sebelum aplikasi utama diarahkan menggunakan endpoint tersebut.
