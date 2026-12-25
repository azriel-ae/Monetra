import { Injectable, signal } from '@angular/core';
import { DatabaseService } from './database.service';
import {
  advanceNextDate, buildInsights, budgetStatuses, categoryBreakdown, computeMainBalance,
  computeSavingsBalance, dueDates, estimateCompletion, goalTotal, healthIndicators, lastNMonths,
  monthKey, monthlyTotals, savingsPlanFor, trendSeries, ymd,
} from './finance-math';
import { Budget, RecurringRule, SavingsEntry, SavingsGoal, SavingsPlan, Transaction } from './models';

@Injectable({ providedIn: 'root' })
export class FinanceService {
  transactions = signal<Transaction[]>([]);
  goals = signal<SavingsGoal[]>([]);
  entries = signal<SavingsEntry[]>([]);
  budgets = signal<Budget[]>([]);
  recurring = signal<RecurringRule[]>([]);
  loading = signal(true);

  constructor(public store: DatabaseService) {}

  async refresh(): Promise<void> {
    await this.store.initialize();
    const [tx, goals, entries, budgets, recurring] = await Promise.all([
      this.store.db.transactions.orderBy('date').reverse().toArray(),
      this.store.db.goals.toArray(),
      this.store.db.entries.orderBy('date').reverse().toArray(),
      this.store.db.budgets.toArray(),
      this.store.db.recurring.toArray(),
    ]);
    this.transactions.set(tx); this.goals.set(goals); this.entries.set(entries);
    this.budgets.set(budgets); this.recurring.set(recurring);
    this.loading.set(false);
  }

  /* ------------------------------------------------------- transactions */

