/**
 * Pure financial calculations for Monetra.
 * No Angular, no I/O — every function is deterministic and unit-testable.
 *
 * Accounting rules enforced here (kept identical to Monetra v1):
 *   main balance   = income − expenses − deposits + withdrawals
 *   savings balance = deposits − withdrawals
 * Deposits and withdrawals are internal transfers, never income/expense,
 * so savings money is never double-counted.
 */

import { Budget, BudgetStatus, CompletionEstimate, FinanceInsight, MonthlyTotals, RecurringFrequency, RecurringRule, SavingsEntry, SavingsGoal, SavingsPlan, Transaction } from './models';

const MS_PER_DAY = 86_400_000;

/* ------------------------------------------------------------------ dates */

export function ymd(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseYmd(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function ymdUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function isValidYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseYmd(value);
  return ymdUtc(d) === value;
}

/** Adds n calendar months, clamping the day-of-month (31 Aug + 1 month = 30 Sep). */
export function addMonthsYmd(value: string, n: number): string {
  const d = parseYmd(value);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return ymdUtc(target);
}

export function addDaysYmd(value: string, n: number): string {
  return ymdUtc(new Date(parseYmd(value).getTime() + n * MS_PER_DAY));
}

/** Whole calendar months between two YMD dates (min 1). */
export function monthsBetweenYmd(start: string, end: string): number {
  const s = parseYmd(start); const e = parseYmd(end);
  let months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth());
  if (e.getUTCDate() < s.getUTCDate()) months -= 1;
  return Math.max(1, months);
}

export function daysBetweenYmd(start: string, end: string): number {
  return Math.round((parseYmd(end).getTime() - parseYmd(start).getTime()) / MS_PER_DAY);
}

/** Target date for a goal: start date plus duration in months/years. */
export function targetDateFor(start: string, value: number, unit: 'months' | 'years'): string {
  return addMonthsYmd(start, unit === 'years' ? value * 12 : value);
}

/* ------------------------------------------------------------- balances */

export function computeMainBalance(transactions: Transaction[], entries: SavingsEntry[]): number {
  let income = 0, expense = 0, deposits = 0, withdrawals = 0;
  for (const t of transactions) {
    if (t.type === 'income') income += t.amount; else expense += t.amount;
  }
  for (const e of entries) {
    if (e.type === 'deposit') deposits += e.amount; else withdrawals += e.amount;
  }
  return income - expense - deposits + withdrawals;
}

export function computeSavingsBalance(entries: SavingsEntry[]): number {
  let total = 0;
  for (const e of entries) total += e.type === 'deposit' ? e.amount : -e.amount;
  return total;
}

export function goalTotal(goalId: string, entries: SavingsEntry[]): number {
  let total = 0;
  for (const e of entries) if (e.goalId === goalId) total += e.type === 'deposit' ? e.amount : -e.amount;
  return total;
}

/* ------------------------------------------------------------ month math */

