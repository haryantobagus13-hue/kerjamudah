# KerjaMudah API — starter backend

## Konfigurasi
1. Jalankan `npm install`.
2. Buat secret `DATABASE_URL` dari project Neon KerjaMudah (jangan pernah commit file `.env`).
3. Buat secret acak kuat `JWT_SECRET` minimal 32 byte.
4. Jalankan `npm run dev` untuk uji lokal.
5. Deploy dengan `npm run deploy`.

## Catatan
- API ini starter untuk health, kategori, katalog, dan membuat pesanan untuk user yang sudah terautentikasi.
- Endpoint order memerlukan JWT valid dengan `sub` berisi UUID pengguna.
- Registrasi/login belum diaktifkan dalam starter ini; perlu implementasi hashing password, rate limiting, email/OTP verification, reset password, dan proteksi brute force sebelum publik.
- Endpoint pembayaran belum dibuat. Jangan menganggap pesanan sebagai pembayaran berhasil.
- Komisi 10% hanya nilai perhitungan awal dan harus disepakati dalam syarat layanan.
- Jangan pernah memasukkan `DATABASE_URL` atau `JWT_SECRET` ke frontend.