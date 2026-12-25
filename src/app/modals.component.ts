import { CommonModule } from '@angular/common';
import { Component, computed, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BackupService } from './backup.service';
import { DatabaseService } from './database.service';
import { FinanceService } from './finance.service';
import { NotificationService } from './notification.service';
import { ToastService } from './toast.service';
import { UiService } from './ui.service';
import { monthOf, targetDateFor, ymd } from './finance-math';
import { Budget, RecurringRule, Transaction } from './models';

@Component({
  selector: 'app-modals',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './modals.component.html',
})
export class ModalsComponent {
  readonly categories = ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Pendidikan', 'Kesehatan', 'Hiburan', 'Tempat tinggal', 'Gaji', 'Freelance', 'Bonus', 'Lainnya'];
  readonly today = ymd(new Date());

  // Transaction form
  txType: 'income' | 'expense' = 'expense';
  txTitle = '';
  txAmount: number | null = null;
  txCategory = 'Makanan';
  txDate = this.today;
  txNote = '';
  txFile?: File;
  editingTx?: Transaction;

  // Goal form
  goalTitle = '';
  goalTarget: number | null = null;
  goalDurationValue: number | null = null;
  goalDurationUnit: 'months' | 'years' = 'months';
  goalStartDate = this.today;
  goalNote = '';
  goalFile?: File;

  // Deposit form
  depositAmount: number | null = null;
  depositDate = this.today;
  depositNote = '';
  depositFile?: File;

  // Budget form
  budgetCategory = 'Makanan';
  budgetAmount: number | null = null;
  editingBudget = false;

  // Recurring form
  ruleType: 'income' | 'expense' = 'expense';
  ruleTitle = '';
  ruleAmount: number | null = null;
  ruleCategory = 'Tagihan';
  ruleFrequency: 'daily' | 'weekly' | 'monthly' = 'monthly';
  ruleStartDate = this.today;
  ruleEndDate = '';
  ruleNote = '';
  editingRule?: RecurringRule;

  readonly selectedGoal = computed(() => this.ui.selectedGoal());
  readonly pendingRestore = computed(() => this.backup.pendingRestore());

