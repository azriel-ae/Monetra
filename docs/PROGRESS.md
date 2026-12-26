# Progres & Status Proyek

Terakhir diperbarui: 2026-12-25 · Versi: **2.0.0**

## Ringkasan fase (semua selesai)

| Fase | Status | Hasil |
| --- | --- | --- |
| 1. Audit repository | ✅ | [REDESIGN-AUDIT.md](REDESIGN-AUDIT.md) |
| 2. Arsitektur produk & UX | ✅ | 10 halaman, IA baru, [DECISIONS.md](DECISIONS.md) |
| 3. Design system | ✅ | `styles.css` v2 "Ledger", font self-hosted, ikon Lucide-style |
| 4. UI/UX redesign total | ✅ | Semua halaman + modal + drawer + toast + dialog |
| 5. Fitur | ✅ | Pencarian/filter/sort transaksi, halaman anggaran + riwayat, estimasi target, kalender, recurring, insight, pusat notifikasi |
| 6. Offline-first | ✅ | Font precache, SW v8, indikator offline, semua fitur inti offline |
| 7. Android (Capacitor) | ✅ | `capacitor.config.ts` + sumber ikon/splash SVG + appId `com.azriel.monetra` (project android dibangun ulang dari sumber) |
| 8. GitHub Actions | ✅ | `ci.yml` (test+build) dan `android-apk.yml` (APK debug + release signed opsional) |
| 9. Testing | ✅ | 22 unit test kalkulasi (vitest), build production hijau, E2E manual via browser headless (transaksi, target, setoran, semua halaman) |
| 10. Dokumentasi & handover | ✅ | README + docs/ lengkap |

## Hasil pengujian aktual (lingkungan pengembangan)

- `npm test` — 22/22 lulus (aturan saldo & anti double-counting, utilisasi
  anggaran, plan & estimasi target, tanggal recurring termasuk clamp akhir
  bulan, tren, insight, validasi backup v1 & v2, error Indonesia).
- `npm run build` — production build sukses tanpa error TypeScript/template.
- Uji fungsional browser (headless): pembuatan transaksi → dashboard ter-update
  (pemasukan Rp5.000.000, insight surplus muncul); pembuatan target
  (plan harian/mingguan/bulanan benar); setoran Rp500.000 → saldo utama
  turun 5.000.000 → 4.500.000 dan saldo tabungan 500.000 (aturan akuntansi
  terverifikasi di aplikasi nyata); navigasi 10 halaman tanpa error console.
- Build APK Android diuji via GitHub Actions setelah di-push (workflow
  `android-apk.yml`) — periksa tab Actions untuk log terbaru.

## Yang belum ada / batasan yang disadari

1. **Web Push di APK tidak tersedia** — WebView Android tidak mendukung
   PushManager. Notifikasi in-app tetap berfungsi; pengingat harian 09.00
   hanya aktif di PWA (browser).
2. **Transaksi berulang tidak berjalan saat aplikasi tertutup** — mengejar
   ketertinggalan saat aplikasi dibuka.
3. **Tidak ada sinkronisasi antar perangkat** — sesuai desain local-first;
   gunakan backup/restore JSON.
4. **AI tidak tersedia offline** — dan hanya aktif setelah persetujuan.
5. **Rilis APK bertanda tangan** membutuhkan konfigurasi GitHub Secrets
   (lihat ANDROID-BUILD.md); tanpa itu workflow tetap menghasilkan debug APK.
