import { CommonModule } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { APP_VERSION } from '../version';
import { BackupService } from '../backup.service';
import { DatabaseService } from '../database.service';
import { FinanceService } from '../finance.service';
import { InstallService } from '../install.service';
import { NotificationService, NotifState } from '../notification.service';
import { ToastService } from '../toast.service';
import { UiService } from '../ui.service';
import { AppSettings } from '../models';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.component.html',
})
export class SettingsComponent implements OnInit {
  readonly version = APP_VERSION;

  settings: AppSettings = { id: 'main' as const, displayName: '', aiConsent: false };
  notifState = signal<NotifState>(this.notices.state());

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    private db: DatabaseService,
    public backup: BackupService,
    private toast: ToastService,
    private notices: NotificationService,
    public installer: InstallService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.settings = (await this.db.db.settings.get('main')) || this.settings;
    this.notifState.set(this.notices.state());
  }

  async saveSettings(): Promise<void> {
    await this.db.db.settings.put({ ...this.settings, id: 'main' as const });
    this.toast.show('Pengaturan disimpan.');
  }

  onRestoreFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    void this.backup.pickRestore(file);
    (event.target as HTMLInputElement).value = '';
  }

  get canInstall(): boolean { return !this.installer.standalone() && !this.installer.installed(); }

  async enableNotifications(): Promise<void> {
    this.notifState.set(await this.notices.enable());
  }

  async resetData(): Promise<void> {
    const first = await this.ui.confirm(
      'Hapus seluruh data Monetra?',
      'Semua transaksi, target, anggaran, aturan berulang, dan lampiran dihapus dari perangkat ini. Pastikan Anda sudah membuat backup.',
      { confirmLabel: 'Lanjutkan', danger: true },
    );
    if (!first) return;
    const second = await this.ui.confirm(
      'Konfirmasi terakhir',
      'Tindakan ini tidak dapat dibatalkan. Buat backup sekarang sebelum melanjutkan?',
      { confirmLabel: 'Hapus semua data', cancelLabel: 'Batal', danger: true },
    );
    if (!second) return;
    await this.db.db.delete();
    location.reload();
  }
}
