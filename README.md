# KerjaMudah — Versi 2

Fokus produk: marketplace jasa online dan jasa lokal yang mudah dipahami di layar HP.

## Struktur
- `frontend/` — PWA pratinjau responsif, kategori, pencarian, contoh layanan, form permintaan dan form penyedia.
- `worker/` — starter Cloudflare Worker API dengan Neon serverless driver.
- `database/` — catatan skema awal Neon.

## Status yang jujur
- Frontend masih mode pratinjau: layanan contoh dan data form disimpan di perangkat, belum sinkron antar pengguna.
- Database Neon KerjaMudah memiliki 9 tabel dasar; migration profil satu-akun sedang diuji di branch terpisah.
- Backend Worker masih belum dipasang/di-deploy ke Cloudflare. Branch fitur `feat/account-profile-foundation` menambahkan akun `member` tunggal dan API profil dasar; belum digabung atau dipublikasikan.
- Belum ada login produksi, otorisasi admin final, upload gambar, chat, notifikasi, payment gateway, webhook, payout, refund/dispute, atau APK.
- Jangan menerima uang sungguhan dari pratinjau ini.

## Model awal yang pernah disepakati
- Komisi platform: 10% per pesanan selesai (belum ditagih otomatis).
- Premium penyedia: Rp15.000/bulan (belum diaktifkan).
- Promosi unggulan: Rp30.000/bulan (belum diaktifkan).
- Iklan ditunda sampai trafik cukup.

## Cara menjalankan frontend
Buka `frontend/index.html` untuk melihat tampilan. Untuk menguji PWA, sajikan melalui HTTPS atau server lokal.

## Cara menyiapkan backend
Lihat `worker/README.md`. Simpan `DATABASE_URL` dan `JWT_SECRET` hanya sebagai secrets Cloudflare. Jangan menaruh kredensial di GitHub.

## Keamanan pembayaran
Pembayaran harus melalui penyedia pembayaran berizin yang mendukung model marketplace/split settlement dan pencairan. Webhook diverifikasi server-side. Jangan menyimpan dana pelanggan di rekening pribadi atau membuat dompet escrow sendiri tanpa kajian hukum dan mitra pembayaran.

## Checklist pembangunan
1. [x] Buat project Neon KerjaMudah dan 9 tabel awal.
2. [x] Buat rancangan UI PWA responsif versi 2.
3. [x] Buat repository GitHub KerjaMudah.
4. [ ] Pasang Worker Cloudflare dan secret database dengan aman.
5. [ ] Lengkapi login dan verifikasi kontak; satu akun `member` untuk aktivitas pelanggan/penyedia, admin tetap terpisah.
6. [ ] Lengkapi profil sederhana, CV tersimpan, katalog, upload gambar, pesanan dan status.
7. [ ] Tambahkan panel admin aman, audit log dan moderasi.
8. [ ] Pilih payment provider legal, sandbox, webhook, refund dan payout.
9. [ ] Uji keamanan, privasi, syarat layanan dan transaksi.
10. [ ] Deploy PWA, lalu bungkus APK Android setelah stabil.


## Private profile photo storage

The Worker avatar endpoints use the private Neon Object Storage bucket `user-uploads`:

- `POST /api/profile/avatar`: authenticated raw-image upload (JPG, PNG, WebP; maximum 5 MiB).
- `DELETE /api/profile/avatar`: authenticated removal.
- `GET /api/profile`: returns the profile and a short-lived signed read URL when an avatar exists.

Store only the object key in `user_profiles.avatar_url`; never store a presigned URL. The Worker needs branch-specific Neon S3 settings supplied as Worker environment bindings/secrets:

- `AWS_ACCESS_KEY_ID` — scoped Neon credential token ID.
- `AWS_SECRET_ACCESS_KEY` — matching scoped S3 secret (secret binding).
- `AWS_ENDPOINT_URL_S3` — endpoint for the same Neon branch.
- `AWS_REGION` — region for the same Neon branch.

Use a Neon credential restricted to `storage:read` and `storage:write`, scoped to the relevant branch. Keep test and production credentials separate; do not commit credentials to Git or expose them in the browser. The bucket must remain `private`. A production Worker must use production-branch endpoint and credentials, not the test branch.
