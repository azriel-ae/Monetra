import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, computed, signal } from '@angular/core';
import { DatabaseService } from '../database.service';
import { FinanceService } from '../finance.service';
import { NotificationService, NotifState } from '../notification.service';
import { UiService } from '../ui.service';
import { AppNotification } from '../models';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notifications.component.html',
})
export class NotificationsComponent {
  @Output() unreadChanged = new EventEmitter<void>();

  items = signal<AppNotification[]>([]);
  notifState = signal<NotifState>(this.notices.state());

  kindIcon: Record<string, string> = {
    'budget-warning': '#i-wallet',
    overspending: '#i-alert',
    savings: '#i-piggy',
    goal: '#i-flag',
    recurring: '#i-repeat',
    info: '#i-info',
  };

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    public notices: NotificationService,
    private db: DatabaseService,
  ) {}

  async ngOnInit(): Promise<void> { await this.reload(); }

  async reload(): Promise<void> {
    const rows = await this.db.db.notifications.orderBy('createdAt').reverse().limit(100).toArray();
    this.items.set(rows);
  }

  async enable(): Promise<void> {
    this.notifState.set(await this.notices.enable());
  }

  unread(): number { return this.items().filter(n => !n.read).length; }

  async markRead(n: AppNotification): Promise<void> {
    if (n.read) return;
    await this.db.db.notifications.update(n.id, { read: true });
    await this.reload();
    this.unreadChanged.emit();
  }

  async markAllRead(): Promise<void> {
    await this.db.db.notifications.filter(n => !n.read).modify({ read: true });
    await this.reload();
    this.unreadChanged.emit();
  }

  async clearAll(): Promise<void> {
    const ok = await this.ui.confirm('Hapus semua notifikasi?', 'Riwayat notifikasi in-app akan dihapus. Notifikasi sistem (jika sudah muncul) tidak terpengaruh.', { confirmLabel: 'Hapus semua', danger: true });
    if (!ok) return;
    await this.db.db.notifications.clear();
    await this.reload();
    this.unreadChanged.emit();
  }

  timeAgo(iso: string): string {
    const diff = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return 'Baru saja';
    if (minutes < 60) return `${minutes} menit lalu`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} hari lalu`;
    return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  }
}
