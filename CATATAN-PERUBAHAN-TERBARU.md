# CATATAN PROGRES KERJAMUDAH

Dokumen ini adalah satu-satunya catatan progres berjalan. Setelah pekerjaan bermakna selesai, perbarui status terbaru di sini, hapus status lama yang tidak berlaku, dan pertahankan keputusan arsitektur serta aturan perlindungan yang masih relevan.

- Repository: https://github.com/haryantobagus13-hue/kerjamudah
- Branch: `main`
- Head MAIN sebelum pembaruan catatan ini: `098735ce492e0a56c977665b2d4e46c1cd2dfae1`.
- Tanggal: 25 Desember 2026.

### Status terbaru — Perbaikan pemilihan login Google APK (25 Desember 2026)
- Keluhan: saat login Google dari APK, proses berpindah ke browser dan pengguna kesulitan kembali ke APK. Website memang tetap menggunakan browser; perilaku website tidak boleh diubah.
- Audit MAIN: `frontend/auth.js` sudah memiliki native Firebase Authentication bridge melalui `@capacitor-firebase/authentication`, dan workflow APK membundelnya saat build. Jalur web memakai `signInWithRedirect` pada browser Android.
- Perbaikan MAIN: dibuat deteksi runtime Capacitor yang memeriksa `isNativePlatform()`, `getPlatform() === "android"`, dan fallback user-agent Android WebView saat objek Capacitor tersedia. Fungsi yang sama kini dipakai untuk memutuskan pemulihan hasil login native dan mencegah jalur redirect web dipakai di APK yang terdeteksi sebagai WebView native.
- Cache script Login diperbarui ke `auth.js?v=20261225-native-google-bridge-3`. Website tetap menggunakan alur browser; login email/password, sesi, backend, database, Worker, dan konfigurasi OAuth tidak diubah.
- OAuth Android tetap memakai package `id.kerjamudah.app`, Firebase project `kerjamudah`, client Android yang sudah terdaftar, dan sertifikat permanen yang SHA-1-nya sudah didaftarkan. Keystore permanen tidak boleh diganti.
- Commit kode: `b7427ef8127d70e49f587ad1c6209edb466281e0` (deteksi native), `baabbd68c2890e26a7f564b758a3ebeecbddcae1` (cache script), `098735ce492e0a56c977665b2d4e46c1cd2dfae1` (koreksi pola deteksi WebView).
- Workflow untuk commit kode `b7427ef...`: browser smoke test `51649930639`, Debug APK `51649930723`, API checks `51649930715`, Signed Release APK `51649930848` terdeteksi antre saat catatan ini diperbarui. Jangan nyatakan build atau uji login native selesai sebelum hasil workflow dan uji APK diperiksa.
- Batas verifikasi: emulator smoke test yang ada hanya membuktikan APK dapat dipasang/dibuka; Google Sign-In native dan alur kembali ke APK pada HP fisik belum diverifikasi. Setelah APK baru siap, uji tombol Google di APK: pilih akun → kembali otomatis ke KerjaMudah → token backend diterima → masuk Beranda. Jika perangkat tetap membuka browser, kumpulkan status runtime Capacitor dan log plugin sebelum mengubah konfigurasi OAuth.
- Langkah berikut: tunggu keempat workflow terbaru selesai, periksa artifact APK dan signature, lalu lakukan uji Google Sign-In di perangkat Android. Jangan ubah website browser login.

### Status terbaru — Pengamanan perubahan background Login/Daftar (25 Desember 2026)
- Audit cascade menemukan potensi benturan nyata: `social-redesign.css` dimuat setelah `auth.css` dan memiliki aturan global `body{background:...!important}` serta aturan kartu generik `:where(...,.card,...)` yang dapat menimpa background dan panel halaman autentikasi.
- Perbaikan: ditambahkan override autentikasi yang sangat ter-scope hanya untuk `body.register-page` dan `body.auth-page.login-welcome-page` di bagian akhir `frontend/social-redesign.css`. Aturan halaman sosial/feed lainnya tidak disentuh.
- Cache stylesheet dinaikkan pada kedua halaman autentikasi agar browser mengambil aturan baru. Login dan Daftar tetap terpisah; Login tidak diubah alur/handler autentikasinya.
- Konfirmasi struktur: `register.html` tetap memakai satu `registerForm`; `auth.js` yang ada tetap menangani tombol lihat/sembunyi dan validasi kecocokan `password` dengan `confirm_password`. Tidak ada perubahan API, Firebase, Worker, database, atau sesi.
- Perubahan aset/background berada di `frontend/auth-register-bg.svg` dan `frontend/auth-login-bg.svg`; keduanya aset lokal, tanpa permintaan jaringan pihak ketiga. CSS halaman Daftar menempatkan panel di tengah layar dan menjaga responsivitas.
- Commit terbaru perubahan: `656ef2bd999ed2d4c4336cb18a7f5346f0b79afd`.
- Verifikasi saat ini: file telah di-fetch ulang dan selector cascade yang berpotensi bentrok telah ditangani. GitHub Actions belum menampilkan workflow run atau status check untuk head ini; uji browser/perangkat dan build APK belum dilakukan. Deployment Pages juga belum diverifikasi. Jangan klaim tampilan live atau APK baru selesai.
- Langkah berikut: jalankan pemeriksaan sintaks/build yang relevan, cek hasil render pada desktop dan HP, periksa login Google/email dan daftar (termasuk password mismatch), lalu pastikan Pages deploy dan APK build selesai sebelum menyatakan rilis.


