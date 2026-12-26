# Monetra — Redesign & Engineering Audit (v1.10 → v2.0)

Tanggal audit: 2026-12-25 · Basis: commit `db693e2` (branch `main`)

Dokumen ini adalah hasil audit menyeluruh sebelum pekerjaan redesign dan
pengembangan fitur. Semua temuan di bawah diverifikasi langsung dari source
code, bukan asumsi.

---

## 1. Inventaris kode existing

| Bagian | File | Kondisi |
| --- | --- | --- |
| Komponen aplikasi | `src/app/app.component.ts/.html` | **Monolit** — 570 baris TS + 551 baris HTML: seluruh 6 halaman, 4 modal, navigasi, toast, dan logika backup/AI dalam satu komponen |
| Service | `src/app/finance.service.ts` | Signal-based, logika keuangan solid (saldo utama, saldo tabungan, plan target) |
| Database | `src/app/database.service.ts` | Dexie v2, 7 tabel: transactions, goals, entries, budgets, attachments, notifications, settings |
| Notifikasi | `src/app/notification.service.ts` | Web Push VAPID + notifikasi lokal + chime |
| Markdown | `src/app/markdown.ts` | Renderer aman (escape HTML) untuk jawaban AI |
| Service Worker | `public/sw.js` | Precache shell, network-first navigasi, cache-first aset, push handler dengan personalisasi dari IndexedDB |
| API serverless | `api/ai/chat.js`, `api/push/*` | Gemini dengan rate-limit + fallback model; push sender dengan Upstash Redis |
| PWA | `public/manifest.webmanifest`, ikon | Standalone, maskable icons, orientation portrait |

## 2. Temuan utama (bug, UX, technical debt)

### Kritikal / berdampak pada kebenaran data
1. **`restore()` memakai `prompt()`** untuk memilih mode MERGE/REPLACE — `prompt()`
   diblokir di banyak WebView/iframe, dan mengetik manual rawan salah. Tidak ada
   konfirmasi visual sebelum REPLACE menghapus seluruh data.
2. **Tabel `notifications` dan `AppNotification` tidak pernah dipakai UI** —
   `DatabaseService.addNotification()` ada tetapi tidak ada pemanggil; tidak ada
   halaman/daftar notifikasi in-app.
3. **Versi aplikasi di UI (`v1.1.0`) tidak sinkron** dengan `package.json` (1.0.0) —
   tidak ada satu sumber kebenaran untuk versi.

### Arsitektur
4. Monolit `AppComponent` (≥1.100 baris TS+HTML) membuat setiap perubahan UI
   berisiko merusak halaman lain, dan template check selalu mengorbankan
   performa change detection.
5. Tidak ada Angular Router — navigasi hash manual. Berfungsi, tetapi kembali/
   share/deep-link hanya setengah benar (hash string, bukan state router).
6. Logika keuangan bercampur dengan akses DB dan formatting (`FinanceService`
   sekaligus kalkulasi + format Rupiah). Tidak dapat di-unit-test tanpa Angular.

### UX / desain
7. Filter dan pencarian transaksi tidak ada (daftar transaksi hanya per bulan,
   tanpa search/kategori/sort/rentang tanggal).
8. Tidak ada detail transaksi (catatan dan lampiran tersimpan tetapi tidak
   pernah ditampilkan setelah disimpan — lampiran tidak bisa dilihat kembali).
9. Tidak ada halaman Anggaran (budget hanya modal kecil dari halaman Analisis;
   tanpa riwayat anggaran, tanpa ringkasan total, tanpa tombol cepat).
10. Tidak ada halaman Notifikasi, Kalender keuangan, Transaksi Berulang, dan
    Insight.
11. Grafik dashboard hanya 2 batang (income vs expense bulan terpilih) — tidak
    ada tren multi-bulan, tidak ada tooltip/label rentang waktu.
