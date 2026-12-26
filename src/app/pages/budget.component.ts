import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FinanceService } from '../finance.service';
import { ToastService } from '../toast.service';
import { UiService } from '../ui.service';
import { budgetHistory, lastNMonths, shiftMonth } from '../finance-math';
import { Budget } from '../models';

@Component({
  selector: 'app-budget',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './budget.component.html',
})
export class BudgetComponent {
  readonly categories = ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Pendidikan', 'Kesehatan', 'Hiburan', 'Tempat tinggal', 'Lainnya'];

  statuses = computed(() => this.finance.budgetStatusesFor(this.ui.month()));
  totals = computed(() => this.finance.totalsFor(this.ui.month()));
  history = computed(() => budgetHistory(this.finance.budgets(), this.finance.transactions(), lastNMonths(this.ui.month(), 6).reverse()));

  totalBudget = computed(() => this.statuses().reduce((s, b) => s + b.amount, 0));
  totalUsed = computed(() => this.statuses().reduce((s, b) => s + b.used, 0));
  totalRemaining = computed(() => this.totalBudget() - this.totalUsed());
  overCount = computed(() => this.statuses().filter(b => b.over).length);

  constructor(public finance: FinanceService, public ui: UiService, private toast: ToastService) {}

  money(n: number): string { return this.finance.format(n); }

  monthLabel(): string {
    return new Date(this.ui.month() + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }
  changeMonth(delta: number): void { this.ui.month.set(shiftMonth(this.ui.month(), delta)); }

  prevMonth(): string { return shiftMonth(this.ui.month(), -1); }
  prevMonthLabel(): string {
    return new Date(this.prevMonth() + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }
  prevMonthBudgets(): Budget[] { return this.finance.budgets().filter(b => b.month === this.prevMonth()); }

  canCopyPrev(): boolean { return this.prevMonthBudgets().length > 0 && this.statuses().length === 0; }

  async copyFromPrevious(): Promise<void> {
    const prev = this.prevMonthBudgets();
    if (!prev.length) return;
    const ok = await this.ui.confirm(
      `Salin ${prev.length} anggaran dari ${this.prevMonthLabel()}?`,
      `Nominal yang sama akan dipakai untuk ${this.monthLabel()} dan bisa diubah kapan saja.`,
      { confirmLabel: 'Salin' },
    );
    if (!ok) return;
    for (const b of prev) await this.finance.setBudget(b.category, b.amount, this.ui.month());
    this.toast.show(`${prev.length} anggaran disalin dari bulan lalu.`);
  }

  editBudget(category: string): void {
    this.ui.editingBudgetCategory.set(category);
    this.ui.openModal('budget');
  }

  async removeBudget(b: Budget): Promise<void> {
    const ok = await this.ui.confirm(`Hapus anggaran "${b.category}"?`, `Batas untuk kategori ini dihapus dari ${this.monthLabel()}.`, { confirmLabel: 'Hapus', danger: true });
    if (!ok) return;
    await this.finance.deleteBudget(b);
    this.toast.show('Anggaran dihapus.');
  }
}
