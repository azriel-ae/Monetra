import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FinanceService } from '../finance.service';
import { UiService } from '../ui.service';
import { shiftMonth, ymd } from '../finance-math';
import { Transaction } from '../models';

interface CalendarCell {
  date: string | null;   // null = padding cell
  inMonth: boolean;
  income: number;
  expense: number;
}

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './calendar.component.html',
})
export class CalendarComponent {
  readonly today = ymd(new Date());
  readonly selected = signal<string>(ymd(new Date()));

  cells = computed<CalendarCell[]>(() => {
    const month = this.ui.month();
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const startPad = (first.getDay() + 6) % 7; // Monday-first grid
    const daysInMonth = new Date(y, m, 0).getDate();
    const prevMonthDays = new Date(y, m - 1, 0).getDate();

    const byDate = new Map<string, { income: number; expense: number }>();
    for (const t of this.finance.transactions()) {
      const entry = byDate.get(t.date) || { income: 0, expense: 0 };
      if (t.type === 'income') entry.income += t.amount; else entry.expense += t.amount;
      byDate.set(t.date, entry);
    }

    const out: CalendarCell[] = [];
    for (let i = startPad; i > 0; i--) {
      out.push({ date: null, inMonth: false, income: 0, expense: 0 });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const date = `${month}-${String(d).padStart(2, '0')}`;
      const e = byDate.get(date) || { income: 0, expense: 0 };
      out.push({ date, inMonth: true, income: e.income, expense: e.expense });
    }
    return out;
  });

  dayNames = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  selectedTx = computed<Transaction[]>(() =>
    this.selected() ? this.finance.transactions().filter(t => t.date === this.selected()) : [],
  );
  selectedIncome = computed(() => this.selectedTx().filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0));
  selectedExpense = computed(() => this.selectedTx().filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0));

  constructor(public finance: FinanceService, public ui: UiService) {}

  money(n: number): string { return this.finance.format(n); }

  monthLabel(): string {
    return new Date(this.ui.month() + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }
  changeMonth(delta: number): void { this.ui.month.set(shiftMonth(this.ui.month(), delta)); }

  cellDate(cell: CalendarCell): string {
    if (cell.date) return String(Number(cell.date.slice(8)));
    return '';
  }

  select(cell: CalendarCell): void {
    if (cell.date) this.selected.set(cell.date);
  }

  selectedLabel(): string {
    return this.selected()
      ? new Date(this.selected() + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      : '';
  }
}
