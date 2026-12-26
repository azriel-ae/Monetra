# Build APK Android — Monetra

Monetra dibangun menjadi APK menggunakan **Capacitor** (keputusan lengkap di
[DECISIONS.md](DECISIONS.md) D4). Dokumen ini merangkum cara kerjanya, secrets
yang dibutuhkan, dan cara mengunduh APK.

## Mengapa Capacitor (bukan TWA)

| | Capacitor | TWA (Bubblewrap) |
| --- | --- | --- |
| Sumber aplikasi | Aset lokal di WebView | Halaman web (butuh domain online) |
| Offline penuh | ✅ IndexedDB + service worker berjalan tanpa internet | ❌ Butuh koneksi untuk memuat domain |
| Digital Asset Links | Tidak perlu | Wajib per domain |
| Web Push (VAPID) | ❌ tidak tersedia di WebView | tergantung Chrome |
| Ukuran | Lebih besar (~5–8 MB) | Sangat kecil |

Karena Monetra offline-first, aset lokal adalah kebutuhan pokok — TWA yang
blank saat offline tidak memenuhi standar produk.

## Cara build otomatis (GitHub Actions)

1. Push ke `main` (atau buka tab **Actions → Android APK → Run workflow**).
2. Workflow `.github/workflows/android-apk.yml` menjalankan:
   checkout → Node 22 → Java 21 (Temurin) → Android SDK → `npm ci` →
   `npm run build` → `npx cap sync android` → patch `versionCode`/`versionName`
   dari `package.json` → `gradlew assembleDebug` (+ `assembleRelease` bila
   keystore tersedia).
3. Selesai → unduh dari **Actions → run terbaru → Artifacts**:
   - `Monetra-APK-debug` — selalu ada (debug, untuk uji coba).
   - `Monetra-APK-release` — hanya jika keystore dikonfigurasi.
4. Manual dispatch dengan keystore juga membuat **GitHub Release** dengan tag
   `v<versi>` dan APK terlampir.

## Versi

- `versionName` diambil dari `package.json` (mis. `2.0.0`).
- `versionCode` = `major×10000 + minor×100 + patch` (mis. 2.0.0 → 20000).
- Naikkan versi cukup di `package.json` — workflow mem-patch
  `android/app/build.gradle` otomatis.

## APK bertanda tangan (opsional tapi disarankan untuk distribusi)

Buat keystore sekali (simpan dengan aman, jangan pernah commit):

```bash
keytool -genkey -v -keystore monetra-release.keystore -alias monetra \
  -keyalg RSA -keysize 2048 -validity 10000
# base64 untuk secret:
base64 -w0 monetra-release.keystore
```

Tambahkan keempat **repository secrets** (Settings → Secrets and variables →
Actions → New repository secret):

| Secret | Isi |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | hasil `base64 -w0` dari file keystore |
| `ANDROID_KEYSTORE_PASSWORD` | password keystore |
| `ANDROID_KEY_ALIAS` | `monetra` (alias saat membuat keystore) |
| `ANDROID_KEY_PASSWORD` | password key (sama dengan keystore jika tidak dipisah) |

Setelah itu setiap push ke `main` menghasilkan **release APK bertanda tangan**
(dan debug APK). Keystore/password tidak pernah disimpan di repository —
hanya di GitHub Secrets.

## Instalasi APK di HP

1. Unduh artifact `Monetra-v*-debug.apk` (atau `-release.apk`) dari tab Actions.
2. Salin ke HP, buka file → izinkan "instal dari sumber tidak dikenal".
3. Buka aplikasi **Monetra** — seluruh fitur keuangan langsung bisa dipakai
   tanpa internet.

## Identitas & konfigurasi Android

- Application ID: `com.azriel.monetra` (konsisten di `capacitor.config.ts` dan
  hasil `npx cap add android`).
- Nama aplikasi: **Monetra**.
- Project Android **tidak di-commit** — dibangun ulang dari sumber oleh
  workflow (`npx cap add android` + `npx @capacitor/assets generate --android`).
  Lokal: `npm run android:prepare`.
- Ikon launcher & splash: identitas Monetra (navy + chevron terracotta),
  dirasterisasi dari **sumber SVG** di `resources/` (repo tetap 100% teks).
- Splash screen: plugin `@capacitor/splash-screen`, latar navy, auto-hide.

## Mengubah ikon/splash

Edit `resources/icon.svg` dan `resources/splash.svg` (vektor, bisa di-review
seperti kode), lalu:

```bash
npx @capacitor/assets generate --android
npx cap sync android
```

Ikon PWA (PNG di `public/icons/`) dirasterisasi dari sumber SVG oleh prebuild
hook (memakai `sharp`), dan font disalin dari package npm
`@fontsource-variable/*` — regenerasi: edit SVG/sumbernya lalu `npm run assets`.
Dua gambar notifikasi (`badge-96.png`, `notif-banner.png`) tetap disimpan
sebagai base64 di `scripts/assets/` karena tidak punya sumber vektor.

## Uji coba offline di APK

Setelah terinstal, aktifkan mode pesawat lalu buka aplikasi: semua fitur
(transaksi, anggaran, tabungan, analisis, kalender, berulang, backup) harus
berfungsi penuh. Hanya Asisten AI yang menolak dengan pesan status offline.

## Batasan yang disadari

1. **Web Push tidak tersedia** di WebView — pengingat harian 09.00 hanya di
   PWA; notifikasi in-app tetap berfungsi di APK.
2. **Update aplikasi** tidak otomatis — perlu build & instal ulang APK (atau
   gunakan PWA untuk auto-update service worker).
3. Service worker di APK melayani aset lokal, jadi strategi cache-first
   browser tidak berlaku; setiap APK membawa snapshot build sendiri.