  async addTransaction(input: Omit<Transaction, 'id' | 'createdAt'>): Promise<void> {
    await this.store.db.transactions.add({ ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
    await this.refresh();
  }
  async updateTransaction(tx: Transaction): Promise<void> { await this.store.db.transactions.put(tx); await this.refresh(); }
  async deleteTransaction(id: string): Promise<void> { await this.store.db.transactions.delete(id); await this.refresh(); }

  /* ------------------------------------------------------- savings goals */

  async addGoal(input: Omit<SavingsGoal, 'id' | 'createdAt'>): Promise<void> {
    await this.store.db.goals.add({ ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
    await this.refresh();
  }

  async updateGoal(goal: SavingsGoal): Promise<void> { await this.store.db.goals.put(goal); await this.refresh(); }

  /**
   * Deposits and withdrawals always move money between the main balance and
   * savings — a deposit is never counted as an expense.
   */
  async addSavingsEntry(input: Omit<SavingsEntry, 'id' | 'createdAt'>): Promise<void> {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error('Nominal harus lebih dari nol.');
    await this.store.db.transaction('rw', this.store.db.entries, this.store.db.goals, this.store.db.transactions, async () => {
      const goal = await this.store.db.goals.get(input.goalId);
      if (!goal) throw new Error('Target tabungan tidak ditemukan.');
      const rows = await this.store.db.entries.where('goalId').equals(input.goalId).toArray();
      const current = rows.reduce((sum, row) => sum + (row.type === 'deposit' ? row.amount : -row.amount), 0);
      const next = current + (input.type === 'deposit' ? input.amount : -input.amount);
      if (next < 0) throw new Error('Saldo tabungan tidak mencukupi.');
      if (input.type === 'deposit') {
        const mainBalance = computeMainBalance(
          await this.store.db.transactions.toArray(),
          await this.store.db.entries.toArray(),
        );
        if (input.amount > mainBalance) throw new Error('Saldo utama tidak mencukupi untuk setoran ini.');
      }
      await this.store.db.entries.add({ ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
      // Mark the goal as reached on the first deposit that meets the target.
      if (input.type === 'deposit' && !goal.completedAt && next >= goal.target) {
        await this.store.db.goals.update(goal.id, { completedAt: input.date || ymd(new Date()) });
      }
    });
    await this.refresh();
  }

  async archiveGoal(goalId: string): Promise<void> {
    await this.store.db.goals.update(goalId, { archived: true });
    await this.refresh();
  }
  async restoreGoal(goalId: string): Promise<void> {
    await this.store.db.goals.update(goalId, { archived: false });
    await this.refresh();
  }

  /* ---------------------------------------------------------- budgets */

  async setBudget(category: string, amount: number, month: string): Promise<void> {
    const old = await this.store.db.budgets.where({ category, month }).first();
    await this.store.db.budgets.put({ id: old?.id || crypto.randomUUID(), category, amount, month });
    await this.refresh();
  }
  async deleteBudget(budget: Budget): Promise<void> {
    if (budget.id) await this.store.db.budgets.delete(budget.id);
    await this.refresh();
  }

  /* --------------------------------------------------- recurring rules */

  async addRecurring(input: Omit<RecurringRule, 'id' | 'createdAt'>): Promise<void> {
    await this.store.db.recurring.add({ ...input, id: crypto.randomUUID(), createdAt: new Date().toISOString() });
    await this.refresh();
  }

  async updateRecurring(rule: RecurringRule): Promise<void> { await this.store.db.recurring.put(rule); await this.refresh(); }

  async deleteRecurring(id: string): Promise<void> { await this.store.db.recurring.delete(id); await this.refresh(); }

  /**
   * Materialises every active recurring rule that is due, up to and including
   * today. Runs when the app opens — a web app cannot post transactions while
   * it is closed, so this catches up transparently on the next open. Duplicate
   * prevention: each generated transaction carries `recurringId` + date, and
   * already-materialised dates are skipped.
   * Returns the rules that produced new transactions (for notifications).
   */
  async materialiseRecurring(today = ymd(new Date())): Promise<RecurringRule[]> {
    const applied: RecurringRule[] = [];
    const rules = this.recurring().filter(r => r.active);
    for (const rule of rules) {
      if (rule.endDate && rule.nextDate > rule.endDate) continue;
      const dates = dueDates(rule, today);
      if (!dates.length) continue;
      // Duplicate prevention: skip dates that already have a generated transaction.
      const existing = await this.store.db.transactions.where('recurringId').equals(rule.id).toArray();
      const taken = new Set(existing.map(t => t.date));
      let created = 0;
      for (const date of dates) {
        if (taken.has(date)) continue;
        await this.store.db.transactions.add({
          id: crypto.randomUUID(),
          type: rule.type,
          title: rule.title,
          amount: rule.amount,
          category: rule.category,
          date,
          note: rule.note || `Otomatis dari transaksi berulang "${rule.title}"`,
          recurringId: rule.id,
          createdAt: new Date().toISOString(),
        });
        created++;
      }
      const advanced = advanceNextDate(rule, today);
      if (advanced > rule.nextDate || created > 0) {
        await this.store.db.recurring.update(rule.id, { nextDate: advanced });
      }
      if (created > 0) applied.push(rule);
    }
    if (applied.length) await this.refresh();
    return applied;
  }

  /* ------------------------------------------------------ computed views */

  mainBalance(): number { return computeMainBalance(this.transactions(), this.entries()); }
  savingsBalance(): number { return computeSavingsBalance(this.entries()); }
  monthKey(date = new Date()): string { return monthKey(date); }

  totalsFor(month: string) { return monthlyTotals(month, this.transactions(), this.entries()); }

  budgetStatusesFor(month: string) { return budgetStatuses(this.budgets(), this.transactions(), month); }

  breakdownFor(month: string, type: 'income' | 'expense' = 'expense') {
    return categoryBreakdown(this.transactions(), month, type);
  }

  trendFor(month: string, months = 6) {
    return trendSeries(lastNMonths(month, months), this.transactions(), this.entries());
  }

  healthFor(month: string) { return healthIndicators(month, this.transactions(), this.entries(), this.savingsBalance()); }

  insightsFor(today = ymd(new Date())) {
    return buildInsights(this.transactions(), this.entries(), this.goals(), this.budgets(), today);
  }

  goalTotal(goalId: string): number { return goalTotal(goalId, this.entries()); }

  planFor(goal: SavingsGoal, today = ymd(new Date())): SavingsPlan | null {
    return savingsPlanFor(goal, this.goalTotal(goal.id), today);
  }

  estimateFor(goal: SavingsGoal, today = ymd(new Date())) {
    return estimateCompletion(goal, this.entries(), today);
  }

  /** `Rp6.000.000` — always grouped, no decimals. */
  format(value: number): string {
    const rounded = Math.round(value || 0);
    return (rounded < 0 ? '-Rp' : 'Rp') + Math.abs(rounded).toLocaleString('id-ID');
  }
}