- Pembaruan verifikasi lanjutan: Cloudflare Pages project `kerjamudah` (production branch `main`) mengonfirmasi deployment terbaru untuk commit `aa5a63528386d21cacc7536b6e7af630687b5305` berstatus `success` (deployment `49228b89-b9fc-49b1-831f-7ba39118600c`). Artinya file background dan override CSS sudah diterbitkan ke Pages.
- Workflow browser smoke test untuk source commit `656ef2bd999ed2d4c4336cb18a7f5346f0b79afd` selesai `success`; tes halaman login produksi dan permintaan login email lulus. API checks pada commit yang sama juga `success`: `npm run check`, Wrangler dry-run, dan pemeriksaan sintaks JavaScript frontend.
- Build Debug APK (`51648788381`) dan Signed Release APK (`51648788407`) masih `in_progress` saat pemeriksaan terakhir. Belum ada APK baru yang boleh dinyatakan siap/diunduh; tunggu langkah build, verifikasi signature/package/permissions, dan emulator selesai.

### Perbaikan sesi login website (25 Desember 2026)
- Temuan akar masalah: halaman utama sosial `frontend/index.html` hanya memuat `app-v2.js`, tidak memuat `session.js`. Padahal proses login menyimpan access token yang berlaku 15 menit dan refresh token; tanpa modul sesi pada halaman utama, token tidak diperbarui dan sesi dapat dianggap tidak aktif setelah token kedaluwarsa.
- Perbaikan MAIN: `index.html` kini memuat `session.js` sebelum `app-v2.js`; `app-v2.js` menunggu `window.KM_SESSION.ready` (pemulihan/validasi sesi) sebelum memulai feed, chat realtime, notifikasi, dan rekomendasi. Token/refresh token tetap memakai penyimpanan yang sama, dan endpoint/API serta data akun tidak diubah.
- Cache Service Worker dinaikkan dari `kerjamudah-preview-v45` ke `kerjamudah-preview-v46`; URL versi `session.js` dan `app-v2.js` diperbarui agar browser mengambil file baru.
- Commit perubahan: `3e2ea9b` (index), `2e0ef8b` (bootstrap), `56d8c13` (cache). Perubahan sudah berada di MAIN.
- Status verifikasi: pemeriksaan sumber menunjukkan urutan skrip dan gate sesi sudah terpasang. Deploy Pages, uji login email/Google, refresh token setelah kedaluwarsa, reload halaman, navigasi ke Profil/Chat, dan pengujian browser masih harus dikonfirmasi sebelum dinyatakan tuntas.
- Keamanan/data: tidak mengubah database, akun, kata sandi, token pengguna yang tersimpan, atau Worker API. Pengguna tidak perlu mendaftar ulang.

- Fokus aktif: verifikasi perbaikan sesi login website; lanjutkan uji runtime unggah Feed, modal, cache satu halaman 30 detik, koneksi, foto profil/sampul, dan build APK terbaru.
- Selesai terbaru: memperbaiki akar masalah sesi login website dengan memuat modul sesi pada halaman utama dan menunggu pemulihan/validasi sesi sebelum boot aplikasi; perubahan unggah, modal, cache navigasi 30 detik, koneksi, editor avatar/sampul, dan pemolesan UI tetap dipertahankan.
- Database produksi: kolom `user_profiles.cover_url` ditambahkan secara aditif melalui migrasi `0014_profile_cover_image.sql`; perubahan diuji pada branch migrasi sementara, diterapkan ke branch produksi, lalu diperiksa kembali. Kolom tersedia; perubahan tidak menghapus atau mengubah baris profil lama. Worker production deployment run `51635106881` berhasil, termasuk validasi kode, dry-run Wrangler, deploy, smoke test health/feed, dan pemeriksaan homepage publik.

- Pembaruan verifikasi terbaru: Pages production project `kerjamudah` berhasil deploy dari branch MAIN untuk commit cache 30 detik (`92f0ed2e4b1dce589796f7b6532a5d1a8c460777`) dan commit catatan (`8c0aa2ef29db421242ab3041e06963ac2a46257b`); deployment terbaru berstatus success. API checks pada commit kode cache 30 detik lulus (`51637766747`), termasuk `npm run check`, Wrangler dry-run, dan sintaks seluruh JavaScript frontend. Debug APK (`51637766794`) dan Signed Release APK (`51637766743`) masih berjalan; tahap build APK, signature/package verification, dan emulator belum selesai.
- Belum selesai: uji manual unggah foto/video dengan akun aktif; uji ganti sampul/avatar dari galeri dan reload; uji navigasi kembali sebelum/sesudah 30 detik, modal unggah/notifikasi, serta pemulihan koneksi; tunggu API checks dan Signed Release APK terbaru.
- Langkah berikut: pastikan deploy Pages dari commit login selesai, lalu uji login dan refresh sesi di browser. Setelah itu lanjutkan pengujian runtime fitur Feed/Profil dan verifikasi APK.

