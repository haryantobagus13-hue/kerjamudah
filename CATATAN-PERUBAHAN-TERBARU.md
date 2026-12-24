# CATATAN PROGRES KERJAMUDAH

Dokumen ini adalah **satu-satunya catatan progres berjalan**. Setiap selesai satu pekerjaan, perbarui status di sini: pindahkan hasil yang sudah selesai ke bagian "Sudah selesai", hapus status lama yang sudah tidak berlaku, dan tulis pekerjaan tersisa di "Belum selesai". Jangan menumpuk catatan progres lama. Keputusan arsitektur dan aturan perlindungan yang masih berlaku harus tetap disimpan.

- Repository: https://github.com/haryantobagus13-hue/kerjamudah
- Branch kerja: `main`
- Head kode aplikasi terakhir yang dicatat: `7c3349aac1704ab19c3b7904a6c5945fe227593c`; commit dokumentasi terbaru: `042448801ef825d0fe374db7e98ee96a0640c508` (catatan ini diperbarui pada commit tersebut).
- Terakhir diperbarui: 24 Desember 2026
- Fokus aktif: validasi build terbaru dan uji composer foto/video; setelah itu port sisa aksi Feed dan uji Chat realtime dua akun.
- Status rilis: API checks, APK Debug, dan Signed Release untuk head composer `b64ec8a` sedang antre di GitHub Actions. Commit antara `5d59c29` sempat gagal pemeriksaan sintaks karena satu kurung penutup pada callback progres upload; sudah diperbaiki pada `b64ec8a`. Build Debug sebelumnya juga sempat gagal karena Maven Central HTTP 429 saat mengunduh dependency, bukan kesalahan source.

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
- Konfigurasi TEST dan produksi mendeklarasikan binding `CHAT_INBOX`; pemeriksaan Cloudflare read-only pada 24 Desember 2026 mengonfirmasi kedua Worker yang berjalan benar-benar memiliki binding ke Durable Object class `ChatInbox`. Ini membuktikan binding tersedia, bukan bukti handshake WebSocket atau pengiriman pesan end-to-end.
- Shell aplikasi utama `frontend/app-v2.js` kini memiliki koneksi WebSocket ke `/api/chat/realtime` dengan subprotokol `km-chat-v1` dan token sesi; WebSocket menjadi transport utama saat tersambung.
- Shell utama memakai polling API setiap 30 detik sebagai fallback ketika WebSocket tidak terbuka, mencoba reconnect dengan jeda bertahap, dan menyinkronkan daftar percakapan/badge/ruang aktif saat koneksi pulih atau menerima event pesan.
- Pengiriman pesan tetap melalui API yang sudah ada satu kali; event WebSocket hanya memicu sinkronisasi, bukan mengirim ulang pesan. Renderer Chat shell utama tetap dipertahankan.
- Perubahan integrasi Chat dibuat di MAIN pada commit `95d972cb6042cf0498c4a9f96537f10c42275a27`; koreksi pembentukan URL WebSocket dibuat pada commit `650d2e84c55925255f9fdea2b03ea57b9aa91124`.
- Feed utama `app-v2.js` sekarang merender lampiran foto/video dari struktur `media_items` maupun media tunggal. Foto memakai thumbnail lebih dahulu, mengunduh foto asli saat masuk viewport, membatalkan unduhan saat keluar viewport, dan memakai cache terbatas 24 MB/maksimal 2 item. Permintaan lama dibatalkan saat feed dirender ulang.
- Feed utama kini menampilkan galeri foto 1–4+ dengan viewer, dan video memakai poster serta tombol putar manual (tanpa autoplay), kontrol video, fullscreen, serta pause saat keluar viewport atau aplikasi tidak aktif. Perubahan tampilan ada di `frontend/app-v2.css`.
- Composer di shell utama `app-v2.js` kini mendukung pilihan dan pratinjau foto/video, penghapusan lampiran sebelum terbit, unggah multipart hanya saat tombol Terbitkan ditekan, progres unggah, resume bagian yang sudah selesai, thumbnail JPEG, dan pengiriman `media_items` untuk galeri foto atau `media_key`/`media_type` untuk satu video. Validasi: JPG/PNG/WebP maksimal 15 MB per foto; MP4/WebM/MOV maksimal 100 MB dan durasi maksimal 5 menit; maksimal 10 foto; video tidak boleh dicampur foto. Mapping Worker untuk URL thumbnail `.thumb.jpg` juga sudah diperiksa dan sesuai dengan pola key upload thumbnail.
- Jika penerbitan gagal setelah media selesai diunggah, kode mencoba menghapus media yang belum dipakai; kunci media dicatat segera setelah upload utama selesai agar kegagalan saat membuat thumbnail juga dibersihkan. Preview object URL dibersihkan saat lampiran dihapus atau composer ditutup.
- Integrasi tampilan media dibuat pada commit `41f721496b0cdcc77b26356a99225d9612428172`, CSS pada `f74978444070d72c5d853658a6c7e010be38f14f`, dan cleanup observer/request pada `7c3349aac1704ab19c3b7904a6c5945fe227593c`.
- Kecocokan protokol WebSocket diperiksa terhadap Worker: shell meminta `km-chat-v1` dan bearer subprotocol; Worker memvalidasi keduanya dan mengirim event `message` dengan `conversation_id`. Ini pemeriksaan kode, bukan bukti handshake runtime.
- Catatan perlindungan dan hasil audit sudah ditulis ke GitHub MAIN dan diverifikasi dengan fetch ulang.
- Audit ketergantungan halaman: `index.html` hanya memuat `app-v2.js`/`app-v2.css`; `chat.html` terpisah memuat `chat.js`; `services.html` memuat `app.js`; halaman Explore dan Profile memuat modul masing-masing. Jadi renderer Chat shell utama dan `chat.js` tidak dijalankan bersamaan pada halaman yang sama. `feed.js` tidak dirujuk oleh halaman HTML yang diperiksa, tetapi tetap dipertahankan karena composer media dan fitur Feed di dalamnya belum dipindahkan/diuji penuh.
- Ditemukan ketertinggalan konfigurasi precache: Service Worker `sw.js` sebelumnya mem-precache `feed.js`/`app.js` tetapi tidak mem-precache `app-v2.js` dan `app-v2.css` yang dipakai halaman utama. Diperbaiki dengan menambahkan kedua aset aktif dan menaikkan cache version ke `kerjamudah-preview-v42` pada commit `0b2664126a526cf8934103f627481f904cb38898`. `feed.js` tidak dihapus; tetap dipertahankan sampai seluruh fitur penggantinya terbukti lengkap.

