import { CommonModule } from '@angular/common';
import { Component, OnInit, computed } from '@angular/core';
import { DatabaseService } from '../database.service';
import { FinanceService } from '../finance.service';
import { UiService } from '../ui.service';
import { shiftMonth, ymd } from '../finance-math';
import { AppSettings, SavingsGoal } from '../models';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit {
  readonly today = ymd(new Date());
  settings: AppSettings = { id: 'main' as const, displayName: '', aiConsent: false };

  totals = computed(() => this.finance.totalsFor(this.ui.month()));
  recent = computed(() => this.finance.transactions().slice(0, 6));
  goals = computed(() => this.finance.goals().filter(g => !g.archived));
  budgets = computed(() => this.finance.budgetStatusesFor(this.ui.month()));
  insights = computed(() => this.finance.insightsFor(this.today));
  trend = computed(() => this.finance.trendFor(this.ui.month(), 6));

  constructor(public finance: FinanceService, public ui: UiService, private db: DatabaseService) {}

  async ngOnInit(): Promise<void> {
    this.settings = (await this.db.db.settings.get('main')) || this.settings;
  }

  get greeting(): string {
    const name = this.settings.displayName.trim().split(/\s+/)[0];
    return name ? `Halo, ${name}` : 'Ringkasan';
  }

  money(n: number): string { return this.finance.format(n); }

  monthLabel(): string {
    return new Date(this.ui.month() + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }
  changeMonth(delta: number): void { this.ui.month.set(shiftMonth(this.ui.month(), delta)); }

  health(): 'healthy' | 'warning' | 'critical' | 'neutral' {
    const t = this.totals();
    if (t.income === 0) return t.expense > 0 ? 'critical' : 'neutral';
    const ratio = t.expense / t.income;
    return ratio >= 1 ? 'critical' : ratio >= .75 ? 'warning' : 'healthy';
  }
  healthLabel(): string {
    return ({ critical: 'Perlu perhatian', warning: 'Perlu dijaga', healthy: 'Terkendali', neutral: 'Belum ada data' })[this.health()];
  }

  progress(goal: SavingsGoal): number {
    return Math.min(100, goal.target ? this.finance.goalTotal(goal.id) / goal.target * 100 : 0);
  }

  expenseWidth(): number { return this.barWidth(this.totals().expense); }
  incomeWidth(): number { return this.barWidth(this.totals().income); }
  private barWidth(v: number): number {
    const max = Math.max(this.totals().income, this.totals().expense, 1);
    return v / max * 100;
  }

  categoryBreakdown(): Array<[string, number]> {
    return this.finance.breakdownFor(this.ui.month()).slice(0, 5);
  }

  trendMax(): number {
    return Math.max(...this.trend().map(t => Math.max(t.income, t.expense)), 1);
  }
  trendIncomeHeight(t: { income: number }): number { return Math.max(2, t.income / this.trendMax() * 100); }
  trendExpenseHeight(t: { expense: number }): number { return Math.max(2, t.expense / this.trendMax() * 100); }
  trendLabel(month: string): string {
    return new Date(month + '-02').toLocaleDateString('id-ID', { month: 'short' });
  }
}
