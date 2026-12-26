# Panduan Handover Monetra v2.0

Dokumen ini untuk developer yang melanjutkan pengembangan. Baca berurutan:
[ARCHITECTURE.md](ARCHITECTURE.md) → [DECISIONS.md](DECISIONS.md) → dokumen ini.

## Setup

```bash
git clone https://github.com/azriel-ae/Monetra.git
cd Monetra
npm ci            # Node >= 22.12
npm start         # http://localhost:4200
npm test          # unit test kalkulasi keuangan
npm run build     # dist/monetra/browser
```

Untuk APK Android lokal: [ANDROID-BUILD.md](ANDROID-BUILD.md) (butuh Android
Studio / SDK + Java 21).

## Peta kode — mulai dari mana

| Ingin mengubah… | File |
| --- | --- |
| Rumus keuangan | `src/app/finance-math.ts` + test di `finance-math.spec.ts` (WAJIB update test) |
| Skema database | `src/app/database.service.ts` — tambah `version(n)` baru, jangan ubah versi lama |
| Halaman | `src/app/pages/<nama>.component.ts/.html` |
| Modal/form | `src/app/modals.component.ts/.html` (state form + `onOpen`) |
| Navigasi/modal/konfirmasi | `src/app/ui.service.ts` |
| Design token (warna, radius) | `src/styles.css` bagian `:root` |
| Ikon | `src/app/icons.component.ts` (sprite SVG) |
| Service worker | `public/sw.js` — naikkan `CACHE` versi setiap perubahan |
| Ikon aplikasi | `public/icons/*.svg` (PWA PNG dirasterisasi) + `scripts/assets/*.b64` (badge/banner notif) → `npm run assets`; font dari npm `@fontsource-variable/*`; `resources/*.svg` (Android) → `@capacitor/assets` |
| API Gemini/Push | `api/` (serverless Vercel) |

## Konvensi penting

1. **Nominal selalu integer Rupiah** — tidak ada desimal; validasi
   `Number.isSafeInteger`.
2. **Tanggal transaksi format `YYYY-MM-DD`** (waktu lokal), createdAt ISO UTC.
3. **Setiap perubahan `finance-math.ts` harus disertai test.** CI memblokir
   push yang gagal test atau build.
4. **Migrasi Dexie hanya additive**: tambah `version(n+1).stores(...)`; jangan
   pernah mengubah deklarasi versi lama (data pengguna rusak jika skema
   history berubah).
5. **Tidak ada `any`.** strict + strictTemplates aktif.
6. **Emoji tidak dipakai di UI** — ikon dari sprite.
7. **Konfirmasi destruktif** selalu lewat `ui.confirm(...)` (Promise), bukan
   `window.confirm`.

## Alur data (contoh: tambah transaksi)

```
modals.component saveTransaction()
  → finance.addTransaction()        # Dexie add + refresh signals
  → halaman re-render otomatis      # computed() dari signals
  → warnBudgets()                   # notifikasi lokal + tabel notifications
```

## Alur backup/restore

```
settings → BackupService.pickRestore(file)
  → validateBackup()  (finance-math.ts; lempar pesan error Indonesia)
  → modal 'restore-mode' (gabung / ganti)
  → doRestore(mode)   (ganti = auto-backup + konfirmasi ganda)
```

## Menambah halaman baru

1. Buat `src/app/pages/<nama>.component.ts` (standalone, `CommonModule`).
2. Tambahkan selector di `app.component.html` (`*ngIf="ui.page()==='<nama>'"`).
3. Tambahkan `'nama'` ke `Page`, `PAGES`, dan `PAGE_TITLES` di `ui.service.ts`.
4. Tambahkan tombol di sidebar + more-sheet (mobile).
5. Ikon baru: tambah `<symbol>` di `icons.component.ts`.

## Kondisi yang perlu diketahui

- Repo ini **100% teks**: font woff2 disalin dari package npm
  (`@fontsource-variable/*`), ikon PNG dirasterisasi dari SVG (`sharp`), dan
  dua gambar notifikasi tetap base64 (`scripts/assets/`) — semuanya oleh hook
  `prebuild`/`prestart`. Menjalankan `npx ng build` / `npx ng serve` langsung
  (tanpa npm run) melewati hook ini.
- `PUSH-GITHUB.md` sudah dihapus (lihat DECISIONS D11).
- Project Android (`android/`) **tidak di-commit** — dibangun dari sumber oleh
  `npm run android:prepare` (lokal) atau workflow GitHub Actions (CI).
  `android/app/src/main/assets/public/` berisi hasil sync build web.
- `public/fonts/*.woff2` adalah subset latin dari variable font — teks
  Indonesia sepenuhnya tercakup.
- `docs/angular-logo.svg` dihapus — README v2 memakai ikon Monetra.