### Belum selesai
1. Periksa riwayat migrasi Durable Object yang terpasang jika diperlukan; binding `CHAT_INBOX` pada Worker TEST dan produksi sudah terkonfirmasi secara read-only. Tidak ada perubahan/deploy produksi yang dilakukan pada siklus ini.
2. Tuntaskan audit route/API Chat: otorisasi percakapan, unggah dan akses lampiran, batas ukuran/jenis file, lokasi, status baca, presence, pin, pencarian, broadcast, serta retry/idempotensi.
3. Coordinator transport Chat dasar sudah ditambahkan ke shell utama: WebSocket utama, polling API fallback, reconnect bertahap, dan sinkronisasi percakapan. Tetap perlu diuji untuk race condition, reconnect, dan alur dua akun.
4. Verifikasi integrasi WebSocket yang baru ditambahkan ke shell utama: validasi JavaScript, handshake pada Worker yang benar-benar berjalan, dan alur dua akun. Renderer Chat shell utama tetap menjadi UI; polling API adalah fallback transport.
5. Uji end-to-end dengan dua akun nyata: kirim/terima pesan, pesan ganda, reconnect, unread badge, mark-as-read, foto, video, file, lokasi, pencarian, pin, dan kondisi offline.
6. Uji composer media di browser dan APK dengan foto tunggal, beberapa foto, video, ukuran batas, durasi batas, jaringan putus, dan retry. Pastikan upload tidak dimulai saat file hanya dipilih dan media yatim dibersihkan saat publikasi gagal.
7. Port komentar (7 terbaru + lihat semua), follow pemilik, simpan/laporkan posting, analitik pemilik, filter/paginasi, dan draft ke shell utama. Pastikan semua aksi punya handler.
8. Validasi Service Worker v42 pada browser/PWA: instalasi, precache aset shell, pembaruan cache, dan mode offline.
9. Uji Feed media dan seluruh aksi di web/APK, kemudian uji Chat realtime dua akun. Setelah pengganti terbukti berfungsi, baru bersihkan kode lama yang benar-benar duplikat.

### Belum dilakukan pada siklus audit Chat ini
- Kode aplikasi berubah: integrasi transport realtime WebSocket + polling fallback ditambahkan ke shell utama di `frontend/app-v2.js`; konfigurasi precache PWA diperbaiki di `frontend/sw.js`.
- Belum ada file atau kode yang dihapus.
- Composer upload media kini sudah dipindahkan ke shell utama; validasi runtime end-to-end masih belum dilakukan.
- Belum ada perubahan database/migrasi atau data pengguna.
- Tidak ada deployment Worker/Pages baru yang dilakukan pada siklus ini; pemeriksaan Cloudflare hanya membaca status deployment yang sudah ada.
- API checks dan pemeriksaan sintaks seluruh JavaScript frontend untuk head `7c3349a` lulus (workflow #51616582871).
- Build APK Debug (workflow run `51616582824`) dan Signed Release (workflow run `51616582788`) untuk head `7c3349a` selesai dengan status success. Keduanya dipasang dan dijalankan di emulator; artifact release berukuran 5,112,689 byte tersedia.
- Perubahan Service Worker v42 hanya menambah precache aset `app-v2.js` dan `app-v2.css` serta mengganti cache version. Workflow build Debug/Release dan API checks untuk commit ini masih berjalan; validasi PWA offline belum dilakukan.
- Belum ada bukti handshake WebSocket dan pengiriman pesan realtime lintas dua akun pada aplikasi yang berjalan.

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
