# KerjaMudah — Versi 2

Fokus produk: marketplace jasa online dan jasa lokal yang mudah dipahami di layar HP.

## Struktur
- `frontend/` — PWA pratinjau responsif, kategori, pencarian, contoh layanan, form permintaan dan form penyedia.
- `worker/` — starter Cloudflare Worker API dengan Neon serverless driver.
- `database/` — catatan skema awal Neon.

## Status yang jujur
- Frontend masih mode pratinjau: layanan contoh dan data form disimpan di perangkat, belum sinkron antar pengguna.
- Database Neon KerjaMudah sudah dibuat dan 9 tabel awal sudah diverifikasi.
- Backend Worker adalah starter source, belum dipasang/di-deploy ke Cloudflare.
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
5. [ ] Lengkapi login, verifikasi kontak, dan role customer/provider/admin.
6. [ ] Lengkapi profil, katalog, upload gambar, pesanan dan status.
7. [ ] Tambahkan panel admin aman, audit log dan moderasi.
8. [ ] Pilih payment provider legal, sandbox, webhook, refund dan payout.
9. [ ] Uji keamanan, privasi, syarat layanan dan transaksi.
10. [ ] Deploy PWA, lalu bungkus APK Android setelah stabil.
