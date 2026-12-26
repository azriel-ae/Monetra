import { CommonModule } from '@angular/common';
import { Component, computed } from '@angular/core';
import { FinanceService } from '../finance.service';
import { UiService } from '../ui.service';
import { shiftMonth } from '../finance-math';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './analytics.component.html',
})
export class AnalyticsComponent {
  totals = computed(() => this.finance.totalsFor(this.ui.month()));
  prevTotals = computed(() => this.finance.totalsFor(shiftMonth(this.ui.month(), -1)));
  trend = computed(() => this.finance.trendFor(this.ui.month(), 6));
  health = computed(() => this.finance.healthFor(this.ui.month()));
  breakdown = computed(() => this.finance.breakdownFor(this.ui.month()));
  incomeBreakdown = computed(() => this.finance.breakdownFor(this.ui.month(), 'income'));

  constructor(public finance: FinanceService, public ui: UiService) {}

  money(n: number): string { return this.finance.format(n); }

  monthLabel(): string {
    return new Date(this.ui.month() + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }
  changeMonth(delta: number): void { this.ui.month.set(shiftMonth(this.ui.month(), delta)); }

  trendMax(): number {
    return Math.max(...this.trend().map(t => Math.max(t.income, t.expense)), 1);
  }
  barH(v: number): number { return Math.max(2, v / this.trendMax() * 100); }
  label(month: string): string {
    return new Date(month + '-02').toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
  }

  /** Month-over-month delta in percent, null when no previous data. */
  momDelta(current: number, previous: number): number | null {
    if (!previous) return null;
    return Math.round((current - previous) / previous * 100);
  }

  savingsCumulative(): Array<{ month: string; total: number }> {
    const byMonth = new Map<string, number>();
    for (const e of this.finance.entries()) {
      const m = e.date.slice(0, 7);
      byMonth.set(m, (byMonth.get(m) || 0) + (e.type === 'deposit' ? e.amount : -e.amount));
    }
    const out: Array<{ month: string; total: number }> = [];
    let running = 0;
    for (const t of this.trend()) {
      running += byMonth.get(t.month) || 0;
      out.push({ month: t.month, total: running });
    }
    return out;
  }
  savingsMax(): number { return Math.max(...this.savingsCumulative().map(s => s.total), 1); }
  savingsH(v: number): number { return Math.max(2, v / this.savingsMax() * 100); }
}