export function monthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function monthOf(dateYmd: string): string {
  return dateYmd.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function lastNMonths(month: string, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(shiftMonth(month, -i));
  return out;
}

export function monthlyTotals(month: string, transactions: Transaction[], entries: SavingsEntry[]): MonthlyTotals {
  let income = 0, expense = 0, deposits = 0, withdrawals = 0;
  for (const t of transactions) {
    if (monthOf(t.date) !== month) continue;
    if (t.type === 'income') income += t.amount; else expense += t.amount;
  }
  for (const e of entries) {
    if (monthOf(e.date) !== month) continue;
    if (e.type === 'deposit') deposits += e.amount; else withdrawals += e.amount;
  }
  const savingsNet = deposits - withdrawals;
  const balance = income - expense;
  return {
    month, income, expense, balance,
    savingsDeposits: deposits, savingsWithdrawals: withdrawals, savingsNet,
    netWorthChange: balance - savingsNet, // money that stays in the main balance
    spendingRate: income ? expense / income * 100 : expense ? 100 : 0,
  };
}

export function trendSeries(months: string[], transactions: Transaction[], entries: SavingsEntry[]): MonthlyTotals[] {
  return months.map(m => monthlyTotals(m, transactions, entries));
}

/** Spending by category for one month, sorted descending. */
export function categoryBreakdown(transactions: Transaction[], month: string, type: 'income' | 'expense' = 'expense'): Array<[string, number]> {
  const map = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== type || monthOf(t.date) !== month) continue;
    map.set(t.category, (map.get(t.category) || 0) + t.amount);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

/* --------------------------------------------------------------- budgets */

export function budgetUsed(transactions: Transaction[], month: string, category: string): number {
  let used = 0;
  for (const t of transactions) {
    if (t.type === 'expense' && t.category === category && monthOf(t.date) === month) used += t.amount;
  }
  return used;
}

export function budgetStatuses(budgets: Budget[], transactions: Transaction[], month: string): BudgetStatus[] {
  return budgets
    .filter(b => b.month === month)
    .map(b => {
      const used = budgetUsed(transactions, month, b.category);
      const remaining = b.amount - used;
      return {
        category: b.category, amount: b.amount, used, remaining,
        percent: b.amount ? Math.min(100, used / b.amount * 100) : 0,
        over: used > b.amount,
      };
    })
    .sort((a, b) => b.percent - a.percent);
}

export function budgetHistory(budgets: Budget[], transactions: Transaction[], months: string[]): Array<{ month: string; totalBudget: number; totalUsed: number; statuses: BudgetStatus[] }> {
  return months.map(m => {
    const statuses = budgetStatuses(budgets, transactions, m);
    const totalBudget = statuses.reduce((s, b) => s + b.amount, 0);
    const totalUsed = statuses.reduce((s, b) => s + b.used, 0);
    return { month: m, totalBudget, totalUsed, statuses };
  }).filter(row => row.totalBudget > 0 || row.totalUsed > 0);
}

/* --------------------------------------------------------------- savings */

/** Savings plan from real calendar dates. Returns null for goals without a duration plan. */
export function savingsPlanFor(goal: SavingsGoal, savedTotal: number, today: string): SavingsPlan | null {
  if (!goal.targetDate || !goal.durationValue || goal.durationValue <= 0) return null;
  const start = goal.startDate || goal.createdAt.slice(0, 10);
  const end = goal.targetDate;
  const totalDays = Math.max(1, daysBetweenYmd(start, end));
  const remaining = Math.max(0, goal.target - savedTotal);
  const elapsed = daysBetweenYmd(start, today);
  const elapsedDays = Math.min(Math.max(elapsed, 0), totalDays);
  const expectedByNow = Math.min(goal.target, Math.ceil(goal.target * elapsedDays / totalDays));
  let status: SavingsPlan['status'];
  if (savedTotal >= goal.target) status = 'completed';
  else if (elapsedDays === 0) status = 'not-started';
  else if (savedTotal >= expectedByNow) status = 'on-track';
  else if (savedTotal >= expectedByNow * 0.85) status = 'slightly-behind';
  else status = 'behind';
  return {
    startDate: start, targetDate: end, totalDays, elapsedDays,
    perDay: Math.ceil(goal.target / totalDays),
    perWeek: Math.ceil(goal.target / (totalDays / 7)),
    perMonth: Math.ceil(goal.target / monthsBetweenYmd(start, end)),
    saved: savedTotal, remaining, progress: goal.target ? Math.min(100, savedTotal / goal.target * 100) : 0,
    expectedByNow, status,
  };
}

/**
 * Estimated completion date from the actual deposit pace (all deposits,
 * divided by weeks since the first deposit). Returns null when there is
 * no pace yet or the goal is already complete.
 */
export function estimateCompletion(goal: SavingsGoal, entries: SavingsEntry[], today: string): CompletionEstimate | null {
  const deposits = entries.filter(e => e.goalId === goal.id && e.type === 'deposit').sort((a, b) => a.date.localeCompare(b.date));
  if (deposits.length === 0) return null;
  const saved = goalTotal(goal.id, entries);
  if (saved >= goal.target) return null;
  const first = deposits[0].date;
  const weeks = Math.max(1 / 7, daysBetweenYmd(first, today) / 7);
  const weeklyRate = saved / weeks;
  if (weeklyRate <= 0) return null;
  const remaining = goal.target - saved;
  const weeksRemaining = Math.ceil(remaining / weeklyRate);
  return { weeklyRate, weeksRemaining, estimatedDate: addDaysYmd(today, weeksRemaining * 7) };
}

/* ------------------------------------------------------- recurring rules */

/** Next date for a recurring rule, stepping one period from `from`. */
export function nextRecurringDate(from: string, frequency: RecurringFrequency): string {
  switch (frequency) {
    case 'daily': return addDaysYmd(from, 1);
    case 'weekly': return addDaysYmd(from, 7);
    case 'monthly': return addMonthsYmd(from, 1);
  }
}

/**
 * All dates that are due for a rule (inclusive `from`, exclusive `until`),
 * bounded to avoid unbounded loops on old rules. The rule's `nextDate` is the
 * anchor; each materialised date becomes the new anchor via nextRecurringDate.
 */
export function dueDates(rule: RecurringRule, today: string, max = 60): string[] {
  const dates: string[] = [];
  let cursor = rule.nextDate;
  while (cursor && cursor <= today && dates.length < max) {
    if (rule.startDate && cursor < rule.startDate) break; // defensive
    if (rule.endDate && cursor > rule.endDate) break;
    dates.push(cursor);
    cursor = nextRecurringDate(cursor, rule.frequency);
  }
  return dates;
}

/** After materialising up to `today`, the next pending date for the rule. */
export function advanceNextDate(rule: RecurringRule, today: string): string {
  let cursor = rule.nextDate;
  while (cursor && cursor <= today) {
    if (rule.endDate && cursor > rule.endDate) return cursor;
    cursor = nextRecurringDate(cursor, rule.frequency);
  }
  return cursor;
}

export function frequencyLabel(frequency: RecurringFrequency): string {
  return frequency === 'daily' ? 'Harian' : frequency === 'weekly' ? 'Mingguan' : 'Bulanan';
}

/* ------------------------------------------------------ health indicators */

export interface HealthIndicators {
  savingsRate: number;       // % of income that was NOT spent (main balance change / income)
  expenseRatio: number;     // expense / income
  avgDailySpend: number;    // this month
  transactionCount: number;
  savingsMonthsCovered: number; // savings balance / monthly expense
  state: 'healthy' | 'warning' | 'critical' | 'neutral';
}

export function healthIndicators(month: string, transactions: Transaction[], entries: SavingsEntry[], savingsBalance: number): HealthIndicators {
  const totals = monthlyTotals(month, transactions, entries);
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const t = transactions.filter(x => monthOf(x.date) === month);
  const state: HealthIndicators['state'] = totals.income === 0
    ? (totals.expense > 0 ? 'critical' : 'neutral')
    : totals.expense / totals.income >= 1 ? 'critical'
      : totals.expense / totals.income >= 0.75 ? 'warning'
        : 'healthy';
  return {
    savingsRate: totals.income ? Math.round((totals.income - totals.expense) / totals.income * 100) : 0,
    expenseRatio: totals.income ? Math.round(totals.expense / totals.income * 100) : (totals.expense ? 100 : 0),
    avgDailySpend: Math.round(totals.expense / daysInMonth),
    transactionCount: t.length,
    savingsMonthsCovered: totals.expense ? Math.round(savingsBalance / totals.expense * 10) / 10 : 0,
    state,
  };
}

/* -------------------------------------------------------------- insights */

/** Data-driven insights for the dashboard. Every number comes from real rows. */
/** Plain Rupiah grouping used inside insight strings (deterministic, no locale dependency). */
function rp(n: number): string {
  return 'Rp' + Math.round(n).toLocaleString('id-ID');
}

export function buildInsights(
  transactions: Transaction[],
  entries: SavingsEntry[],
  goals: SavingsGoal[],
  budgets: Budget[],
  today: string,
): FinanceInsight[] {
  const insights: FinanceInsight[] = [];
  const month = monthOf(today);
  const prev = shiftMonth(month, -1);
  const totals = monthlyTotals(month, transactions, entries);
  const prevTotals = monthlyTotals(prev, transactions, entries);

  // 1. Month-over-month spending change.
  if (prevTotals.expense > 0 && totals.expense > 0) {
    const delta = Math.round((totals.expense - prevTotals.expense) / prevTotals.expense * 100);
    if (delta !== 0) {
      insights.push({
        id: 'mom-spending',
        tone: delta > 0 ? 'warning' : 'positive',
        title: `Pengeluaran ${delta > 0 ? 'naik' : 'turun'} ${Math.abs(delta)}% dari bulan lalu`,
        detail: `${rp(totals.expense)} bulan ini vs ${rp(prevTotals.expense)} bulan lalu.`,
      });
    }
  }

  // 2. Budget breaches this month.
  const breaches = budgetStatuses(budgets, transactions, month).filter(b => b.over);
  if (breaches.length) {
    insights.push({
      id: 'budget-breach',
      tone: 'warning',
      title: `${breaches.length} anggaran terlewati bulan ini`,
      detail: breaches.map(b => `${b.category} +${rp(b.used - b.amount)} di atas batas`).join(' · '),
    });
  }

  // 3. Savings pace vs plan on the most behind-schedule active goal.
  const activeGoals = goals.filter(g => !g.archived);
  for (const g of activeGoals) {
    const saved = goalTotal(g.id, entries);
    if (saved >= g.target) {
      insights.push({ id: `goal-done-${g.id}`, tone: 'positive', title: `Target "${g.title}" tercapai`, detail: `Terkumpul ${rp(saved)} dari target ${rp(g.target)}.` });
      continue;
    }
    const plan = savingsPlanFor(g, saved, today);
    if (plan && (plan.status === 'behind' || plan.status === 'slightly-behind')) {
      insights.push({
        id: `goal-behind-${g.id}`,
        tone: 'warning',
        title: `Target "${g.title}" tertinggal dari rencana`,
        detail: `Seharusnya ${rp(plan.expectedByNow)} sekarang, terkumpul ${rp(saved)}. Kebutuhan ${rp(plan.perDay)} per hari.`,
      });
      break; // one goal reminder is enough
    }
  }

  // 4. Income vs expense this month.
  if (totals.income > 0) {
    if (totals.expense > totals.income) {
      insights.push({ id: 'overspend', tone: 'warning', title: 'Pengeluaran melebihi pemasukan', detail: `Selisih ${rp(totals.expense - totals.income)} bulan ini. Tinjau kategori terbesar.` });
    } else if (totals.balance > 0) {
      insights.push({ id: 'surplus', tone: 'positive', title: `Surplus ${rp(totals.balance)} bulan ini`, detail: `${totals.savingsNet > 0 ? `${rp(totals.savingsNet)} sudah dialihkan ke tabungan. ` : ''}Rasio pengeluaran ${Math.round(totals.spendingRate)}%.` });
    }
  }

  return insights.slice(0, 4);
}

/* ------------------------------------------------------ backup validation */

export type BackupTable = 'transactions' | 'goals' | 'entries' | 'budgets' | 'recurring' | 'settings' | 'attachments';

/** Runtime shape of a backup file (before validation). */
export interface BackupFile {
  app?: unknown;
  backupVersion?: unknown;
  createdAt?: unknown;
  data?: unknown;
}

export function isValidAmount(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
}

/**
 * Validates a parsed backup JSON. Throws a user-readable Indonesian error on
 * any problem. Returns the count of validated rows per table.
 */
export function validateBackup(parsed: unknown, recurringSupported = true): Record<string, number> {
  if (!parsed || typeof parsed !== 'object') throw new Error('File backup kosong atau tidak valid.');
  const data = parsed as BackupFile;
  if (data.app !== 'Monetra' || !data.data || typeof (data.data as Record<string, unknown>) !== 'object') {
    throw new Error('Format backup tidak dikenali.');
  }
  const d = data.data as Record<string, unknown>;
  const requireArray = (name: BackupTable): unknown[] => {
    const value = d[name];
    if (!Array.isArray(value)) throw new Error(`Struktur backup tidak lengkap (tabel ${name} hilang).`);
    return value;
  };
  const counts: Record<string, number> = {};
  const tx = requireArray('transactions');
  for (const t of tx as Array<Record<string, unknown>>) {
    if (typeof t['id'] !== 'string' || !t['id']) throw new Error('Ada transaksi tanpa ID.');
    if (t['type'] !== 'income' && t['type'] !== 'expense') throw new Error(`Transaksi ${String(t['title'] ?? t['id'])} memiliki jenis tidak valid.`);
    if (typeof t['title'] !== 'string' || !t['title'].trim()) throw new Error('Ada transaksi tanpa nama.');
    if (!isValidAmount(t['amount'])) throw new Error(`Nominal transaksi "${String(t['title'])}" tidak valid.`);
    if (typeof t['date'] !== 'string' || !isValidYmd(t['date'])) throw new Error(`Tanggal transaksi "${String(t['title'])}" tidak valid.`);
    if (typeof t['createdAt'] !== 'string' || !t['createdAt']) throw new Error('Ada transaksi tanpa createdAt.');
  }
  counts['transactions'] = tx.length;

  const goals = requireArray('goals');
  for (const g of goals as Array<Record<string, unknown>>) {
    if (typeof g['id'] !== 'string' || !g['id']) throw new Error('Ada target tanpa ID.');
    if (typeof g['title'] !== 'string' || !g['title']) throw new Error('Ada target tanpa nama.');
    if (!isValidAmount(g['target'])) throw new Error(`Target "${String(g['title'])}" memiliki nominal tidak valid.`);
    if (g['targetDate'] !== undefined && !isValidYmd(String(g['targetDate']))) throw new Error(`Tanggal target "${String(g['title'])}" tidak valid.`);
  }
  counts['goals'] = goals.length;

  const entries = requireArray('entries');
  const goalIds = new Set(goals.map(g => (g as Record<string, unknown>)['id'] as string));
  for (const e of entries as Array<Record<string, unknown>>) {
    if (typeof e['goalId'] !== 'string' || !goalIds.has(e['goalId'])) throw new Error('Ada setoran tanpa target yang cocok.');
    if (e['type'] !== 'deposit' && e['type'] !== 'withdrawal') throw new Error('Jenis setoran tidak valid.');
    if (!isValidAmount(e['amount'])) throw new Error('Ada setoran dengan nominal tidak valid.');
    if (typeof e['date'] !== 'string' || !isValidYmd(e['date'])) throw new Error('Ada setoran dengan tanggal tidak valid.');
  }
  counts['entries'] = entries.length;

  const budgets = requireArray('budgets');
  for (const b of budgets as Array<Record<string, unknown>>) {
    if (typeof b['category'] !== 'string' || !b['category']) throw new Error('Ada anggaran tanpa kategori.');
    if (!isValidAmount(b['amount'])) throw new Error(`Anggaran "${String(b['category'])}" memiliki nominal tidak valid.`);
    if (typeof b['month'] !== 'string' || !/^\d{4}-\d{2}$/.test(b['month'])) throw new Error(`Anggaran "${String(b['category'])}" memiliki bulan tidak valid.`);
  }
  counts['budgets'] = budgets.length;

  const recurring = d['recurring'];
  if (recurring !== undefined) {
    if (!Array.isArray(recurring)) throw new Error('Tabel recurring pada backup tidak valid.');
    for (const r of recurring as Array<Record<string, unknown>>) {
      if (typeof r['id'] !== 'string' || !r['id']) throw new Error('Ada transaksi berulang tanpa ID.');
      if (r['type'] !== 'income' && r['type'] !== 'expense') throw new Error('Jenis transaksi berulang tidak valid.');
      if (!isValidAmount(r['amount'])) throw new Error(`Transaksi berulang "${String(r['title'])}" memiliki nominal tidak valid.`);
      if (r['frequency'] !== 'daily' && r['frequency'] !== 'weekly' && r['frequency'] !== 'monthly') throw new Error('Frekuensi transaksi berulang tidak valid.');
      if (typeof r['nextDate'] !== 'string' || !isValidYmd(r['nextDate'])) throw new Error('Tanggal transaksi berulang tidak valid.');
    }
    counts['recurring'] = recurring.length;
  } else if (recurringSupported) {
    counts['recurring'] = 0; // v1 backups simply have no recurring rows
  }

  const attachments = d['attachments'];
  if (attachments !== undefined && !Array.isArray(attachments)) throw new Error('Tabel lampiran pada backup tidak valid.');
  counts['attachments'] = Array.isArray(attachments) ? attachments.length : 0;

  const settings = d['settings'];
  if (settings !== undefined && !Array.isArray(settings)) throw new Error('Tabel pengaturan pada backup tidak valid.');
  counts['settings'] = Array.isArray(settings) ? settings.length : 0;

  return counts;
}