### Perbaikan unggah, navigasi, koneksi, dan profil (25 Desember 2026)
- Unggah Beranda: selector ID formulir yang keliru (`$("#postForm")` padahal helper memakai `getElementById`) diperbaiki menjadi selector ID yang benar. Selector tombol tutup modal pada jalur pemulihan error juga diperbaiki. Ini adalah penyebab konkret handler berhenti setelah tombol menampilkan “Menyiapkan…”, sebelum unggahan dimulai.
- Modal unggah dan notifikasi: ketika modal dibuka, scroll halaman utama dikunci, unduhan gambar di halaman belakang dihentikan/dilepas, dan video dijeda. Saat modal ditutup, sumber gambar dipulihkan dan lazy-load Feed diaktifkan lagi. Konten modal tetap dapat digulir.
- Navigasi SPA: hanya satu halaman sebelumnya disimpan. DOM dipindahkan sebagai fragment agar listener tombol/form tetap utuh; gambar/video halaman lama dihentikan; halaman dapat dipulihkan selama 30 detik. Setelah lewat 30 detik, cache halaman dan object URL medianya dibuang. Pergantian halaman berikutnya menggantikan cache sebelumnya.
- Navigasi halaman mandiri: `network-status.js` menjeda media saat halaman ditinggalkan/tersembunyi dan memulihkan gambar ketika halaman BFCache ditampilkan kembali.
- Koneksi: permintaan GET/HEAD aman mendapat maksimal tiga percobaan dengan jeda singkat untuk gangguan jaringan/HTTP 502–504. POST tidak dicoba ulang otomatis agar pengiriman pesan, unggahan, dan tindakan lain tidak menjadi ganda. Pesan error halaman dibuat lebih spesifik; pemeriksaan kesehatan koneksi mencoba ulang sampai tiga kali sebelum menampilkan status gangguan.
- Profil: editor foto profil dan foto sampul tersedia langsung di area Profil melalui galeri; foto disimpan di Object Storage dan referensinya di `user_profiles`, lalu tetap dipakai sampai diganti. Profil sendiri dan profil publik menampilkan sampul; ukuran dan tata letak sampul/avatar dibuat responsif agar tidak terpotong. Editor foto di halaman Pengaturan Akun dihapus.
- Tampilan: riwayat nama/profil di Jelajahi, teks bantuan, label pilihan, dan tombol pilih semua diberi hierarki warna ungu-lilac yang konsisten. Versi aset halaman diperbarui agar CSS terbaru dimuat.
- Status verifikasi: perubahan sudah masuk MAIN. Pemeriksaan otomatis untuk commit terbaru masih antre; unggah file dan penggantian foto perlu uji manual dengan sesi pengguna aktif sebelum dinyatakan lulus.
### Pengendalian iklan mengganggu pada APK Android
- Permintaan pengguna: hilangkan iklan yang muncul terus-menerus/mengganggu dari APK Android, tetapi simpan nama jaringan, domain asal, ID zona, dan kode integrasinya di catatan agar bisa dipasang kembali bila diminta.
- Temuan kode yang berpotensi memicu pop-up/pop-under:
  - **Monetag** — tag `https://quge5.com/88/tag.min.js`, zone `327114`.
  - **Monetag** — integrasi service worker domain `5gvci.com`, zone ID `12558869`, pemanggilan `importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw')`.
  - **Adsterra** — skrip pop/direct-link `https://bicea.org/14/931ce05367ffb7b96c7b8ef76b8a6f2c`.
  - **Adsterra** — skrip pop/direct-link `https://afders.org/1/f7d9435d7e259a807ef3dc145485981a`.
- Kode integrasi yang diarsipkan (tidak dimuat oleh APK setelah perubahan):
  ```html
  <script src="https://quge5.com/88/tag.min.js" data-zone="327114" async data-cfasync="false"></script>
  <script data-cfasync="false" src="https://bicea.org/14/931ce05367ffb7b96c7b8ef76b8a6f2c"></script>
  <script data-cfasync="false" src="https://afders.org/1/f7d9435d7e259a807ef3dc145485981a"></script>
  ```
  ```js
  /* Monetag publisher service worker integration */
  self.options = { "domain": "5gvci.com", "zoneId": 12558869 };
  self.lary = "";
  importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw');
  ```
