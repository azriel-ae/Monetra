# Keputusan Desain & Teknis (ADR ringkas)

## D1 — Tetap single-page dengan navigasi hash, tanpa Angular Router
**Status: dipertahankan dari v1.**
Alasan: router menambah kompleksitas untuk kebutuhan navigasi yang sederhana
(10 halaman tanpa parameter). Hash routing v1 sudah menghandle back/forward,
share, dan restore state. Risiko regresi tidak sepadan. Bila kelak ada
kebutuhan deep-link bertingkat (mis. `/transaksi/42`), migrasi ke router
sebaiknya dilakukan terpisah dengan dedikasi penuh.

## D2 — Memecah monolit AppComponent menjadi 10 komponen halaman
**Status: baru di v2.**
v1: satu komponen 570 baris TS + 551 baris HTML. v2: shell (`app.component`)
menjadi host tipis; tiap halaman komponen standalone dengan template sendiri.
Modal tetap terpusat di `modals.component` (pola v1 yang terbukti aman untuk
konsistensi data). Manfaat: perubahan satu halaman tidak menyentuh halaman
lain, change detection lebih sempit.

## D3 — Kalkulasi keuangan dipisah ke modul murni `finance-math.ts`
**Status: baru di v2.**
Semua rumus (saldo, anggaran, plan tabungan, estimasi, recurring, insight,
validasi backup) menjadi fungsi murni tanpa dependency Angular. Ini memungkinkan
unit test 22 skenario tanpa TestBed, dan menjamin perubahan rumus selalu
terverifikasi sebelum rilis.

## D4 — Capacitor, bukan TWA, untuk APK
**Status: baru di v2.**
TWA bergantung penuh pada domain HTTPS yang online (Custom Tabs) dan Digital
Asset Links; tanpa koneksi, TWA blank. Monetra offline-first membutuhkan aset
lokal: Capacitor menyajikan bundle dari `https://localhost` via
WebViewAssetLoader sehingga IndexedDB + service worker bekerja offline penuh.
Konsekuensi yang diterima: Web Push tidak berfungsi di WebView (notifikasi
in-app tetap berfungsi); ukuran APK lebih besar; build butuh Android SDK
(ditangani GitHub Actions).

## D5 — Font self-hosted (Fraunces + Inter)
**Status: baru di v2 (mengganti DM Sans/Manrope via Google Fonts CDN).**
Font CDN memutus prinsip offline-first (fallback ke font sistem saat offline
pertama). Font latin subset disertakan dalam `public/fonts/` dan di-precache
service worker. Identitas tipografi bergeser ke editorial (serif display
Fraunces untuk angka/judul + Inter untuk UI).

## D6 — Desain "Ledger" (editorial fintech)
**Status: baru di v2.**
Palet: warm off-white `#FAF9F5`, surface putih, charcoal `#23272E`, slate
`#6B7480`, navy `#1E3A5F`, terracotta `#C0653F`, teal income `#2E7D71`, coral
expense `#C05A54`. Dihindari (sesuai arahan): gradien, neon, glassmorphism
(animasi "liquid glass" bottom nav v1 dihapus), glow, emoji sebagai ikon,
kartu membulat berlebihan. Ikon: sprite SVG gaya Lucide konsisten
(`icons.component.ts`).

## D7 — Restore backup dua langkah dengan validasi menyeluruh
**Status: mengganti `prompt()` v1.**
Langkah 1: file dibaca dan divalidasi (skema per tabel) — error Indonesia yang
bisa dimengerti. Langkah 2: dialog pilihan mode (gabung/ganti) dengan ringkasan
isi file; mode ganti meminta konfirmasi kedua dan membuat backup otomatis
sebelum menghapus. `prompt()`/`confirm()` native dihapus dari seluruh aplikasi
(diblokir di banyak WebView).

## D8 — Notifikasi in-app memakai tabel yang sudah ada
**Status: v1 punya tabel `notifications` yang tidak terpakai; v2 memakainya.**
Halaman Notifikasi baru menampilkan riwayat (peringatan anggaran, setoran,
target tercapai, recurring) dengan badge belum-dibaca di sidebar/topbar.

## D9 — Transaksi berulang dimaterialisasi saat aplikasi dibuka
**Status: baru di v2.**
Web tidak punya background job saat aplikasi tertutup. Kebijakan jujur: aturan
mengejar ketertinggalan saat app dibuka, dengan pencegahan duplikat ganda
(`recurringId`+tanggal, dan `nextDate` maju). UI menjelaskan batasan ini
secara eksplisit; tidak ada klaim "berjalan otomatis saat aplikasi tertutup".

## D10 — Model Gemini dipertahankan
`api/ai/chat.js` mencoba `gemini-3.5-flash-lite` → `gemini-3.5-flash` →
`gemini-2.5-flash-lite` dengan fallback per status. Tidak ada alasan teknis
untuk mengubah daftar model ini; kunci tetap di server.

## D11 — File `PUSH-GITHUB.md` dihapus
Dokumen lama untuk mem-push source code "tanpa .git" ke repo baru — tidak
relevan lagi karena repo sudah ada di GitHub dengan CI/Actions sendiri.
Petunjuk deploy dipindah ke [DEPLOYMENT.md](DEPLOYMENT.md).

## D12 — Repository 100% teks: aset biner di-generate saat build
**Status: baru di v2.**
Ikon PNG dan font woff2 tidak pernah di-commit sebagai biner. Font disalin
dari package npm `@fontsource-variable/{inter,fraunces}` (subset latin,
sumbu wght+opsz) dan ikon PNG dirasterisasi dari sumber SVG
(`public/icons/*.svg`, `public/favicon.svg`) memakai `sharp` — keduanya oleh
hook `prebuild`/`prestart` (`scripts/write-binary-assets.mjs`). Hanya dua
gambar notifikasi tanpa sumber vektor (`badge-96.png`, `notif-banner.png`)
yang disimpan sebagai base64 di `scripts/assets/*.b64`. Project Android
dibangun ulang dari `capacitor.config.ts` + `resources/*.svg` oleh workflow.
Alasan: diff binary tidak bisa di-review, git tidak bisa merge-nya, npm
menjamin font identik bit-per-bit di semua mesin, dan pipeline CI tetap
deterministik. Konsekuensi: menjalankan `npx ng build` langsung (tanpa
`npm run build`) melewati generasi aset.
