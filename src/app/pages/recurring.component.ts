import { CommonModule } from '@angular/common';
import { Component, computed } from '@angular/core';
import { FinanceService } from '../finance.service';
import { ToastService } from '../toast.service';
import { UiService } from '../ui.service';
import { frequencyLabel, nextRecurringDate, ymd } from '../finance-math';
import { RecurringRule } from '../models';

@Component({
  selector: 'app-recurring',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './recurring.component.html',
})
export class RecurringComponent {
  readonly today = ymd(new Date());

  rules = computed(() => this.finance.recurring());
  active = computed(() => this.rules().filter(r => r.active));
  inactive = computed(() => this.rules().filter(r => !r.active));

  generatedCount = computed(() => this.finance.transactions().filter(t => t.recurringId).length);

  constructor(public finance: FinanceService, public ui: UiService, private toast: ToastService) {}

  money(n: number): string { return this.finance.format(n); }
  freqLabel(rule: RecurringRule): string { return frequencyLabel(rule.frequency); }

  nextDateLabel(rule: RecurringRule): string {
    if (rule.endDate && rule.nextDate > rule.endDate) return 'Selesai';
    if (rule.nextDate <= this.today) return 'Menunggu pencatatan (' + this.formatDate(rule.nextDate) + ')';
    return this.formatDate(rule.nextDate);
  }

  formatDate(v: string): string {
    return new Date(v + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /** How many days until the next date (negative = overdue). */
  daysUntil(rule: RecurringRule): number {
    const [y1, m1, d1] = this.today.split('-').map(Number);
    const [y2, m2, d2] = rule.nextDate.split('-').map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
  }

  async toggle(rule: RecurringRule): Promise<void> {
    await this.finance.updateRecurring({ ...rule, active: !rule.active });
    this.toast.show(rule.active ? 'Transaksi berulang dijeda.' : 'Transaksi berulang diaktifkan kembali.');
  }

  async removeRule(rule: RecurringRule): Promise<void> {
    const generated = this.finance.transactions().filter(t => t.recurringId === rule.id).length;
    const ok = await this.ui.confirm(
      `Hapus "${rule.title}"?`,
      `Aturan berulang dihapus. ${generated} transaksi yang sudah dicatat tetap tersimpan dan tidak berubah.`,
      { confirmLabel: 'Hapus', danger: true },
    );
    if (!ok) return;
    await this.finance.deleteRecurring(rule.id);
    this.toast.show('Transaksi berulang dihapus.');
  }

  /** Immediately records the next occurrence instead of waiting for its date. */
  async recordNow(rule: RecurringRule): Promise<void> {
    if (rule.endDate && rule.nextDate > rule.endDate) { this.toast.show('Aturan ini sudah selesai.'); return; }
    await this.finance.addTransaction({
      type: rule.type,
      title: rule.title,
      amount: rule.amount,
      category: rule.category,
      date: this.today,
      note: rule.note || `Dicatat manual dari transaksi berulang "${rule.title}"`,
      recurringId: rule.id,
    });
    await this.finance.updateRecurring({ ...rule, nextDate: nextRecurringDate(this.today, rule.frequency) });
    this.toast.show(`"${rule.title}" dicatat hari ini.`);
  }
}