- Filter diterapkan hanya pada hasil salinan aset Capacitor Android setelah `npx cap sync android`: build menghapus pemanggilan skrip Monetag dan skrip pop/direct-link Adsterra dari file HTML APK serta integrasi Monetag dari `sw.js` APK. Filter APK hanya memverifikasi aset Android hasil `cap sync`; sumber pop-up sudah dibersihkan dari HTML website dan service worker. Banner Adsterra `/22/` dan Native `/21/` tetap dipertahankan di website.
- Build workflow Debug dan Signed Release kini memverifikasi bahwa aset Android hasil `cap sync` bebas dari skrip pop-up. Pemeriksaan lama keliru mewajibkan setidaknya satu skrip terhapus pada tahap build, padahal sumber website telah dibersihkan sebelumnya; keadaan bersih dianggap gagal walau memang tidak ada skrip tersisa. Pemeriksaan diganti menjadi validasi hasil akhir: gagal hanya jika salah satu sumber pop-up masih ada.
- Pemeriksaan pola filter dengan contoh HTML/JavaScript lulus: skrip Monetag dan pop/direct-link Adsterra terhapus, sedangkan banner Adsterra `/22/` tetap dipertahankan. Untuk MAIN terbaru sebelum pembaruan catatan ini, Debug run `51636156427`, Signed Release run `51636156426`, dan API checks run `51636156462` masih antre (queued). APK belum dinyatakan selesai sampai artefak, signature/package, izin, dan uji emulator selesai.
- Menu khusus **Informasi iklan** ditambahkan untuk APK Android dan dapat dibuka dari halaman Profil (juga dari sidebar pada layar lebar). Ini memastikan aksesnya tersedia pada layar HP ketika sidebar disembunyikan. Menu menampilkan nama jaringan (Monetag dan Adsterra), jenis integrasi, domain asal (`quge5.com`, `5gvci.com`, `bicea.org`, `afders.org`), dan ID zona. Menu tidak menjalankan atau memuat ulang kode iklan. Website tidak menampilkan menu ini.
- APK tidak memuat integrasi pop-up yang diarsipkan. Website mempertahankan Adsterra Banner `/22/` dan Native `/21/`; Google AdSense Auto Ads dinonaktifkan di website. Menu info iklan pada APK tetap menjadi arsip informasi, bukan pemuat iklan.
- Status build: pemeriksaan aset Android telah diubah agar hasil bersih diterima dan hanya gagal bila sumber pop-up masih ditemukan. Build Debug dan Signed Release terbaru masih antre; artefak, signature/package/izin, dan emulator belum diverifikasi untuk commit terbaru.
- Catatan teknis: kode iklan diarsipkan di dokumen ini sebagai referensi pemasangan kembali; tidak ada kredensial rahasia yang disimpan.


### Pengendalian iklan mengganggu pada website
- Permintaan pengguna: website juga dibersihkan dari iklan yang mengganggu; pertahankan hanya iklan yang tampil wajar di dalam area halaman dan simpan nama jaringan serta domain sumber di catatan.
- Dinonaktifkan dari seluruh halaman HTML website:
  - **Monetag — Pop-up / Pop-under**: `https://quge5.com/88/tag.min.js`, zone `327114`.
  - **Adsterra — Pop / Direct Link**: `https://bicea.org/14/931ce05367ffb7b96c7b8ef76b8a6f2c`.
  - **Adsterra — Pop / Direct Link**: `https://afders.org/1/f7d9435d7e259a807ef3dc145485981a`.
  - **Monetag — Service Worker / push-pop delivery**: domain `5gvci.com`, zone `12558869`, import `https://5gvci.com/act/files/service-worker.min.js?r=sw`; integrasi dihapus dari `frontend/sw.js`.
  - **Google AdSense Auto Ads**: pemuatan otomatis dari `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2395723394277924` dihapus dari halaman yang memuatnya. `autoAds` pada `frontend/adsense-config.js` juga dimatikan sebagai pengaman agar format overlay otomatis tidak aktif kembali.
- Kode integrasi yang diarsipkan untuk referensi (jangan aktifkan ulang tanpa permintaan):
  ```html
  <script src="https://quge5.com/88/tag.min.js" data-zone="327114" async data-cfasync="false"></script>
  <script data-cfasync="false" src="https://bicea.org/14/931ce05367ffb7b96c7b8ef76b8a6f2c"></script>
  <script data-cfasync="false" src="https://afders.org/1/f7d9435d7e259a807ef3dc145485981a"></script>
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2395723394277924" crossorigin="anonymous"></script>
  ```
  ```js
  /* Monetag service worker integration yang dilepas */
  self.options = { "domain": "5gvci.com", "zoneId": 12558869 };
  self.lary = "";
  importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw');
  ```
- Tetap dipertahankan sebagai iklan in-page:
  - **Adsterra Banner**: domain `bicea.org`, path `/22/` (ukuran 300×250, 320×50, dan 728×90).
  - **Adsterra Native Banner**: domain `bicea.org`, path `/21/`, native placement pada halaman Jelajahi.
- Tidak ada database, akun pengguna, atau API yang diubah. Versi cache service worker dinaikkan dari `kerjamudah-preview-v42` ke `kerjamudah-preview-v43` agar browser memperbarui aset website setelah deploy.
- Status verifikasi: kode sumber HTML dan service worker diperbarui di MAIN. Setelah deploy website, perlu uji browser untuk memastikan tidak ada pop-up yang tersisa dan banner in-page tetap tampil. Iklan pihak ketiga yang sudah disisipkan dari cache lama mungkin baru hilang setelah halaman/service worker diperbarui.