12. Bottom-nav memakai "liquid glass" (glassmorphism) yang bertentangan dengan
    arah desain baru; indikator kapsulnya ~90 baris TS untuk animasi.
13. `window.confirm` dipakai untuk hapus transaksi/target — tidak konsisten
    dengan modal design system, dan di beberapa WebView diblokir.
14. Emoji dipakai di copy notifikasi push (☀️💸🎯📝) — tidak konsisten dengan
    arah visual profesional.
15. Anggaran kategori dibatasi `categories.slice(0, 8)` — kategori
    Pendidikan/Kesehatan/Hiburan/Tempat tinggal tidak bisa dianggarkan.

### Offline
16. Font (DM Sans, Manrope) dimuat dari Google Fonts CDN — **offline pertama
    gagal fallback ke font sistem** dan SW tidak meng-cache cross-origin.
17. Aset ikon SVG inline baik. `sw.js` tidak pernah mem-precache hasil build
    hashed (hanya lewat cache-first saat kunjungan pertama) — cukup, tapi
    navigasi pertama offline setelah deploy baru bisa blank jika shell belum
    kecache (sudah diatasi dengan fallback `index.html` — OK).
18. Tidak ada indikator offline di halaman AI (AI satu-satunya fitur yang
    memang butuh internet — perlu pesan jelas).

### Fitur hilang (permintaan product)
19. Transaksi berulang (recurring) — tidak ada.
20. Kalender keuangan — tidak ada.
21. Insight berbasis data — tidak ada.
22. Estimasi tanggal selesai target tabungan berdasarkan kecepatan menabung
    aktual — tidak ada (hanya plan ideal).
23. Riwayat setoran/penarikan per target — tidak ada UI.
24. Riwayat anggaran (bulan-bulan lalu vs pemakaian) — tidak ada.
25. Perbandingan bulan-ke-bulan (MoM) dan tren 6 bulan — tidak ada.
26. APK Android — tidak ada (hanya PWA + WebAPK Chrome).
27. CI/GitHub Actions — tidak ada workflow sama sekali.

### Keamanan (yang sudah baik dan dipertahankan)
- Kunci Gemini hanya di server (`api/ai/chat.js`), rate-limit per IP, timeout,
  prompt-injection guard di system instruction, validasi payload.
- AI butuh consent eksplisit; snapshot data minimal (angka, bukan catatan
  penuh... `recentTransactions` mengirim `title` — perlu dijaga, tetap dengan
  consent).
- Push subscribe divalidasi ketat; CRON_SECRET dipakai untuk endpoint cron.

---

## 3. Keputusan product (Keep / Improve / Remove / Add)

### Keep (fondasi layak)
- Angular 21 + strict TypeScript, standalone component, signals.
- Dexie/IndexedDB sebagai satu-satunya sumber data keuangan (offline-first).
- Aturan akuntansi: `saldo utama = income − expense − deposit + withdrawal`,
  `saldo tabungan = deposit − withdrawal` (setoran = transfer internal, bukan
  pengeluaran) — sudah benar, dijaga dan diberi unit test.
- Vercel serverless untuk Gemini (kunci di server, consent di klien).
- Web Push harian + personalisasi di service worker.
- Strategi SW: network-first navigasi, cache-first aset, tanpa cache `/api/`.

### Improve
- Arsitektur: pecah monolit `AppComponent` menjadi komponen halaman per fitur
  (shell tetap satu, modal tetap terpusat — pola terbukti aman untuk data).
- Desain: sistem desain baru (editorial fintech, warm off-white + navy +
  terracotta), tipografi self-hosted (offline-safe), ikon Lucide-style konsisten.
- Backup/restore: dialog pilihan mode yang sesungguhnya + validasi menyeluruh
  (skema per tabel, angka aman, tanggal valid) sebelum menulis ke DB.
