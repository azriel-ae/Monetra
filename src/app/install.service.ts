import { Injectable, signal } from '@angular/core';
import { ToastService } from './toast.service';

interface InstallPromptEvent { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** PWA install flow: capture beforeinstallprompt (early, in index.html) and drive the dialog. */
@Injectable({ providedIn: 'root' })
export class InstallService {
  readonly standalone = signal(false);
  readonly installed = signal(false);
  private prompt: InstallPromptEvent | null = null;

  constructor(private toast: ToastService) {
    this.standalone.set(window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const win = window as Window & { __monetraInstallPrompt?: InstallPromptEvent | null };
    if (win.__monetraInstallPrompt) this.prompt = win.__monetraInstallPrompt;
    window.addEventListener('monetra-installprompt', () => { this.prompt = win.__monetraInstallPrompt ?? null; });
    window.addEventListener('appinstalled', () => {
      this.installed.set(true); this.prompt = null; win.__monetraInstallPrompt = null;
      try { localStorage.setItem('monetra-installed', '1'); } catch { /* storage blocked */ }
      this.toast.show('Monetra terpasang! Ikon muncul di layar utama dalam 1–2 menit.', 6000);
    });
    try { if (localStorage.getItem('monetra-installed') === '1') this.installed.set(true); } catch { /* storage blocked */ }
  }

  async install(): Promise<void> {
    if (this.standalone() || this.installed()) { this.toast.show('Monetra sudah terpasang sebagai aplikasi.'); return; }
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isSafariOrFirefox = /Firefox|FxiOS/.test(ua) || /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(ua);
    const inAppBrowser = /FB_IAB|FBAN|FBAV|Instagram|WhatsApp|;wv\)|\bwv\b|Line\/|Snapchat|TikTok/i.test(ua);
    if (inAppBrowser) { this.toast.show('Monetra dibuka dari dalam aplikasi lain. Salin tautan, buka di Chrome (Android) atau Safari (iPhone), lalu install dari sana.', 7000); return; }
    if (isIOS) { this.toast.show('iPhone/iPad: di Safari, ketuk ikon Share lalu pilih "Add to Home Screen".', 7000); return; }
    if (isSafariOrFirefox) { this.toast.show('Browser ini belum mendukung install otomatis. Gunakan menu "Add to Home Screen" / "Install".', 7000); return; }
    const win = window as Window & { __monetraInstallPrompt?: InstallPromptEvent | null };
    if (!this.prompt) this.prompt = win.__monetraInstallPrompt ?? null;
    if (!this.prompt) {
      const swReady = await navigator.serviceWorker?.ready.then(() => true).catch(() => false);
      if (!swReady) { this.toast.show('Service worker belum aktif. Muat ulang halaman, tunggu beberapa detik, lalu coba lagi.', 7000); return; }
      this.toast.show('Install otomatis belum siap di halaman ini. Muat ulang halaman, tunggu 3–5 detik, lalu coba lagi.', 7000);
      return;
    }
    try {
      this.prompt.prompt();
      const choice = await this.prompt.userChoice;
      if (choice.outcome === 'accepted') this.installed.set(true);
    } catch {
      this.toast.show('Dialog install tidak muncul. Muat ulang halaman lalu coba lagi.', 7000);
    }
    this.prompt = null;
    win.__monetraInstallPrompt = null;
  }
}
