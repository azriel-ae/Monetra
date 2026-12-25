<p align="center">
  <img src="public/icons/icon-192.png" alt="Monetra" width="96" height="96">
</p>

<h1 align="center">Monetra</h1>

<p align="center">
  Pengelola keuangan pribadi berbasis <b>Angular</b> — offline-first, asisten AI, dan APK Android
</p>

<p align="center">
  <img alt="Angular 21" src="https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-offline--first-1E3A5F">
  <img alt="Tests" src="https://img.shields.io/badge/tests-vitest-6E9F18">
  <img alt="Android" src="https://img.shields.io/badge/Android%20APK-Capacitor-3DDC84?logo=android&logoColor=white">
  <img alt="Deploy" src="https://img.shields.io/badge/deploy-Vercel-000000?logo=vercel&logoColor=white">
</p>

---

## Apa itu Monetra

Monetra adalah aplikasi manajemen keuangan pribadi yang **seluruh datanya tersimpan di perangkat
Anda** (IndexedDB) — bukan di cloud. Semua fitur inti bekerja penuh tanpa internet.

**Fitur:**

- **Transaksi** — pemasukan/pengeluaran dengan kategori, catatan, foto bukti, pencarian, filter
  (jenis, kategori, rentang tanggal), sortir, detail lengkap, dan export CSV.
- **Anggaran** — batas per kategori per bulan, utilisasi real-time, indikator terlewati,
  riwayat 6 bulan, dan salin-anggaran-dari-bulan-lalu.
- **Tabungan** — banyak target dengan rencana harian/mingguan/bulanan, riwayat setoran/penarikan,
  estimasi tanggal tercapai dari ritme menabung aktual, dan bagian target selesai.
- **Analisis** — tren 6 bulan pemasukan vs pengeluaran, pertumbuhan tabungan kumulatif,
  komposisi kategori, perbandingan bulan-ke-bulan, dan indikator kesehatan keuangan.
- **Kalender keuangan** — lihat arus kas per tanggal dalam tampilan kalender.
- **Transaksi berulang** — gaji/tagihan/subscription dicatat otomatis tiap periode saat aplikasi dibuka.
- **Insight otomatis** — kenaikan pengeluaran, anggaran terlewati, kecepatan menabung — semuanya dari data nyata.
- **Asisten AI (Gemini)** — opsional, dengan persetujuan eksplisit; kunci API hanya di server.
- **Backup/Restore** — file JSON tervalidasi penuh, mode gabung atau ganti, plus export CSV.
- **PWA + APK Android** — install dari browser, atau bangun APK via GitHub Actions (Capacitor).

**Aturan akuntansi (dijamin unit test):**

```
Saldo utama    = pemasukan − pengeluaran − setoran + penarikan
Saldo tabungan = setoran − penarikan
```

Setoran/penarikan adalah transfer internal — bukan pengeluaran/pemasukan — sehingga tidak
terjadi double counting.

## Mulai cepat

```bash
npm ci          # Node >= 22.12
npm start       # dev server di http://localhost:4200
npm test        # unit test kalkulasi keuangan (vitest)
npm run build   # build production → dist/monetra/browser
```

## Struktur utama

```
src/app/
  finance-math.ts       # seluruh kalkulasi keuangan (murni, teruji)
  finance.service.ts    # state (signals) + CRUD IndexedDB (Dexie)
  database.service.ts   # skema Dexie v3 (migrasi additive)
  ui.service.ts         # navigasi, modal, konfirmasi, status online
  backup.service.ts     # backup/restore/CSV tervalidasi
  app.component.*      # shell (sidebar, topbar, bottom nav)
  modals.component.*   # seluruh modal form terpusat
  tx-detail.component.*# drawer detail transaksi
  pages/                # 10 halaman (dashboard…settings)
api/                    # serverless Vercel: Gemini AI + Web Push
public/sw.js            # service worker (precache + push)
android/                # project Capacitor (dibangun ulang dari sumber — lihat docs)
.github/workflows/      # CI + build APK otomatis
```

Dokumentasi lengkap ada di folder [`docs/`](docs/): [arsitektur](docs/ARCHITECTURE.md),
[keputusan desain](docs/DECISIONS.md), [progres](docs/PROGRESS.md),
[handover](docs/HANDOVER.md), [deploy](docs/DEPLOYMENT.md), dan
[build APK Android](docs/ANDROID-BUILD.md) — mulai dari situ.

## Lisensi & kontribusi

Proyek pribadi. Kontribusi dalam bentuk issue/PR dipersilakan.