- Anggaran: halaman penuh, semua kategori, riwayat, salin anggaran bulan lalu.
- Analisis: tren 6 bulan, perbandingan MoM, pertumbuhan tabungan, indikator
  kesehatan (savings rate, expense ratio).
- AI: pesan status offline, chips pertanyaan, tampilan ulang.
- Notifikasi: pusat notifikasi in-app dari tabel yang sudah ada.

### Remove
- Animasi "liquid glass" bottom nav (glassmorphism — melanggar arah desain
  baru, mahal di perangkat lemah, 90+ baris kode untuk dekorasi).
- `prompt()`/`confirm()` native → diganti komponen dialog design system.
- Google Fonts CDN → font self-hosted dalam bundle (offline-first).

### Add
- Pencarian + filter + sortir + rentang tanggal + detail transaksi (drawer).
- Halaman Anggaran dengan utilisation, sisa, indikator over, riwayat 6 bulan.
- Tabungan: estimasi tanggal selesai (dari ritme setoran aktual), riwayat
  setoran/penarikan per target, bagian target tercapai.
- Transaksi berulang: frekuensi harian/mingguan/bulanan, tanggal berikutnya,
  materialisasi saat aplikasi dibuka (jujur: tidak berjalan saat aplikasi
  tertutup — tidak ada background job di web), pencegahan duplikat via
  `recurringId` + tanggal.
- Kalender keuangan bulanan.
- Insight otomatis dari data nyata (kategori naik terbesar MoM, anggaran
  terlewati, kecepatan menabung, rasio pengeluaran) — tanpa angka karangan.
- CI + workflow GitHub Actions (build, test, APK Capacitor).

## 4. Keputusan Android: Capacitor (bukan TWA)

**Dipilih: Capacitor.** Alasan teknis:
1. TWA sepenuhnya bergantung pada domain HTTPS yang online; WebView-nya Chrome
   Custom Tabs sehingga **tanpa koneksi pertama kali aplikasi blank** (kecuali
   sudah ter-cache), dan Digital Asset Links wajib dikonfigurasi per domain.
2. Monetra offline-first: Capacitor menyajikan bundle Angular dari aset lokal
   (`https://localhost` via WebViewAssetLoader), sehingga IndexedDB dan
   service worker berjalan **tanpa internet sama sekali** setelah instal.
3. TWA tidak bisa menyertakan aset lokal — seluruh identitas offline hilang.
4. Konsekuensi Capacitor yang didokumentasikan jujur di `docs/ANDROID-BUILD.md`:
   Web Push (VAPID) tidak tersedia di WebView — notifikasi in-app tetap jalan,
   pengingat harian hanya di PWA; AI tetap butuh internet.

APK dibangun otomatis oleh GitHub Actions (push ke `main` + manual dispatch),
signed release opsional via GitHub Secrets (keystore tidak pernah masuk repo).

## 5. Rencana migrasi data (additive, backward-compatible)

- Dexie `version(3)`: tabel baru `recurring` + index `transactions.recurringId`.
- Field baru bersifat opsional (`Transaction.recurringId?`,
  `SavingsGoal.archived` sudah ada) — data lama tetap valid tanpa migrasi data.
- Tabel lama **tidak diubah skemanya**, nama tetap sama supaya personalisasi
  push di `sw.js` (membaca IndexedDB mentah) tetap kompatibel.
- Backup format v1 tetap bisa di-restore (validasi longgar→ketat, field baru
  diisi default aman).

## 6. Uji yang ditambahkan

- Suite unit test murni (Vitest) untuk seluruh kalkulasi keuangan:
  aturan saldo & anti double-counting, utilisasi anggaran, plan & estimasi
  target, tanggal transaksi berulang (termasuk clamp akhir bulan), tren
  bulanan, validasi backup, dan pembangkitan insight.
- CI: `npm ci` → test → `ng build` production setiap push/PR.
- Workflow APK: build Android debug/release artifact setiap push ke main.