## 1. Status terkini

### Verifikasi duplikasi lanjutan
- Pemeriksaan seluruh halaman HTML menunjukkan pemisahan modul: shell sosial `index.html` memakai `app-v2.js`; `chat.html` memakai `chat.js`; marketplace `services.html` memakai `app.js`; halaman profil, pencarian orang, lowongan, admin, dan pengaturan memakai modul masing-masing. Tidak ada halaman yang memuat dua renderer Feed/Chat sekaligus.
- Pemeriksaan source upload menemukan `uploadComposerMultipart` sebagai jalur multipart Feed utama. `uploadPostMedia` pada `feed.js` adalah jalur lama yang tidak dimuat oleh halaman aktif; dipertahankan sampai fitur Feed legacy dibuktikan sudah dipindahkan.
- `app-v2.js` Chat utama: pengiriman teks melalui satu handler form dan satu API POST; WebSocket hanya memicu sinkronisasi. Polling dihentikan ketika socket OPEN dan berjalan sebagai fallback. `chat.js` halaman terpisah memiliki satu handler form teks dan satu handler per input lampiran (file/kamera). Tidak ditemukan proses pengiriman pesan atau unggah lampiran yang dipasang ganda pada satu halaman.
- Audit statis bukan pengganti uji runtime dua akun dan uji upload dengan jaringan terputus; keduanya masih pending.