  /* ---------- lifecycle of modal state ---------- */

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    private db: DatabaseService,
    private toast: ToastService,
    private notices: NotificationService,
    public backup: BackupService,
  ) {
    // Whenever a modal opens, reset its form from the UiService context signals.
    effect(() => {
      const kind = this.ui.modal();
      if (kind) this.onOpen(kind);
    });
  }

  /** Resets the form of the modal that just opened. */
  onOpen(kind: string): void {
    if (kind !== 'transaction' && kind !== 'goal' && kind !== 'deposit' && kind !== 'budget' && kind !== 'recurring') return;
    switch (kind) {
      case 'transaction': {
        this.txType = this.ui.newTxType();
        this.editingTx = this.ui.editingTx() ?? undefined;
        this.txTitle = this.editingTx?.title || '';
        this.txAmount = this.editingTx?.amount ?? null;
        this.txCategory = this.editingTx?.category || (this.txType === 'income' ? 'Gaji' : 'Makanan');
        this.txDate = this.editingTx?.date || this.today;
        this.txNote = this.editingTx?.note || '';
        this.txFile = undefined;
        break;
      }
      case 'goal': {
        this.goalTitle = ''; this.goalTarget = null; this.goalDurationValue = null;
        this.goalDurationUnit = 'months'; this.goalStartDate = this.today; this.goalNote = ''; this.goalFile = undefined;
        break;
      }
      case 'deposit': {
        this.depositAmount = null; this.depositDate = this.today; this.depositNote = ''; this.depositFile = undefined;
        break;
      }
      case 'budget': {
        const cat = this.ui.editingBudgetCategory();
        this.editingBudget = Boolean(cat);
        this.budgetCategory = cat || 'Makanan';
        const existing = cat ? this.finance.budgets().find(b => b.month === this.ui.month() && b.category === cat) : undefined;
        this.budgetAmount = existing?.amount ?? null;
        break;
      }
      case 'recurring': {
        this.editingRule = this.ui.editingRule() ?? undefined;
        this.ruleType = this.editingRule?.type || 'expense';
        this.ruleTitle = this.editingRule?.title || '';
        this.ruleAmount = this.editingRule?.amount ?? null;
        this.ruleCategory = this.editingRule?.category || 'Tagihan';
        this.ruleFrequency = this.editingRule?.frequency || 'monthly';
        this.ruleStartDate = this.editingRule?.startDate || this.today;
        this.ruleEndDate = this.editingRule?.endDate || '';
        this.ruleNote = this.editingRule?.note || '';
        break;
      }
    }
  }

  close(): void { this.ui.closeModal(); }

  money(n: number): string { return this.finance.format(n); }

  switchTxType(type: 'income' | 'expense'): void {
    this.txType = type;
    if (!this.editingTx) this.txCategory = type === 'income' ? 'Gaji' : 'Makanan';
  }

  fileChanged(event: Event, which: 'tx' | 'goal' | 'deposit'): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (which === 'tx') this.txFile = file; else if (which === 'goal') this.goalFile = file; else this.depositFile = file;
  }

  /* ---------- transactions ---------- */

  async saveTransaction(): Promise<void> {
    if (!this.txTitle.trim() || !this.txAmount || this.txAmount <= 0 || !Number.isSafeInteger(Number(this.txAmount))) {
      this.toast.show('Periksa nama dan nominal transaksi.'); return;
    }
    const month = monthOf(this.txDate);
    const before = this.finance.totalsFor(month);
    let attachmentId = this.editingTx?.attachmentId;
    if (this.txFile) attachmentId = await this.db.saveAttachment(this.txFile);
    const data: Transaction = {
      id: this.editingTx?.id || crypto.randomUUID(),
      type: this.txType, title: this.txTitle.trim(), amount: Number(this.txAmount),
      category: this.txCategory, date: this.txDate, note: this.txNote.trim(), attachmentId,
      recurringId: this.editingTx?.recurringId,
      createdAt: this.editingTx?.createdAt || new Date().toISOString(),
    };
    if (this.editingTx) await this.finance.updateTransaction(data); else await this.finance.addTransaction(data);
    this.close();
    this.toast.show('Transaksi tersimpan.');

    if (!this.editingTx && this.txType === 'expense') await this.warnBudgets(month, before);
  }

  /** Spending warnings after adding an expense: income ratio + per-category budget thresholds. */
  private async warnBudgets(month: string, before: { income: number; expense: number }): Promise<void> {
    const after = this.finance.totalsFor(month);
    if (after.income > 0 && before.expense / before.income < .75 && after.expense / after.income >= .75) {
      await this.notices.notify('Pengeluaran mulai tinggi', 'Pengeluaran bulan ini mencapai 75% dari pemasukan.', 'budget-warning');
      await this.db.addNotification('Pengeluaran mulai tinggi', 'Pengeluaran bulan ini mencapai 75% dari pemasukan.', 'budget-warning');
    }
    if (after.income > 0 && before.expense <= before.income && after.expense > after.income) {
      await this.notices.notify('Pengeluaran melebihi pemasukan', 'Tinjau kembali transaksi dan anggaran.', 'overspending');
      await this.db.addNotification('Pengeluaran melebihi pemasukan', 'Tinjau kembali transaksi dan anggaran.', 'overspending');
    }
    const budget = this.finance.budgets().find(b => b.month === month && b.category === this.txCategory);
    if (budget) {
      const statuses = this.finance.budgetStatusesFor(month);
      const status = statuses.find(s => s.category === this.txCategory);
      if (status) {
        const ratio = status.used / budget.amount;
        const previousRatio = (status.used - Number(this.txAmount)) / budget.amount;
        const threshold = ratio >= 1 ? 1 : ratio >= .9 ? .9 : ratio >= .75 ? .75 : 0;
        if (threshold && previousRatio < threshold) {
          const title = ratio >= 1 ? `Anggaran ${this.txCategory} terlewati` : `Anggaran ${this.txCategory} ${Math.round(ratio * 100)}%`;
          const body = ratio >= 1 ? `Pengeluaran ${this.txCategory} sudah melebihi batas ${this.money(budget.amount)}.` : `Pengeluaran ${this.txCategory} mencapai ${Math.round(ratio * 100)}% dari anggaran.`;
          await this.notices.notify(title, body, 'budget-warning');
          await this.db.addNotification(title, body, 'budget-warning');
        }
      }
    }
  }

  /* ---------- goals ---------- */

  /** Live plan preview while filling the goal form. */
  goalPreview() {
    const target = Number(this.goalTarget) || 0;
    const value = Number(this.goalDurationValue) || 0;
    if (target <= 0 || value <= 0) return null;
    const start = this.goalStartDate || this.today;
    const targetDate = targetDateFor(start, value, this.goalDurationUnit);
    const totalDays = Math.max(1, Math.round((new Date(targetDate).getTime() - new Date(start).getTime()) / 86_400_000));
    return {
      targetDate, totalDays,
      perDay: Math.ceil(target / totalDays),
      perWeek: Math.ceil(target / (totalDays / 7)),
      perMonth: Math.ceil(target / Math.max(1, value * (this.goalDurationUnit === 'years' ? 12 : 1))),
    };
  }

  async saveGoal(): Promise<void> {
    if (!this.goalTitle.trim() || !this.goalTarget || this.goalTarget <= 0 || !Number.isSafeInteger(Number(this.goalTarget))) { this.toast.show('Isi nama dan harga target dengan benar.'); return; }
    const duration = Number(this.goalDurationValue);
    if (!duration || duration <= 0 || !Number.isInteger(duration) || duration > 600) { this.toast.show('Isi durasi menabung (1–600).'); return; }
    if (!this.goalStartDate) { this.toast.show('Tentukan tanggal mulai menabung.'); return; }
    const targetDate = targetDateFor(this.goalStartDate, duration, this.goalDurationUnit);
    let imageId: string | undefined;
    if (this.goalFile) imageId = await this.db.saveAttachment(this.goalFile);
    await this.finance.addGoal({
      title: this.goalTitle.trim(), target: Number(this.goalTarget), targetDate,
      startDate: this.goalStartDate, durationValue: duration, durationUnit: this.goalDurationUnit,
      note: this.goalNote, imageId,
    });
    this.close();
    this.toast.show('Target tabungan dibuat.');
  }

  /* ---------- deposits ---------- */

  async saveDeposit(): Promise<void> {
    if (!this.depositAmount || this.depositAmount <= 0 || !Number.isSafeInteger(Number(this.depositAmount))) { this.toast.show('Masukkan nominal yang valid.'); return; }
    let attachmentId: string | undefined;
    if (this.depositFile) attachmentId = await this.db.saveAttachment(this.depositFile);
    const goal = this.ui.selectedGoal();
    const mode = this.ui.depositMode();
    try {
      if (mode === 'withdraw' && goal && Number(this.depositAmount) > this.finance.goalTotal(goal.id)) {
        this.toast.show('Nominal penarikan melebihi saldo tabungan target ini.'); return;
      }
      await this.finance.addSavingsEntry({
        goalId: goal!.id, type: mode === 'deposit' ? 'deposit' : 'withdrawal',
        amount: Number(this.depositAmount), date: this.depositDate, note: this.depositNote, attachmentId,
      });
      this.close();
      this.toast.show(mode === 'deposit' ? 'Setoran tersimpan.' : 'Penarikan dicatat.');
      if (mode === 'deposit') this.notices.play();
      if (mode === 'deposit' && goal) {
        const title = 'Setoran dicatat';
        const body = `${this.money(Number(this.depositAmount))} masuk ke target "${goal.title}".`;
        await this.notices.notify(title, body, 'savings');
        await this.db.addNotification(title, body, 'savings');
        if (this.finance.goalTotal(goal.id) >= goal.target && !goal.completedAt) {
          await this.notices.notify('Target tercapai', `Target "${goal.title}" telah terpenuhi.`, 'goal');
          await this.db.addNotification('Target tercapai', `Target "${goal.title}" telah terpenuhi.`, 'goal');
        }
      }
    } catch (e) { this.toast.show(e instanceof Error ? e.message : 'Gagal menyimpan setoran.'); }
  }

  /* ---------- budgets ---------- */

  async saveBudget(): Promise<void> {
    if (!this.budgetAmount || this.budgetAmount <= 0 || !Number.isSafeInteger(Number(this.budgetAmount))) { this.toast.show('Masukkan nominal anggaran yang valid.'); return; }
    await this.finance.setBudget(this.budgetCategory, Number(this.budgetAmount), this.ui.month());
    this.close();
    this.toast.show(this.editingBudget ? 'Anggaran diperbarui.' : 'Anggaran dibuat.');
  }

  budgetForCurrentCategory(): Budget | undefined {
    return this.finance.budgets().find(b => b.month === this.ui.month() && b.category === this.budgetCategory);
  }

  /* ---------- recurring ---------- */

  async saveRule(): Promise<void> {
    if (!this.ruleTitle.trim()) { this.toast.show('Isi nama transaksi berulang.'); return; }
    if (!this.ruleAmount || this.ruleAmount <= 0 || !Number.isSafeInteger(Number(this.ruleAmount))) { this.toast.show('Masukkan nominal yang valid.'); return; }
    if (!this.ruleStartDate) { this.toast.show('Tentukan tanggal mulai.'); return; }
    if (this.ruleEndDate && this.ruleEndDate < this.ruleStartDate) { this.toast.show('Tanggal selesai harus setelah tanggal mulai.'); return; }
    const base = this.editingRule;
    const rule: RecurringRule = {
      id: base?.id || crypto.randomUUID(),
      type: this.ruleType,
      title: this.ruleTitle.trim(),
      amount: Number(this.ruleAmount),
      category: this.ruleCategory,
      frequency: this.ruleFrequency,
      startDate: this.ruleStartDate,
      nextDate: base?.nextDate && base?.nextDate > this.ruleStartDate ? base.nextDate : this.ruleStartDate,
      endDate: this.ruleEndDate || null,
      note: this.ruleNote.trim(),
      active: base?.active ?? true,
      createdAt: base?.createdAt || new Date().toISOString(),
    };
    if (base) await this.finance.updateRecurring(rule); else await this.finance.addRecurring(rule);
    this.close();
    this.toast.show(base ? 'Aturan berulang diperbarui.' : 'Aturan berulang dibuat.');
  }
}
