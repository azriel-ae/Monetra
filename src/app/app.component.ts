import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, signal } from '@angular/core';
import { IconsComponent } from './icons.component';
import { ModalsComponent } from './modals.component';
import { TxDetailComponent } from './tx-detail.component';
import { DashboardComponent } from './pages/dashboard.component';
import { TransactionsComponent } from './pages/transactions.component';
import { SavingsComponent } from './pages/savings.component';
import { BudgetComponent } from './pages/budget.component';
import { AnalyticsComponent } from './pages/analytics.component';
import { CalendarComponent } from './pages/calendar.component';
import { RecurringComponent } from './pages/recurring.component';
import { AiComponent } from './pages/ai.component';
import { NotificationsComponent } from './pages/notifications.component';
import { SettingsComponent } from './pages/settings.component';
import { DatabaseService } from './database.service';
import { FinanceService } from './finance.service';
import { InstallService } from './install.service';
import { NotificationService, NotifState } from './notification.service';
import { ToastService } from './toast.service';
import { UiService, PAGES, PAGE_TITLES, Page } from './ui.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule, IconsComponent, ModalsComponent, TxDetailComponent,
    DashboardComponent, TransactionsComponent, SavingsComponent, BudgetComponent,
    AnalyticsComponent, CalendarComponent, RecurringComponent, AiComponent,
    NotificationsComponent, SettingsComponent,
  ],
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  readonly title = computed(() => PAGE_TITLES[this.ui.page()]);

  notifState = signal<NotifState>('unsupported');
  notifPromptOpen = signal(false);
  unreadCount = signal(0);

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    public toast: ToastService,
    public installer: InstallService,
    private db: DatabaseService,
    private notices: NotificationService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.ui.month.set(this.finance.monthKey());
    await this.finance.refresh();
    await this.applyDueRecurring();
    await this.refreshUnread();

    window.addEventListener('online', () => this.ui.online.set(true));
    window.addEventListener('offline', () => this.ui.online.set(false));
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => false);

    this.initHashSync();
    this.initNotifications();
    this.listenSwMessages();
    this.handleOpenAction();
  }

  /** Catches up recurring transactions that became due since the last open. */
  private async applyDueRecurring(): Promise<void> {
    const applied = await this.finance.materialiseRecurring();
    if (applied.length) {
      await this.db.addNotification(
        'Transaksi berulang dicatat',
        `${applied.length} transaksi berulang otomatis dicatat hari ini: ${applied.map(r => r.title).join(', ')}.`,
        'recurring',
      );
      this.toast.show(`${applied.length} transaksi berulang dicatat otomatis.`);
      await this.refreshUnread();
    }
  }

  private initHashSync(): void {
    const initial = this.pageFromHash();
    if (initial !== this.ui.page()) this.ui.page.set(initial);
    history.replaceState(null, '', '#/' + this.ui.page());
    window.addEventListener('hashchange', () => {
      const p = this.pageFromHash();
      if (p !== this.ui.page()) { this.ui.page.set(p); this.ui.moreMenu.set(false); }
    });
  }

  pageFromHash(): Page {
    const p = location.hash.replace(/^#\/?/, '');
    return (PAGES as string[]).includes(p) ? p as Page : 'dashboard';
  }

  private listenSwMessages(): void {
    navigator.serviceWorker?.addEventListener('message', e => {
      const data = e.data as { type?: string; action?: string };
      if (data?.type !== 'notification-click') return;
      if (data.action === 'add') { this.ui.go('dashboard'); this.ui.openTransaction(); }
      else this.ui.go('dashboard');
    });
  }

  private handleOpenAction(): void {
    const params = new URLSearchParams(location.search);
    if (params.get('action') === 'add') {
      history.replaceState(null, '', location.pathname + location.hash);
      setTimeout(() => this.ui.openTransaction(), 400);
    }
  }

  /* ---------- Notifications permission ---------- */

  private initNotifications(): void {
    const state = this.notices.state();
    this.notifState.set(state);
    if (state === 'granted') void this.notices.syncSubscription();
    else if (state === 'default') this.notifPromptOpen.set(true);
  }

  async enableNotifications(): Promise<void> {
    const result = await this.notices.enable();
    this.notifState.set(result);
    this.notifPromptOpen.set(false);
    if (result === 'granted') { this.toast.show('Notifikasi harian aktif — pengingat muncul setiap pukul 09.00.'); }
    else if (result === 'denied') { this.toast.show('Izin ditolak. Aktifkan lewat Info aplikasi → Notifikasi.'); }
    else if (result === 'unsupported') this.toast.show('Perangkat atau browser ini belum mendukung notifikasi.');
  }

  async refreshUnread(): Promise<void> {
    this.unreadCount.set(await this.db.db.notifications.filter(n => !n.read).count());
  }
}