### Sudah selesai
- Integrasi Chat di shell utama `frontend/app-v2.js`: WebSocket/Cloudflare Durable Objects sebagai transport realtime utama, polling API sebagai fallback, reconnect bertahap, sinkronisasi percakapan/badge/ruang aktif setelah reconnect atau event. Pengiriman pesan tetap lewat API satu kali; event WebSocket memicu sinkronisasi agar tidak menggandakan pesan. Renderer Chat utama tetap dipertahankan.
- Backend Chat memiliki endpoint `/api/chat/realtime`, Durable Object `ChatInbox`, penyimpanan pesan melalui API/database yang sama, idempotensi `client_message_id`, broadcast event, unread count, mark-as-read, pencarian, dan pin/unpin. Pemeriksaan Cloudflare read-only sebelumnya mengonfirmasi binding `CHAT_INBOX` pada Worker TEST dan produksi; ini bukan bukti uji handshake atau E2E.
- Feed shell utama mendukung tampilan `media_items` dan media tunggal. Foto menggunakan thumbnail dahulu, memuat foto asli saat terlihat, membatalkan permintaan saat keluar viewport, dan memakai cache terbatas (24 MB/maksimal 2 item). Galeri mendukung viewer; video memakai poster/tombol putar manual, tanpa autoplay, pause saat keluar viewport atau aplikasi tidak aktif, dan fullscreen.
- Composer utama mendukung pratinjau dan penghapusan lampiran sebelum posting, hingga 10 foto (JPG/PNG/WebP, 15 MB per foto) atau satu video (MP4/WebM/MOV, 100 MB, maksimal 5 menit); video tidak dapat dicampur foto. Upload multipart hanya dimulai saat tombol Terbitkan ditekan, dengan progres, resume bagian yang selesai, thumbnail JPEG, dan cleanup media jika publikasi gagal. Kunci media utama dicatat segera setelah upload selesai agar dapat dihapus jika pembuatan/pengunggahan thumbnail gagal. Object URL preview dibersihkan saat lampiran dihapus atau composer ditutup.
- Pemetaan Worker untuk thumbnail `.thumb.jpg` sesuai dengan pola key upload thumbnail.
- `frontend/sw.js` mem-precache aset shell aktif `app-v2.js` dan `app-v2.css`, cache version `kerjamudah-preview-v42`.
- Audit halaman: `index.html` memakai `app-v2.js`/`app-v2.css`; `chat.html` terpisah memakai `chat.js`; `services.html` memakai `app.js`; Explore dan Profile memakai modul masing-masing. Renderer Chat utama dan `chat.js` tidak berjalan bersamaan pada halaman yang sama. `feed.js` belum dihapus karena fitur yang ada di dalamnya belum seluruhnya dipindah dan diuji.
- API checks untuk kode aplikasi `b64ec8a` lulus.
- JavaScript frontend lolos pemeriksaan sintaks setelah perbaikan callback progres unggah. Kesalahan sintaks sementara pada commit `5d59c29` sudah diperbaiki di `b64ec8a`.
- **APK Debug untuk `b64ec8a` berhasil dibangun, dipasang, dan diluncurkan di emulator.** Artifact `kerjamudah-android-debug` tersedia, ukuran 6,515,233 byte. Workflow run: https://github.com/haryantobagus13-hue/kerjamudah/actions/runs/51619048782
- **Signed Release APK untuk `b64ec8a` berhasil dibangun, tanda tangan/package/izin diverifikasi, dipasang, dan diluncurkan di emulator.** Artifact `kerjamudah-android-release` tersedia, ukuran 5,116,189 byte. Workflow run: https://github.com/haryantobagus13-hue/kerjamudah/actions/runs/51619048917
- Untuk versi Feed terbaru (commit frontend `653ef297bcb7e75d4a3dfb960d2c3ace45e29140`), API checks dan validasi sintaks JavaScript lulus (run `51624795000`). Build Debug APK (`51624794807`) dan Signed Release APK (`51624794850`) masih berjalan; jangan anggap APK terbaru selesai sampai kedua workflow selesai dan artefak/instalasi diverifikasi.
- Worker produksi berhasil dideploy untuk perbaikan urutan komentar terbaru pada commit `8198411b2b1241d86d44384ee459b5149f12985d`. Workflow validasi, konfigurasi Wrangler dry-run, deployment, pemeriksaan health/database production, dan endpoint feed publik lulus; pemeriksaan homepage publik tanpa login juga lulus. Tidak ada migrasi atau perubahan data database.
- Endpoint GET komentar kini mengambil 100 komentar terbaru (DESC); frontend membalik urutannya untuk tampilan kronologis dan menampilkan 7 yang paling baru. Ini menghindari pratinjau 7 komentar lama ketika sebuah postingan sudah memiliki lebih dari 100 komentar.
- Shell Feed utama kini menampilkan tombol Simpan/Tersimpan dan Laporkan pada setiap kartu. Simpan memakai endpoint `POST/DELETE /api/feed/posts/:id/save`; status awal menggunakan `is_saved` dari API feed. Laporan memakai endpoint `POST /api/feed/posts/:id/report` yang sudah ada, dengan pilihan alasan dan keterangan melalui dialog tersendiri. Tidak ada route backend atau skema database baru.
- Komentar tidak lagi memakai `prompt()`: tombol Komentar membuka panel inline, memuat komentar dari endpoint GET yang ada, menampilkan 7 komentar terbaru secara default, menyediakan Lihat semua/Sembunyikan, dan mengirim komentar melalui satu submit handler POST. Penghitung komentar diperbarui di kartu setelah berhasil.
- Perubahan Feed dibuat hanya pada `frontend/app-v2.js` dan `frontend/app-v2.css`; tidak menghapus renderer legacy, mengubah database, atau mengubah konfigurasi/deployment Worker/Pages. Perlu uji runtime pada akun nyata untuk memastikan interaksi simpan/laporan/komentar bekerja pada data dan otorisasi sebenarnya.
- Composer kini mencegah perubahan lampiran/penutupan modal saat proses terbit berlangsung. Jika unggahan thumbnail gagal, sesi multipart thumbnail dicoba di-abort; jika pengguna menutup composer atau menghapus file setelah kegagalan, sesi multipart yang tertinggal untuk file tersebut juga dicoba dibatalkan. Mekanisme resume tetap aktif selama composer dipertahankan untuk percobaan ulang.
- Perbaikan cleanup sesi multipart dibuat pada commit `e423e8454f881c2ea2e5c22117b629cd278bf972`. Signed Release build run `51621016869` selesai sukses: APK Release ditandatangani, identitas package/izin diverifikasi, dipasang dan diluncurkan di emulator, artifact diunggah.
- Audit duplikasi MAIN pada 24 Desember 2026: pohon repo berisi 126 file dan tidak ditemukan file dengan blob identik. Pemeriksaan deklarasi fungsi tidak menemukan nama fungsi ganda di file utama shell, modul Chat/Feed yang diperiksa, maupun Worker `index.js`, `feed.js`, `social.js`, `advanced.js`, `auth.js`, `firebase-auth.js`, `chat-inbox.js`, dan `fcm.js`.
- Audit CSS menemukan empat blok aturan yang benar-benar identik dan aman dihapus: salinan kedua `.nav-link{position:relative}` dan `.post-video-play-overlay[hidden]{display:none}` di `app-v2.css`, `.topbar>div{gap:5px!important}` di `styles.css`, serta `.filter-controls button{grid-column:1/-1}` di `social-redesign.css`. Keempat salinan kedua dihapus pada commit `8e4b1a8`, `747feaef`, dan `637e90a`.
- Banyak selector CSS lain memang muncul berulang dengan isi berbeda pada breakpoint/override gaya. Dipertahankan karena bukan duplikasi identik dan penghapusan dapat mengubah tampilan/responsif.
- Pemeriksaan jalur aktif: `index.html` memuat satu shell `app-v2.js` yang menangani feed, chat, dan composer utama. `chat.html` adalah halaman terpisah dan memuat `chat.js`; keduanya tidak dimuat bersamaan pada satu halaman. `feed.js` memiliki composer/upload dan fitur Feed legacy yang terpisah, tetapi tidak direferensikan oleh HTML aktif; ia masih tercantum di Service Worker dan pemeriksaan sintaks. Tidak dihapus karena beberapa fitur legacy belum terbukti seluruhnya dipindahkan.
- Pengiriman pesan pada shell utama tetap dilakukan satu kali melalui API; WebSocket hanya memberi sinyal/sinkronisasi. Polling adalah fallback, bukan jalur pengiriman kedua. Upload composer utama menggunakan satu implementasi `uploadComposerMedia`/multipart; implementasi `uploadPostMedia` pada `feed.js` berada di modul legacy yang tidak dimuat halaman utama.
- Workflow untuk MAIN terbaru sebelum pembaruan catatan ini: API checks run `51636835093`, Debug APK run `51636835081`, dan Signed Release APK run `51636835177` masih antre (queued). Hasil build belum dinyatakan lulus.
- Workflow untuk commit pembersihan CSS `637e90ab19f9d7f2c68bcef6d1fd9599e1365687` kini selesai sukses seluruhnya: API checks run `51622124684`; Debug APK run `51622124729`; Signed Release APK run `51622124853`. Kedua APK berhasil dibangun, diverifikasi, dipasang, dan diluncurkan di emulator. Artifact Debug 6,515,845 byte dan Signed Release 5,116,602 byte tersedia pada GitHub Actions.
- Pemeriksaan lanjutan halaman dan event listener: `index.html` hanya memuat shell `app-v2.js`; halaman Chat terpisah memuat `chat.js`; halaman marketplace memuat `app.js`. Modul tidak tumpang tindih pada halaman yang sama. Beberapa listener dengan event sama ditemukan untuk lifecycle berbeda (misalnya visibilitychange untuk pause video dan pengelolaan koneksi Chat), bukan duplikasi tindakan kirim.
- Pemeriksaan aksi pesan dan unggah diperluas: `chat.js` hanya memasang satu handler per input lampiran (file dan kamera terpisah), satu submit handler form pesan, sedangkan shell utama mengirim pesan melalui API satu kali dan WebSocket hanya sinkronisasi. Polling awal dihentikan saat WebSocket tersambung dan digunakan kembali sebagai fallback. Tidak ditemukan dua handler aktif untuk mengirim pesan atau mengunggah lampiran yang sama pada halaman utama.
- Tidak ada perubahan database/migrasi, data akun, deployment Worker/Pages, atau perubahan produksi dalam audit ini.
- Tidak ada perubahan database/migrasi, data akun, deployment Worker/Pages, atau perubahan produksi dalam siklus ini.

