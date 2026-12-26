# Deployment Monetra

Monetra punya tiga jalur rilis: **PWA (Vercel)**, **APK Android (GitHub
Actions)**, dan **build lokal**.

## 1. PWA via Vercel (utama)

1. Push ke `main` — Vercel (jika repo dihubungkan) otomatis build & deploy.
   Konfigurasi sudah dibaca dari `vercel.json` (framework Angular, output
   `dist/monetra/browser`, rewrite SPA, header cache, cron push harian).
2. **Environment variables** (Project → Settings → Environment Variables):

   | Nama | Wajib? | Keterangan |
   | --- | --- | --- |
   | `GOOGLE_GEMINI_API` | untuk AI | kunci Gemini (alias `GEMINI_API_KEY`/`GOOGLE_API_KEY` juga diterima). Tanpa ini, AI menolak dengan pesan jelas; fitur lain normal. |
   | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | untuk pengingat harian | `npx web-push generate-vapid-keys`. |
   | `CRON_SECRET` | untuk cron push | rahasia acak ≥16 karakter; Vercel memanggil `/api/push/send` dengan `Authorization: Bearer <CRON_SECRET>`. |
   | `KV_REST_API_URL` / `KV_REST_API_TOKEN` | untuk push | otomatis saat Upstash Redis dihubungkan via Vercel Marketplace. |

3. Deploy ulang setelah menambah/mengubah environment variables (variabel baru
   tidak aktif pada deployment lama).

## 2. APK Android via GitHub Actions

Lihat [ANDROID-BUILD.md](ANDROID-BUILD.md) — push ke `main` memicu workflow
`android-apk.yml`; APK diunduh dari tab **Actions → Artifacts**. Rilis
bertanda tangan perlu GitHub Secrets (keystore tidak pernah masuk repo).

## 3. Build lokal

```bash
npm ci
npm run build     # PWA → dist/monetra/browser
# APK (butuh Java 21 + Android SDK):
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

## Checklist rilis versi baru

1. Naikkan `version` di `package.json` (satu-satunya sumber versi).
   Version code APK dihitung otomatis: `major*10000 + minor*100 + patch`.
2. Pastikan versi di `src/app/version.ts` sama (ditampilkan di UI).
3. Jika ada perubahan aset shell/icon/font → naikkan `CACHE` di `public/sw.js`.
4. Push ke `main` → CI (test+build) dan workflow APK berjalan.
5. Untuk rilis GitHub Release bertanda tangan: jalankan workflow
   **Android APK → Run workflow** (manual dispatch) setelah Secrets siap.

## Domain khusus (opsional)

Di Vercel: Project → Domains. Setelah domain HTTPS aktif, PWA installable dari
domain tersebut; tidak ada langkah tambahan (TWA/Digital Asset Links tidak
dipakai karena APK dibangun dengan Capacitor).
