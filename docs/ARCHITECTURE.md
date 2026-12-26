# Arsitektur Monetra v2.0

Dokumen ini menjelaskan arsitektur setelah redesign v2.0. Untuk audit yang mendasari
perubahan ini, lihat [REDESIGN-AUDIT.md](REDESIGN-AUDIT.md).

## Prinsip dasar

1. **Local-first.** IndexedDB (Dexie) adalah satu-satunya sumber data keuangan.
   Tidak ada data keuangan yang dikirim ke server tanpa persetujuan eksplisit (AI).
2. **Kalkulasi murni.** Seluruh matematika keuangan ada di `finance-math.ts` — tanpa
   Angular, tanpa I/O — sehingga bisa diuji menyeluruh dengan vitest.
3. **Satu sumber kebenaran.** `FinanceService` mengekspos data sebagai Angular
   signals; setiap halaman membuat `computed()` sendiri, tidak ada state ganda.
4. **UI terpusat.** Navigasi, modal, dan dialog konfirmasi dikendalikan `UiService`
   sehingga perilaku konsisten di semua halaman.

## Lapisan

```
┌──────────────────────────────────────────────────────┐
│ Halaman (src/app/pages/*) — 10 komponen standalone   │
│   dashboard, transactions, savings, budget,          │
│   analytics, calendar, recurring, ai,                │
│   notifications, settings                            │
├──────────────────────────────────────────────────────┤
│ Shell & UI umum                                       │
│   app.component (sidebar/topbar/bottom-nav)          │
│   modals.component (semua form modal)                │
│   tx-detail.component (drawer detail)                │
│   toast.service, ui.service (confirm/dialog/nav)    │
├──────────────────────────────────────────────────────┤
│ Domain services                                       │
│   finance.service  — CRUD + materialisasi recurring  │
│   backup.service   — backup/restore/CSV (validasi)   │
│   notification.service — Web Push + notifikasi lokal  │
│   install.service  — alur install PWA                │
├──────────────────────────────────────────────────────┤
│ Kalkulasi murni: finance-math.ts (teruji 22+ test)   │
├──────────────────────────────────────────────────────┤
│ Persistensi: database.service.ts (Dexie v3)          │
└──────────────────────────────────────────────────────┘
```

## Basis data (Dexie v3, migrasi additive)

| Tabel | Isi | Perubahan di v3 |
| --- | --- | --- |
| `transactions` | transaksi pemasukan/pengeluaran | index baru `recurringId` |
| `goals` | target tabungan | — |
| `entries` | setoran/penarikan tabungan | — |
| `budgets` | anggaran kategori per bulan | — |
| `recurring` | **baru** — aturan transaksi berulang | tabel baru |
| `attachments` | lampiran (Blob) | — |
| `notifications` | notifikasi in-app (dipakai penuh sekarang) | — |
| `settings` | preferensi (nama, consent AI) | — |

Nama tabel dan skema lama tidak berubah, sehingga:
- data pengguna v1 tetap terbaca tanpa migrasi data;
- personalisasi push di service worker (yang membaca IndexedDB mentah via
  `indexedDB.open('monetra-local')`) tetap kompatibel;
- backup format v1 tetap bisa di-restore (validator menerima `recurring` opsional).

## Aturan akuntansi

Dijamin oleh `finance-math.ts` dan unit test:

- `computeMainBalance = Σincome − Σexpense − Σdeposit + Σwithdrawal`
- `computeSavingsBalance = Σdeposit − Σwithdrawal`
- Setoran/penarikan tidak pernah masuk `income`/`expense` → tidak ada double counting.
- `monthlyTotals` juga menghitung `netWorthChange = (income−expense) − savingsNet`.

## Transaksi berulang

Model: aturan menyimpan `nextDate` (tanggal berikutnya yang belum dicatat).
Saat aplikasi dibuka, `materialiseRecurring()`:

1. mengambil semua aturan aktif yang `nextDate <= hari ini`;
2. untuk setiap tanggal jatuh tempo (`dueDates`, maksimal 60 kejadian untuk
   aturan berumur panjang), menulis transaksi dengan `recurringId`;
3. pencegahan duplikat dua lapis: `recurringId` + tanggal sudah ada di tabel
   transaksi → dilewati; `nextDate` diperbarui ke tanggal pertama setelah hari ini;
4. web app tidak bisa berjalan saat ditutup — hal ini dijelaskan jujur di UI.

## Navigasi & state

- Navigasi hash (`#/halaman`) — tanpa Angular Router (keputusan v1 yang
  dipertahankan; lihat DECISIONS.md).
- `UiService` memegang: `page`, `month` (bulan terpilih dibagikan lintas
  halaman), `modal` + konteksnya, dialog konfirmasi berbasis Promise, dan
  status online.
- Dialog `confirm()` dan `prompt()` native dihapus — diganti komponen design
  system (aman di WebView).

## Offline

- Aplikasi shell + font self-hosted (Fraunces + Inter, `public/fonts/`) di-precache
  service worker (`monetra-shell-v8`).
- Aset hashed: cache-first. Navigasi: network-first dengan fallback cache.
- `/api/*` dan Gemini **tidak pernah** di-cache.
- Semua fitur inti (transaksi, anggaran, tabungan, analisis, kalender,
  berulang, backup) 100% offline. AI dan sinkronisasi Web Push butuh online.
- Halaman AI menampilkan banner status offline.

## Keamanan

- Kunci Gemini hanya di environment Vercel (`api/ai/chat.js`), tidak pernah
  masuk bundle Angular/APK.
- Rate limit per IP (12 req/menit), validasi payload, batas ukuran body,
  system instruction anti prompt-injection.
- AI aktif hanya setelah persetujuan eksplisit; snapshot berisi angka ringkas.
- Endpoint push memvalidasi langganan secara ketat; cron dilindungi `CRON_SECRET`.
- Backup divalidasi tabel-per-tabel sebelum ditulis (ID, nominal integer aman,
  tanggal valid, referensi goal konsisten).

## Android (Capacitor)

Dipilih daripada TWA karena aset web disajikan lokal dari WebView — IndexedDB
dan service worker berjalan tanpa internet sama sekali. Detail:
[ANDROID-BUILD.md](ANDROID-BUILD.md). Batasan yang disadari: Web Push (VAPID)
tidak tersedia di WebView — notifikasi in-app tetap berfungsi.

## CI/CD

- `.github/workflows/ci.yml` — npm ci → vitest → build production (semua push/PR).
- `.github/workflows/android-apk.yml` — build APK (push ke main + manual dispatch);
  signed release opsional via GitHub Secrets; artifact diunggah ke tab Actions.
- Vercel — deploy PWA dari repo (lihat DEPLOYMENT.md).