### Belum selesai
1. Uji runtime composer media sungguhan di browser dan APK: foto tunggal, banyak foto, video, batas ukuran/durasi, pembatalan, jaringan terputus/resume, thumbnail gagal, publikasi gagal, dan cleanup media yatim.
2. Audit kontrak upload multipart end-to-end: bentuk respons `list-parts`, penandatanganan part, complete/abort, jenis MIME yang diterima Worker, serta struktur `media_items`.
3. Uji runtime interaksi Feed yang baru dipasang: komentar (7 terbaru, lihat semua/sembunyikan, kirim), simpan/hapus simpan, dan laporkan. Setelah itu lanjutkan follow pemilik, analitik pemilik, filter/paginasi, dan draft; pastikan setiap tombol memiliki handler.
4. Uji Chat runtime dua akun: handshake WebSocket, kirim/terima, tidak ada pesan ganda, reconnect/offline, unread badge/mark-as-read, foto/video/file/lokasi, pencarian, pin, dan fallback polling.
5. Validasi Service Worker v42 di browser/PWA: instalasi, precache aset shell, pembaruan cache, dan mode offline.
6. Uji seluruh Feed dan Chat pada web/APK. Hapus kode lama seperti `feed.js` hanya setelah seluruh fitur pengganti terbukti lengkap, semua referensi diperiksa, dan runtime test lulus.
7. Setelah uji selesai, lakukan audit keamanan/otorisasi route Chat, akses lampiran, batas file, lokasi, presence, broadcast, retry, dan idempotensi.
8. Periksa apakah ada kebutuhan migrasi Durable Object tambahan sebelum deployment; jangan melakukan deployment hanya berdasarkan keberadaan binding.

## 2. Keputusan produk dan arsitektur yang wajib dipertahankan

### Chat
- WebSocket/Cloudflare Durable Objects adalah jalur realtime utama; renderer Chat dan API/polling tetap menjadi cadangan.
- Jangan menjalankan dua renderer bersamaan atau memasang listener ganda. Gunakan state dan database/API yang sama; jangan membuat database kedua.
- Saat WebSocket pulih, sinkronkan pesan yang terlewat dari API. Pengiriman ulang harus idempoten.
- Pertahankan unread badge dan mark-as-read saat percakapan dibuka.
- Fitur sasaran: teks, foto, video, file, lokasi, timestamp, pencarian, pin, presence, reconnect, dan retry.

### UI, navigasi, dan Feed
- Aplikasi adalah komunitas sosial pencarian kerja, feed-first, gaya sosial media ungu-putih elegan dengan permukaan transparan.
- Gunakan emoji secara konsisten untuk ikon navigasi/menu. Navigasi: 🏠 Beranda, 🔍 Temukan Orang, 💬 Ruang Cerita, 👤 Profil Saya; 🔔 Notifikasi terpisah.
- Jenis postingan: Lowongan, Jasa, Keahlian, Cerita/Informasi. Interaksi: suka, komentar, bagikan, buka profil pembuat, kirim pesan, ikuti, simpan, dan laporkan.
- Komentar awal menampilkan 7 terbaru, dengan opsi lihat semua dan sembunyikan.
- Pertahankan galeri foto 1, 2, 3, 4, dan lebih banyak foto; teks posting harus terbaca, paragraf/baris terjaga, tidak terpotong.
- Semua kontrol/tombol harus menjalankan fungsi yang ditampilkan.

### Foto, video, dan performa
- Thumbnail dimuat dahulu; foto asli dimuat saat terlihat. Hentikan/batalkan permintaan yang tidak diperlukan saat media keluar viewport/halaman, lanjutkan saat kembali.
- Cache mencegah unduh ulang namun harus dibatasi dan dikelola agar tidak terus membesar.
- Video tidak autoplay; tampilkan poster/frame awal dan tombol putar. Pause saat keluar viewport, navigasi halaman, atau aplikasi tidak aktif; pertahankan fullscreen.
- Batas feed: foto maksimal 15 MB, video maksimal 100 MB dan 5 menit. Validasi frontend dan Worker harus konsisten.
- Jangan klaim kualitas video adaptif/multi-resolusi selesai sebelum backend menyediakan varian dan pergantian kualitas sebenarnya.

### Temukan Orang, Profil, dan akun
- Temukan Orang mencari nama/username, menampilkan foto, nama, skill, bio, follow/unfollow, status teman, dan shortcut chat. Klik foto/nama membuka profil.
- Profil publik memuat foto profil/cover, nama, bio, info publik, posting/media, skill/jasa, serta jumlah pengikut/mengikuti/teman dan daftar terkait.
- Email, nomor telepon, CV, dan dokumen privat tidak boleh tampil di profil publik.
- Sesi login bertahan sampai logout eksplisit; tombol logout di Profil. Aksi terlindungi mengarahkan pengguna belum login ke Login/Daftar dengan pemberitahuan jelas. Beberapa akun dengan email berbeda tetap didukung.

## 3. Aturan perubahan dan pembersihan kode
1. Sebelum perubahan, fetch MAIN terbaru dan periksa diff serta isi file; jangan memakai SHA lama.
2. Baca catatan ini sebelum memindahkan, mengganti, atau menghapus kode.
3. Klasifikasikan file: dipakai dan dipertahankan, perlu dipindah/diganti, atau kandidat hapus setelah verifikasi.
4. Jangan menghapus file hanya karena tidak dimuat oleh `index.html`. Periksa semua halaman HTML, route/hash, import, Worker routes, service worker/cache, workflow Android, skrip build, dan dokumentasi.
5. Implementasi pengganti harus tersambung dan diuji dahulu; baru hapus kode lama yang benar-benar tidak dipakai dan bersihkan seluruh referensinya.
6. Jangan menghapus renderer Chat cadangan.
7. Pertahankan autentikasi, sesi, database/migrasi, keamanan, API, push notification, dan fitur baru yang masih diperlukan.
8. Jangan mengubah data database atau melakukan perubahan produksi destruktif saat pembersihan frontend.
9. Perbarui catatan progres ini setelah pekerjaan bermakna selesai; hapus status lama yang tidak berlaku, tetapi pertahankan keputusan penting.
10. Verifikasi hasil commit dengan fetch ulang. Klaim build, tes, dan deployment hanya jika ada bukti workflow/hasil uji.

**Aturan utama: satu catatan progres terbaru, tidak menumpuk status lama, tidak menghapus keputusan penting, dan tidak menghapus kode sebelum penggantinya terbukti berfungsi.**


## Pembaruan 25 Desember 2026 — Background autentikasi sosial
- Login dan Daftar tetap menjadi dua halaman terpisah; tidak digabung menjadi dua form pada satu layar.
- Halaman Daftar: panel/form berada di tengah viewport dengan background ilustrasi komunitas profesi KerjaMudah, termasuk pekerja konstruksi berhelm, dan gaya ungu-putih transparan.
- Halaman Login: background ilustrasi komunitas tersendiri dengan palet biru-ungu yang tetap serasi; struktur dan alur login yang telah disetujui dipertahankan, hanya lapisan background dan permukaan kartu yang diberi sentuhan visual.
- Aset ilustrasi disimpan sebagai SVG lokal agar ringan dan bisa ikut terpaket di website/PWA/APK tanpa layanan gambar eksternal.
- Tidak ada perubahan pada API autentikasi, Firebase, sesi, database, atau konfigurasi CAPTCHA. CAPTCHA/Turnstile tetap dibatalkan sesuai keputusan pengguna.
- Perubahan kode MAIN: `frontend/register.html`, `frontend/auth.css`, `frontend/auth-register-bg.svg`, dan `frontend/auth-login-bg.svg`.
- Status verifikasi: file sudah dikomit dan di-fetch ulang. Pemeriksaan tampilan nyata di browser dan APK serta hasil workflow build masih harus dilakukan; jangan menyatakan deployment atau APK terbaru selesai sebelum workflow terkait sukses.
